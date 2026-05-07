const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ExceptionRecord = sequelize.define('ExceptionRecord', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  order_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'orders',
      key: 'id'
    }
  },
  exception_type: {
    type: DataTypes.ENUM(
      'detour',
      'long_stay',
      'timeout',
      'early_sign',
      'track_missing'
    ),
    allowNull: false,
    comment: '异常类型：绕行、长时间停留、超时、提前签收、轨迹缺失'
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  severity: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'critical'),
    defaultValue: 'medium',
    comment: '严重程度'
  },
  start_time: {
    type: DataTypes.DATE,
    allowNull: true
  },
  end_time: {
    type: DataTypes.DATE,
    allowNull: true
  },
  location_lat: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: true
  },
  location_lng: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: true
  },
  extra_data: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '额外数据，JSON格式存储'
  },
  status: {
    type: DataTypes.ENUM('pending', 'processing', 'resolved', 'dismissed'),
    defaultValue: 'pending',
    comment: '处理状态'
  },
  handler_note: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '处理备注'
  }
}, {
  tableName: 'exception_records',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = ExceptionRecord;
