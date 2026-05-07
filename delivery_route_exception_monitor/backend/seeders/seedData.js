const sequelize = require('../config/database');
const { Rider, Order, TrackPoint, ExceptionRecord } = require('../models');
const moment = require('moment');

function generateOrderNo() {
  const date = moment().format('YYYYMMDD');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `DD${date}${random}`;
}

function addMinutes(date, minutes) {
  return moment(date).add(minutes, 'minutes').toDate();
}

function generateTrackPoints(startLat, startLng, destLat, destLng, startTime, duration, isNormal = true, detourPoints = []) {
  const points = [];
  const totalPoints = Math.ceil(duration / 2);
  const endTime = addMinutes(startTime, duration);
  
  if (isNormal && detourPoints.length === 0) {
    for (let i = 0; i <= totalPoints; i++) {
      const ratio = i / totalPoints;
      const lat = startLat + (destLat - startLat) * ratio;
      const lng = startLng + (destLng - startLng) * ratio;
      const time = addMinutes(startTime, (duration / totalPoints) * i);
      
      points.push({
        lat: lat.toFixed(8),
        lng: lng.toFixed(8),
        timestamp: time,
        speed: (Math.random() * 20 + 15).toFixed(2),
        accuracy: (Math.random() * 10 + 5).toFixed(2)
      });
    }
  } else if (detourPoints.length > 0) {
    let currentLat = startLat;
    let currentLng = startLng;
    let currentTime = startTime;
    
    points.push({
      lat: currentLat.toFixed(8),
      lng: currentLng.toFixed(8),
      timestamp: currentTime,
      speed: (Math.random() * 20 + 15).toFixed(2),
      accuracy: (Math.random() * 10 + 5).toFixed(2)
    });
    
    for (const detourPoint of detourPoints) {
      const steps = 5;
      for (let i = 1; i <= steps; i++) {
        const ratio = i / steps;
        const lat = currentLat + (detourPoint.lat - currentLat) * ratio;
        const lng = currentLng + (detourPoint.lng - currentLng) * ratio;
        currentTime = addMinutes(currentTime, 2);
        
        points.push({
          lat: lat.toFixed(8),
          lng: lng.toFixed(8),
          timestamp: currentTime,
          speed: (Math.random() * 20 + 15).toFixed(2),
          accuracy: (Math.random() * 10 + 5).toFixed(2)
        });
      }
      currentLat = detourPoint.lat;
      currentLng = detourPoint.lng;
    }
    
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      const ratio = i / steps;
      const lat = currentLat + (destLat - currentLat) * ratio;
      const lng = currentLng + (destLng - currentLng) * ratio;
      currentTime = addMinutes(currentTime, 2);
      
      points.push({
        lat: lat.toFixed(8),
        lng: lng.toFixed(8),
        timestamp: currentTime,
        speed: (Math.random() * 20 + 15).toFixed(2),
        accuracy: (Math.random() * 10 + 5).toFixed(2)
      });
    }
  }
  
  return points;
}

function generateTrackPointsWithStay(startLat, startLng, destLat, destLng, startTime, stayDuration) {
  const points = [];
  const midLat = (startLat + destLat) / 2;
  const midLng = (startLng + destLng) / 2;
  
  let currentTime = startTime;
  
  for (let i = 0; i <= 5; i++) {
    const ratio = i / 10;
    const lat = startLat + (midLat - startLat) * ratio;
    const lng = startLng + (midLng - startLng) * ratio;
    
    points.push({
      lat: lat.toFixed(8),
      lng: lng.toFixed(8),
      timestamp: currentTime,
      speed: (Math.random() * 20 + 15).toFixed(2),
      accuracy: (Math.random() * 10 + 5).toFixed(2)
    });
    
    currentTime = addMinutes(currentTime, 2);
  }
  
  for (let i = 0; i < Math.ceil(stayDuration / 1); i++) {
    points.push({
      lat: midLat.toFixed(8),
      lng: midLng.toFixed(8),
      timestamp: currentTime,
      speed: '0.00',
      accuracy: (Math.random() * 10 + 5).toFixed(2)
    });
    
    currentTime = addMinutes(currentTime, 1);
  }
  
  for (let i = 5; i <= 10; i++) {
    const ratio = i / 10;
    const lat = midLat + (destLat - midLat) * (ratio - 0.5) * 2;
    const lng = midLng + (destLng - midLng) * (ratio - 0.5) * 2;
    
    points.push({
      lat: lat.toFixed(8),
      lng: lng.toFixed(8),
      timestamp: currentTime,
      speed: (Math.random() * 20 + 15).toFixed(2),
      accuracy: (Math.random() * 10 + 5).toFixed(2)
    });
    
    currentTime = addMinutes(currentTime, 2);
  }
  
  return points;
}

