const { Sequelize } = require('sequelize');

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: './database/delivery.db',
  logging: false
});

module.exports = sequelize;
