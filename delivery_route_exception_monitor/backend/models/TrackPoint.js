const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const TrackPoint = sequelize.define('TrackPoint', {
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
  lat: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  lng: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  timestamp: {
    type: DataTypes.DATE,
    allowNull: false
  },
  speed: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: true,
    comment: '单位：km/h'
  },
  accuracy: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: true,
    comment: '定位精度，单位：米'
  }
}, {
  tableName: 'track_points',
  timestamps: false,
  indexes: [
    {
      fields: ['order_id', 'timestamp']
    }
  ]
});

module.exports = TrackPoint;