function generateTrackPointsWithGap(startLat, startLng, destLat, destLng, startTime, gapDuration) {
  const points = [];
  const midLat = (startLat + destLat) / 2;
  const midLng = (startLng + destLng) / 2;
  
  let currentTime = startTime;
  
  for (let i = 0; i <= 5; i++) {
    const ratio = i / 10;
    const lat = startLat + (midLat - startLat) * ratio;
    const lng = startLng + (midLng - startLng) * ratio;
    
    points.push({
      lat: lat.toFixed(8),
      lng: lng.toFixed(8),
      timestamp: currentTime,
      speed: (Math.random() * 20 + 15).toFixed(2),
      accuracy: (Math.random() * 10 + 5).toFixed(2)
    });
    
    currentTime = addMinutes(currentTime, 2);
  }
  
  currentTime = addMinutes(currentTime, gapDuration);
  
  for (let i = 5; i <= 10; i++) {
    const ratio = i / 10;
    const lat = midLat + (destLat - midLat) * (ratio - 0.5) * 2;
    const lng = midLng + (destLng - midLng) * (ratio - 0.5) * 2;
    
    points.push({
      lat: lat.toFixed(8),
      lng: lng.toFixed(8),
      timestamp: currentTime,
      speed: (Math.random() * 20 + 15).toFixed(2),
      accuracy: (Math.random() * 10 + 5).toFixed(2)
    });
    
    currentTime = addMinutes(currentTime, 2);
  }
  
  return points;
}

