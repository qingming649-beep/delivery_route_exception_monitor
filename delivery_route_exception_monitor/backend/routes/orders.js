const express = require('express');
const router = express.Router();
const { Order, Rider, TrackPoint, ExceptionRecord, sequelize } = require('../models');
const { Op } = require('sequelize');
const moment = require('moment');
const exceptionDetector = require('../services/exceptionDetector');

router.get('/', async (req, res) => {
  try {
    const { page = 1, pageSize = 10, riderId, status, hasException, startDate, endDate } = req.query;
    const offset = (page - 1) * pageSize;
    
    const where = {};
    if (riderId) {
      where.rider_id = riderId;
    }
    if (status) {
      where.status = status;
    }
    if (startDate && endDate) {
      where.created_at = {
        [Op.between]: [startDate, endDate]
      };
    }
    
    const include = [
      {
        model: Rider,
        as: 'rider',
        attributes: ['id', 'name', 'phone', 'status']
      }
    ];
    
    if (hasException === 'true') {
      include.push({
        model: ExceptionRecord,
        as: 'exceptions',
        required: true,
        attributes: []
      });
    }
    
    const { count, rows: orders } = await Order.findAndCountAll({
      where,
      include,
      limit: parseInt(pageSize),
      offset: parseInt(offset),
      order: [['created_at', 'DESC']],
      distinct: true
    });
    
    const orderIds = orders.map(o => o.id);
    const exceptionCounts = await ExceptionRecord.findAll({
      where: { order_id: { [Op.in]: orderIds } },
      attributes: [
        'order_id',
        [sequelize.fn('COUNT', sequelize.col('*')), 'exception_count']
      ],
      group: ['order_id']
    });
    
    const exceptionMap = {};
    exceptionCounts.forEach(ec => {
      exceptionMap[ec.order_id] = ec.getDataValue('exception_count');
    });
    
    const ordersWithExceptions = orders.map(order => ({
      ...order.toJSON(),
      exceptionCount: exceptionMap[order.id] || 0
    }));
    
    res.json({
      success: true,
      data: {
        orders: ordersWithExceptions,
        pagination: {
          total: count,
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          totalPages: Math.ceil(count / pageSize)
        }
      }
    });
  } catch (error) {
    console.error('获取订单列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取订单列表失败',
      error: error.message
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const order = await Order.findByPk(id, {
      include: [
        {
          model: Rider,
          as: 'rider',
          attributes: ['id', 'name', 'phone', 'status', 'avatar']
        },
        {
          model: ExceptionRecord,
          as: 'exceptions',
          order: [['created_at', 'ASC']]
        }
      ]
    });
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: '订单不存在'
      });
    }
    
    const trackPoints = await TrackPoint.findAll({
      where: { order_id: id },
      order: [['timestamp', 'ASC']]
    });
    
    const totalDistance = exceptionDetector.calculateTotalDistance(trackPoints);
    
    res.json({
      success: true,
      data: {
        order: order.toJSON(),
        trackPoints: trackPoints.map(tp => tp.toJSON()),
        statistics: {
          totalDistance: totalDistance,
          trackPointCount: trackPoints.length
        }
      }
    });
  } catch (error) {
    console.error('获取订单详情失败:', error);
    res.status(500).json({
      success: false,
      message: '获取订单详情失败',
      error: error.message
    });
  }
});

router.get('/:id/track', async (req, res) => {
  try {
    const { id } = req.params;
    const trackPoints = await TrackPoint.findAll({
      where: { order_id: id },
      order: [['timestamp', 'ASC']]
    });
    
    const order = await Order.findByPk(id);
    
    res.json({
      success: true,
      data: {
        order: order ? {
          startLat: order.start_lat,
          startLng: order.start_lng,
          destLat: order.destination_lat,
          destLng: order.destination_lng
        } : null,
        trackPoints: trackPoints.map(tp => ({
          lat: tp.lat,
          lng: tp.lng,
          timestamp: tp.timestamp,
          speed: tp.speed,
          accuracy: tp.accuracy
        }))
      }
    });
  } catch (error) {
    console.error('获取轨迹数据失败:', error);
    res.status(500).json({
      success: false,
      message: '获取轨迹数据失败',
      error: error.message
    });
  }
});

router.post('/:id/detect-exceptions', async (req, res) => {
  try {
    const { id } = req.params;
    const exceptions = await exceptionDetector.detectAllExceptions(id);
    
    res.json({
      success: true,
      data: {
        exceptions: exceptions.map(e => e.toJSON()),
        count: exceptions.length
      },
      message: exceptions.length > 0 ? `检测到 ${exceptions.length} 个异常` : '未检测到异常'
    });
  } catch (error) {
    console.error('异常检测失败:', error);
    res.status(500).json({
      success: false,
      message: '异常检测失败',
      error: error.message
    });
  }
});

router.get('/statistics/summary', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const where = {};
    if (startDate && endDate) {
      where.created_at = {
        [Op.between]: [startDate, endDate]
      };
    }
    
    const orderStats = await Order.findOne({
      where,
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('*')), 'total_orders'],
        [sequelize.fn('SUM', sequelize.literal(`CASE WHEN status = 'delivered' THEN 1 ELSE 0 END`)), 'delivered_orders'],
        [sequelize.fn('SUM', sequelize.literal(`CASE WHEN status = 'delivering' THEN 1 ELSE 0 END`)), 'delivering_orders'],
        [sequelize.fn('SUM', sequelize.literal(`CASE WHEN status = 'pending' THEN 1 ELSE 0 END`)), 'pending_orders']
      ]
    });
    
    const exceptionStats = await ExceptionRecord.findAll({
      include: [{
        model: Order,
        as: 'order',
        where: where,
        attributes: []
      }],
      attributes: [
        'exception_type',
        [sequelize.fn('COUNT', sequelize.col('*')), 'count']
      ],
      group: ['exception_type']
    });
    
    const statusStats = await ExceptionRecord.findAll({
      include: [{
        model: Order,
        as: 'order',
        where: where,
        attributes: []
      }],
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('*')), 'count']
      ],
      group: ['status']
    });
    
    res.json({
      success: true,
      data: {
        orderStats: orderStats ? orderStats.toJSON() : { 
          total_orders: 0, 
          delivered_orders: 0, 
          delivering_orders: 0, 
          pending_orders: 0 
        },
        exceptionStats: exceptionStats.map(e => e.toJSON()),
        statusStats: statusStats.map(s => s.toJSON())
      }
    });
  } catch (error) {
    console.error('获取统计数据失败:', error);
    res.status(500).json({
      success: false,
      message: '获取统计数据失败',
      error: error.message
    });
  }
});

module.exports = router;
