const express = require('express');
const router = express.Router();
const { Rider, Order, ExceptionRecord, sequelize } = require('../models');
const { Op } = require('sequelize');

router.get('/', async (req, res) => {
  try {
    const { page = 1, pageSize = 10, status } = req.query;
    const offset = (page - 1) * pageSize;
    
    const where = {};
    if (status) {
      where.status = status;
    }
    
    const { count, rows: riders } = await Rider.findAndCountAll({
      where,
      limit: parseInt(pageSize),
      offset: parseInt(offset),
      order: [['created_at', 'DESC']]
    });
    
    const riderIds = riders.map(r => r.id);
    
    const orderStats = await Order.findAll({
      where: {
        rider_id: { [Op.in]: riderIds }
      },
      attributes: [
        'rider_id',
        [sequelize.fn('COUNT', sequelize.col('*')), 'total_orders'],
        [sequelize.fn('SUM', sequelize.literal(`CASE WHEN status = 'delivered' THEN 1 ELSE 0 END`)), 'delivered_orders']
      ],
      group: ['rider_id']
    });
    
    const exceptionStats = await ExceptionRecord.findAll({
      include: [{
        model: Order,
        as: 'order',
        where: { rider_id: { [Op.in]: riderIds } },
        attributes: ['rider_id']
      }],
      attributes: [
        [sequelize.col('order.rider_id'), 'rider_id'],
        [sequelize.fn('COUNT', sequelize.col('*')), 'exception_count']
      ],
      group: ['order.rider_id']
    });
    
    const statsMap = {};
    orderStats.forEach(stat => {
      statsMap[stat.rider_id] = {
        totalOrders: stat.getDataValue('total_orders'),
        deliveredOrders: stat.getDataValue('delivered_orders')
      };
    });
    
    exceptionStats.forEach(stat => {
      const riderId = stat.getDataValue('rider_id');
      if (statsMap[riderId]) {
        statsMap[riderId].exceptionCount = stat.getDataValue('exception_count');
      }
    });
    
    const ridersWithStats = riders.map(rider => ({
      ...rider.toJSON(),
      stats: statsMap[rider.id] || { totalOrders: 0, deliveredOrders: 0, exceptionCount: 0 }
    }));
    
    res.json({
      success: true,
      data: {
        riders: ridersWithStats,
        pagination: {
          total: count,
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          totalPages: Math.ceil(count / pageSize)
        }
      }
    });
  } catch (error) {
    console.error('获取骑手列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取骑手列表失败',
      error: error.message
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const rider = await Rider.findByPk(id);
    
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: '骑手不存在'
      });
    }
    
    const orderStats = await Order.findOne({
      where: { rider_id: id },
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('*')), 'total_orders'],
        [sequelize.fn('SUM', sequelize.literal(`CASE WHEN status = 'delivered' THEN 1 ELSE 0 END`)), 'delivered_orders'],
        [sequelize.fn('SUM', sequelize.literal(`CASE WHEN status = 'delivering' THEN 1 ELSE 0 END`)), 'delivering_orders']
      ]
    });
    
    const exceptionStats = await ExceptionRecord.findAll({
      include: [{
        model: Order,
        as: 'order',
        where: { rider_id: id },
        attributes: []
      }],
      attributes: [
        'exception_type',
        [sequelize.fn('COUNT', sequelize.col('*')), 'count']
      ],
      group: ['exception_type']
    });
    
    res.json({
      success: true,
      data: {
        rider: rider.toJSON(),
        orderStats: orderStats ? orderStats.toJSON() : { total_orders: 0, delivered_orders: 0, delivering_orders: 0 },
        exceptionStats: exceptionStats.map(e => e.toJSON())
      }
    });
  } catch (error) {
    console.error('获取骑手详情失败:', error);
    res.status(500).json({
      success: false,
      message: '获取骑手详情失败',
      error: error.message
    });
  }
});

router.get('/:id/orders', async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, pageSize = 10, status, hasException } = req.query;
    const offset = (page - 1) * pageSize;
    
    const where = { rider_id: id };
    if (status) {
      where.status = status;
    }
    
    const include = [];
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
    console.error('获取骑手订单失败:', error);
    res.status(500).json({
      success: false,
      message: '获取骑手订单失败',
      error: error.message
    });
  }
});

module.exports = router;