async function seedData() {
  try {
    console.log('开始同步数据库...');
    await sequelize.sync({ force: true });
    console.log('数据库同步完成');
    
    console.log('创建骑手数据...');
    const riders = await Rider.bulkCreate([
      { name: '张三', phone: '13800138001', status: 'active' },
      { name: '李四', phone: '13800138002', status: 'active' },
      { name: '王五', phone: '13800138003', status: 'active' },
      { name: '赵六', phone: '13800138004', status: 'inactive' },
      { name: '钱七', phone: '13800138005', status: 'offline' }
    ]);
    console.log(`创建了 ${riders.length} 个骑手`);
    
    const today = moment().startOf('day');
    
    const locations = [
      { startLat: 39.9042, startLng: 116.4074, destLat: 39.9142, destLng: 116.4174, address: '北京市朝阳区建国路88号' },
      { startLat: 39.9042, startLng: 116.4074, destLat: 39.8942, destLng: 116.3974, address: '北京市东城区王府井大街100号' },
      { startLat: 39.9042, startLng: 116.4074, destLat: 39.9200, destLng: 116.4300, address: '北京市朝阳区三里屯路19号' },
      { startLat: 39.9042, startLng: 116.4074, destLat: 39.8800, destLng: 116.3800, address: '北京市西城区西单北大街120号' },
      { startLat: 39.9042, startLng: 116.4074, destLat: 39.9300, destLng: 116.4500, address: '北京市朝阳区望京街8号' }
    ];
    
    const customers = ['王小明', '李小红', '张伟', '刘芳', '陈强', '杨丽', '赵刚', '周敏', '吴涛', '郑雪'];
    
    console.log('创建订单数据...');
    
    const order1StartTime = today.clone().add(8, 'hours').toDate();
    const order1 = await Order.create({
      order_no: generateOrderNo(),
      rider_id: 1,
      customer_name: customers[0],
      customer_phone: '13900139001',
      delivery_address: locations[0].address,
      start_lat: locations[0].startLat,
      start_lng: locations[0].startLng,
      destination_lat: locations[0].destLat,
      destination_lng: locations[0].destLng,
      estimated_delivery_time: addMinutes(order1StartTime, 30),
      actual_delivery_time: addMinutes(order1StartTime, 25),
      status: 'delivered'
    });
    
    const normalTrackPoints = generateTrackPoints(
      locations[0].startLat, locations[0].startLng,
      locations[0].destLat, locations[0].destLng,
      order1StartTime, 25, true
    );
    await TrackPoint.bulkCreate(normalTrackPoints.map(tp => ({ ...tp, order_id: order1.id })));
    
    const order2StartTime = today.clone().add(9, 'hours').toDate();
    const order2 = await Order.create({
      order_no: generateOrderNo(),
      rider_id: 1,
      customer_name: customers[1],
      customer_phone: '13900139002',
      delivery_address: locations[1].address,
      start_lat: locations[1].startLat,
      start_lng: locations[1].startLng,
      destination_lat: locations[1].destLat,
      destination_lng: locations[1].destLng,
      estimated_delivery_time: addMinutes(order2StartTime, 30),
      actual_delivery_time: addMinutes(order2StartTime, 35),
      status: 'delivered'
    });
    
    const detourTrackPoints = generateTrackPoints(
      locations[1].startLat, locations[1].startLng,
      locations[1].destLat, locations[1].destLng,
      order2StartTime, 60, false,
      [
        { lat: 39.9150, lng: 116.4200 },
        { lat: 39.9200, lng: 116.4250 }
      ]
    );
    await TrackPoint.bulkCreate(detourTrackPoints.map(tp => ({ ...tp, order_id: order2.id })));
    
    const order3StartTime = today.clone().add(10, 'hours').toDate();
    const order3 = await Order.create({
      order_no: generateOrderNo(),
      rider_id: 2,
      customer_name: customers[2],
      customer_phone: '13900139003',
      delivery_address: locations[2].address,
      start_lat: locations[2].startLat,
      start_lng: locations[2].startLng,
      destination_lat: locations[2].destLat,
      destination_lng: locations[2].destLng,
      estimated_delivery_time: addMinutes(order3StartTime, 35),
      actual_delivery_time: addMinutes(order3StartTime, 70),
      status: 'delivered'
    });
    
    const stayTrackPoints = generateTrackPointsWithStay(
      locations[2].startLat, locations[2].startLng,
      locations[2].destLat, locations[2].destLng,
      order3StartTime, 45
    );
    await TrackPoint.bulkCreate(stayTrackPoints.map(tp => ({ ...tp, order_id: order3.id })));
    
    const order4StartTime = today.clone().add(11, 'hours').toDate();
    const order4 = await Order.create({
      order_no: generateOrderNo(),
      rider_id: 2,
      customer_name: customers[3],
      customer_phone: '13900139004',
      delivery_address: locations[3].address,
      start_lat: locations[3].startLat,
      start_lng: locations[3].startLng,
      destination_lat: locations[3].destLat,
      destination_lng: locations[3].destLng,
      estimated_delivery_time: addMinutes(order4StartTime, 30),
      actual_delivery_time: addMinutes(order4StartTime, 55),
      status: 'delivered'
    });
    
    const gapTrackPoints = generateTrackPointsWithGap(
      locations[3].startLat, locations[3].startLng,
      locations[3].destLat, locations[3].destLng,
      order4StartTime, 30
    );
    await TrackPoint.bulkCreate(gapTrackPoints.map(tp => ({ ...tp, order_id: order4.id })));
    
    const order5StartTime = today.clone().add(12, 'hours').toDate();
    const order5 = await Order.create({
      order_no: generateOrderNo(),
      rider_id: 3,
      customer_name: customers[4],
      customer_phone: '13900139005',
      delivery_address: locations[4].address,
      start_lat: locations[4].startLat,
      start_lng: locations[4].startLng,
      destination_lat: locations[4].destLat,
      destination_lng: locations[4].destLng,
      estimated_delivery_time: addMinutes(order5StartTime, 40),
      actual_delivery_time: addMinutes(order5StartTime, 60),
      status: 'delivered'
    });
    
    const timeoutTrackPoints = generateTrackPoints(
      locations[4].startLat, locations[4].startLng,
      locations[4].destLat, locations[4].destLng,
      order5StartTime, 60, true
    );
    await TrackPoint.bulkCreate(timeoutTrackPoints.map(tp => ({ ...tp, order_id: order5.id })));
    
    const order6StartTime = today.clone().add(13, 'hours').toDate();
    const order6 = await Order.create({
      order_no: generateOrderNo(),
      rider_id: 3,
      customer_name: customers[5],
      customer_phone: '13900139006',
      delivery_address: '北京市朝阳区望京SOHO T1',
      start_lat: 39.9042,
      start_lng: 116.4074,
      destination_lat: 40.0000,
      destination_lng: 116.4800,
      estimated_delivery_time: addMinutes(order6StartTime, 50),
      actual_delivery_time: addMinutes(order6StartTime, 15),
      status: 'delivered'
    });
    
    const earlySignTrackPoints = generateTrackPoints(
      39.9042, 116.4074,
      39.9200, 116.4300,
      order6StartTime, 15, true
    );
    await TrackPoint.bulkCreate(earlySignTrackPoints.map(tp => ({ ...tp, order_id: order6.id })));
    
    const order7StartTime = today.clone().add(14, 'hours').toDate();
    const order7 = await Order.create({
      order_no: generateOrderNo(),
      rider_id: 1,
      customer_name: customers[6],
      customer_phone: '13900139007',
      delivery_address: locations[0].address,
      start_lat: locations[0].startLat,
      start_lng: locations[0].startLng,
      destination_lat: locations[0].destLat,
      destination_lng: locations[0].destLng,
      estimated_delivery_time: addMinutes(order7StartTime, 30),
      actual_delivery_time: null,
      status: 'delivering'
    });
    
    const deliveringTrackPoints = generateTrackPoints(
      locations[0].startLat, locations[0].startLng,
      (locations[0].startLat + locations[0].destLat) / 2,
      (locations[0].startLng + locations[0].destLng) / 2,
      order7StartTime, 15, true
    );
    await TrackPoint.bulkCreate(deliveringTrackPoints.map(tp => ({ ...tp, order_id: order7.id })));
    
    console.log(`创建了 7 个订单`);
    
    const exceptionDetector = require('../services/exceptionDetector');
    
    console.log('运行异常检测...');
    for (let i = 1; i <= 7; i++) {
      try {
        const exceptions = await exceptionDetector.detectAllExceptions(i);
        console.log(`订单 ${i}: 检测到 ${exceptions.length} 个异常`);
      } catch (err) {
        console.log(`订单 ${i}: 检测异常失败 - ${err.message}`);
      }
    }
    
    console.log('\n数据填充完成！');
    console.log('=== 数据摘要 ===');
    console.log(`骑手数量: ${riders.length}`);
    console.log('异常场景说明:');
    console.log('  - 订单1: 正常配送（无异常）');
    console.log('  - 订单2: 路线绕行（实际距离远超直线距离）');
    console.log('  - 订单3: 长时间停留（中途停留45分钟）');
    console.log('  - 订单4: 复合异常（轨迹缺失+长时间停留+超时配送，中间30分钟无数据同时导致超时和停留）');
    console.log('  - 订单5: 超时配送（超时20分钟）');
    console.log('  - 订单6: 提前签收（距离目的地很远就签收了）');
    console.log('  - 订单7: 配送中（无异常）');
    
    process.exit(0);
  } catch (error) {
    console.error('数据填充失败:', error);
    process.exit(1);
  }
}

seedData();
