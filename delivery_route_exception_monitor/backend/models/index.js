const sequelize = require('../config/database');

const Rider = require('./Rider');
const Order = require('./Order');
const TrackPoint = require('./TrackPoint');
const ExceptionRecord = require('./ExceptionRecord');

Rider.hasMany(Order, { foreignKey: 'rider_id', as: 'orders' });
Order.belongsTo(Rider, { foreignKey: 'rider_id', as: 'rider' });

Order.hasMany(TrackPoint, { foreignKey: 'order_id', as: 'trackPoints' });
TrackPoint.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

Order.hasMany(ExceptionRecord, { foreignKey: 'order_id', as: 'exceptions' });
ExceptionRecord.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

const db = {
  sequelize,
  Sequelize: require('sequelize'),
  Rider,
  Order,
  TrackPoint,
  ExceptionRecord
};

module.exports = db;
