const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Order = sequelize.define('Order', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  order_no: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  rider_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'riders',
      key: 'id'
    }
  },
  customer_name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  customer_phone: {
    type: DataTypes.STRING,
    allowNull: true
  },
  delivery_address: {
    type: DataTypes.STRING,
    allowNull: false
  },
  destination_lat: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  destination_lng: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  start_lat: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  start_lng: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  estimated_delivery_time: {
    type: DataTypes.DATE,
    allowNull: false
  },
  actual_delivery_time: {
    type: DataTypes.DATE,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('pending', 'delivering', 'delivered', 'cancelled'),
    defaultValue: 'pending'
  },
  exception_note: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'orders',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = Order;
