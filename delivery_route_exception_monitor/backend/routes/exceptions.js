const express = require('express');
const router = express.Router();
const { ExceptionRecord, Order, Rider, sequelize } = require('../models');
const { Op } = require('sequelize');
const moment = require('moment');

router.get('/', async (req, res) => {
  try {
    const { 
      page = 1, 
      pageSize = 10, 
      exceptionType, 
      severity, 
      status,
      riderId,
      startDate,
      endDate
    } = req.query;
    const offset = (page - 1) * pageSize;
    
    const where = {};
    if (exceptionType) {
      where.exception_type = exceptionType;
    }
    if (severity) {
      where.severity = severity;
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
        model: Order,
        as: 'order',
        attributes: [
          'id', 'order_no', 'customer_name', 'delivery_address',
          'estimated_delivery_time', 'actual_delivery_time', 'status'
        ],
        include: [
          {
            model: Rider,
            as: 'rider',
            attributes: ['id', 'name', 'phone', 'status']
          }
        ]
      }
    ];
    
    if (riderId) {
      include[0].where = { rider_id: riderId };
    }
    
    const { count, rows: exceptions } = await ExceptionRecord.findAndCountAll({
      where,
      include,
      limit: parseInt(pageSize),
      offset: parseInt(offset),
      order: [['created_at', 'DESC']]
    });
    
    res.json({
      success: true,
      data: {
        exceptions: exceptions.map(e => e.toJSON()),
        pagination: {
          total: count,
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          totalPages: Math.ceil(count / pageSize)
        }
      }
    });
  } catch (error) {
    console.error('获取异常记录失败:', error);
    res.status(500).json({
      success: false,
      message: '获取异常记录失败',
      error: error.message
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const exception = await ExceptionRecord.findByPk(id, {
      include: [
        {
          model: Order,
          as: 'order',
          include: [
            {
              model: Rider,
              as: 'rider',
              attributes: ['id', 'name', 'phone', 'avatar']
            }
          ]
        }
      ]
    });
    
    if (!exception) {
      return res.status(404).json({
        success: false,
        message: '异常记录不存在'
      });
    }
    
    res.json({
      success: true,
      data: {
        exception: exception.toJSON()
      }
    });
  } catch (error) {
    console.error('获取异常详情失败:', error);
    res.status(500).json({
      success: false,
      message: '获取异常详情失败',
      error: error.message
    });
  }
});

router.put('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, handlerNote } = req.body;
    
    const validStatuses = ['pending', 'processing', 'resolved', 'dismissed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `无效的状态值，有效值：${validStatuses.join(', ')}`
      });
    }
    
    const exception = await ExceptionRecord.findByPk(id);
    if (!exception) {
      return res.status(404).json({
        success: false,
        message: '异常记录不存在'
      });
    }
    
    await exception.update({
      status,
      handler_note: handlerNote || exception.handler_note
    });
    
    res.json({
      success: true,
      data: {
        exception: exception.toJSON()
      },
      message: '状态更新成功'
    });
  } catch (error) {
    console.error('更新异常状态失败:', error);
    res.status(500).json({
      success: false,
      message: '更新异常状态失败',
      error: error.message
    });
  }
});

router.get('/statistics/overview', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const where = {};
    if (startDate && endDate) {
      where.created_at = {
        [Op.between]: [startDate, endDate]
      };
    }
    
    const typeStats = await ExceptionRecord.findAll({
      where,
      attributes: [
        'exception_type',
        [sequelize.fn('COUNT', sequelize.col('*')), 'count']
      ],
      group: ['exception_type']
    });
    
    const severityStats = await ExceptionRecord.findAll({
      where,
      attributes: [
        'severity',
        [sequelize.fn('COUNT', sequelize.col('*')), 'count']
      ],
      group: ['severity']
    });
    
    const statusStats = await ExceptionRecord.findAll({
      where,
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('*')), 'count']
      ],
      group: ['status']
    });
    
    const totalCount = await ExceptionRecord.count({ where });
    
    const riderExceptionStats = await ExceptionRecord.findAll({
      where,
      include: [{
        model: Order,
        as: 'order',
        attributes: ['rider_id'],
        include: [{
          model: Rider,
          as: 'rider',
          attributes: ['id', 'name']
        }]
      }],
      attributes: [
        [sequelize.col('order.rider_id'), 'rider_id'],
        [sequelize.col('order.rider.name'), 'rider_name'],
        [sequelize.fn('COUNT', sequelize.col('*')), 'exception_count']
      ],
      group: ['order.rider_id'],
      order: [[sequelize.literal('exception_count'), 'DESC']],
      limit: 10
    });
    
    res.json({
      success: true,
      data: {
        totalCount,
        typeStats: typeStats.map(t => t.toJSON()),
        severityStats: severityStats.map(s => s.toJSON()),
        statusStats: statusStats.map(s => s.toJSON()),
        topRiders: riderExceptionStats.map(r => ({
          rider_id: r.getDataValue('rider_id'),
          rider_name: r.getDataValue('rider_name'),
          exception_count: r.getDataValue('exception_count')
        }))
      }
    });
  } catch (error) {
    console.error('获取异常统计失败:', error);
    res.status(500).json({
      success: false,
      message: '获取异常统计失败',
      error: error.message
    });
  }
});

module.exports = router;
