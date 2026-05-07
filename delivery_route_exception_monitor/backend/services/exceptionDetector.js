const moment = require('moment');
const { ExceptionRecord, Order, TrackPoint } = require('../models');

const EXCEPTION_TYPES = {
  DETOUR: 'detour',
  LONG_STAY: 'long_stay',
  TIMEOUT: 'timeout',
  EARLY_SIGN: 'early_sign',
  TRACK_MISSING: 'track_missing'
};

const CONFIG = {
  detourThreshold: 1.5,
  detourHighSeverityRatio: 2.0,
  
  stayThresholdMinutes: 10,
  stayDistanceThreshold: 50,
  stayHighSeverityMinutes: 30,
  
  timeoutThresholdMinutes: 5,
  timeoutMediumSeverityMinutes: 15,
  timeoutHighSeverityMinutes: 30,
  
  earlySignDistanceThreshold: 200,
  earlySignTimeThreshold: -5,
  earlySignHighSeverityDistance: 500,
  
  trackMissingThreshold: 15,
  trackMissingHighSeverityMinutes: 30,
  
  trackIntervalMinutes: 5
};

function toRadians(degrees) {
  return degrees * (Math.PI / 180);
}

function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  
  return R * c;
}

function calculateTotalDistance(trackPoints) {
  if (!trackPoints || trackPoints.length < 2) return 0;
  
  let totalDistance = 0;
  for (let i = 1; i < trackPoints.length; i++) {
    const prev = trackPoints[i - 1];
    const curr = trackPoints[i];
    totalDistance += calculateDistance(
      parseFloat(prev.lat), parseFloat(prev.lng),
      parseFloat(curr.lat), parseFloat(curr.lng)
    );
  }
  
  return totalDistance;
}

async function detectDetour(order, trackPoints) {
  if (!trackPoints || trackPoints.length < 3) return [];
  
  const startLat = parseFloat(order.start_lat);
  const startLng = parseFloat(order.start_lng);
  const destLat = parseFloat(order.destination_lat);
  const destLng = parseFloat(order.destination_lng);
  
  const directDistance = calculateDistance(startLat, startLng, destLat, destLng);
  const actualDistance = calculateTotalDistance(trackPoints);
  
  const detourRatio = actualDistance / directDistance;
  
  if (detourRatio > CONFIG.detourThreshold) {
    const middleIndex = Math.floor(trackPoints.length / 2);
    const middlePoint = trackPoints[middleIndex];
    const severity = detourRatio > CONFIG.detourHighSeverityRatio ? 'high' : 'medium';
    
    const exception = {
      type: EXCEPTION_TYPES.DETOUR,
      severity,
      orderId: order.id,
      reason: `实际配送轨迹距离 ${(actualDistance / 1000).toFixed(2)}km，超出起点到终点直线距离 ${(directDistance / 1000).toFixed(2)}km 的 ${CONFIG.detourThreshold} 倍`,
      evidence: {
        directDistance: Number(directDistance.toFixed(2)),
        actualDistance: Number(actualDistance.toFixed(2)),
        detourRatio: Number(detourRatio.toFixed(2)),
        threshold: CONFIG.detourThreshold,
        highSeverityThreshold: CONFIG.detourHighSeverityRatio,
        unit: 'meters',
        ratioUnit: 'times'
      },
      suggestion: severity === 'high' 
        ? '高严重程度绕行：建议联系骑手确认是否偏离配送路线，是否存在配送顺序调整或地址错误'
        : '建议查看配送轨迹，确认是否为合理绕行（如道路拥堵、配送点多等），必要时联系骑手确认',
      
      exception_type: EXCEPTION_TYPES.DETOUR,
      description: `路线绕行，实际距离 ${(actualDistance / 1000).toFixed(2)}km，直线距离 ${(directDistance / 1000).toFixed(2)}km，绕行比例 ${((detourRatio - 1) * 100).toFixed(1)}%`,
      location_lat: parseFloat(middlePoint.lat),
      location_lng: parseFloat(middlePoint.lng),
      start_time: trackPoints[0].timestamp,
      end_time: trackPoints[trackPoints.length - 1].timestamp,
      extra_data: JSON.stringify({
        directDistance,
        actualDistance,
        detourRatio,
        threshold: CONFIG.detourThreshold,
        highSeverityThreshold: CONFIG.detourHighSeverityRatio
      })
    };
    
    return [exception];
  }
  
  return [];
}

async function detectLongStay(order, trackPoints) {
  if (!trackPoints || trackPoints.length < 2) return [];
  
  const exceptions = [];
  let stayStartIndex = 0;
  let stayStartPoint = trackPoints[0];
  
  for (let i = 1; i < trackPoints.length; i++) {
    const currentPoint = trackPoints[i];
    const distance = calculateDistance(
      parseFloat(stayStartPoint.lat), parseFloat(stayStartPoint.lng),
      parseFloat(currentPoint.lat), parseFloat(currentPoint.lng)
    );
    
    if (distance > CONFIG.stayDistanceThreshold) {
      const duration = moment(currentPoint.timestamp).diff(moment(stayStartPoint.timestamp), 'minutes');
      
      if (duration >= CONFIG.stayThresholdMinutes) {
        const severity = duration >= CONFIG.stayHighSeverityMinutes ? 'high' : 'medium';
        
        exceptions.push({
          type: EXCEPTION_TYPES.LONG_STAY,
          severity,
          orderId: order.id,
          reason: `骑手在位置 (${stayStartPoint.lat}, ${stayStartPoint.lng}) 停留了 ${duration} 分钟，超过阈值 ${CONFIG.stayThresholdMinutes} 分钟`,
          evidence: {
            duration,
            threshold: CONFIG.stayThresholdMinutes,
            distanceThreshold: CONFIG.stayDistanceThreshold,
            highSeverityThreshold: CONFIG.stayHighSeverityMinutes,
            stayLat: parseFloat(stayStartPoint.lat),
            stayLng: parseFloat(stayStartPoint.lng),
            unit: 'minutes'
          },
          suggestion: severity === 'high'
            ? '高严重程度停留：建议立即联系骑手确认是否遇到问题（如车辆故障、迷路、异常事件等），必要时启动应急处理流程'
            : '建议查看轨迹确认停留原因，可能是道路拥堵、配送点排队或短暂休息，可联系骑手确认',
          
          exception_type: EXCEPTION_TYPES.LONG_STAY,
          description: `长时间停留，停留时长 ${duration} 分钟，阈值 ${CONFIG.stayThresholdMinutes} 分钟`,
          location_lat: parseFloat(stayStartPoint.lat),
          location_lng: parseFloat(stayStartPoint.lng),
          start_time: stayStartPoint.timestamp,
          end_time: currentPoint.timestamp,
          extra_data: JSON.stringify({
            duration,
            threshold: CONFIG.stayThresholdMinutes,
            distanceThreshold: CONFIG.stayDistanceThreshold,
            highSeverityThreshold: CONFIG.stayHighSeverityMinutes
          })
        });
      }
      
      stayStartIndex = i;
      stayStartPoint = currentPoint;
    }
  }
  
  if (stayStartIndex < trackPoints.length - 1) {
    const lastPoint = trackPoints[trackPoints.length - 1];
    const duration = moment(lastPoint.timestamp).diff(moment(trackPoints[stayStartIndex].timestamp), 'minutes');
    
    if (duration >= CONFIG.stayThresholdMinutes) {
      const severity = duration >= CONFIG.stayHighSeverityMinutes ? 'high' : 'medium';
      
      exceptions.push({
        type: EXCEPTION_TYPES.LONG_STAY,
        severity,
        orderId: order.id,
        reason: `骑手在位置 (${trackPoints[stayStartIndex].lat}, ${trackPoints[stayStartIndex].lng}) 停留了 ${duration} 分钟，超过阈值 ${CONFIG.stayThresholdMinutes} 分钟`,
        evidence: {
          duration,
          threshold: CONFIG.stayThresholdMinutes,
          distanceThreshold: CONFIG.stayDistanceThreshold,
          highSeverityThreshold: CONFIG.stayHighSeverityMinutes,
          stayLat: parseFloat(trackPoints[stayStartIndex].lat),
          stayLng: parseFloat(trackPoints[stayStartIndex].lng),
          unit: 'minutes'
        },
        suggestion: severity === 'high'
          ? '高严重程度停留：建议立即联系骑手确认是否遇到问题（如车辆故障、迷路、异常事件等），必要时启动应急处理流程'
          : '建议查看轨迹确认停留原因，可能是道路拥堵、配送点排队或短暂休息，可联系骑手确认',
        
        exception_type: EXCEPTION_TYPES.LONG_STAY,
        description: `长时间停留，停留时长 ${duration} 分钟，阈值 ${CONFIG.stayThresholdMinutes} 分钟`,
        severity,
        location_lat: parseFloat(trackPoints[stayStartIndex].lat),
        location_lng: parseFloat(trackPoints[stayStartIndex].lng),
        start_time: trackPoints[stayStartIndex].timestamp,
        end_time: lastPoint.timestamp,
        extra_data: JSON.stringify({
          duration,
          threshold: CONFIG.stayThresholdMinutes,
          highSeverityThreshold: CONFIG.stayHighSeverityMinutes
        })
      });
    }
  }
  
  return exceptions;
}

async function detectTimeout(order) {
  if (order.status !== 'delivered' && order.status !== 'delivering') return [];
  
  const exceptions = [];
  
  if (order.actual_delivery_time) {
    const actualTime = moment(order.actual_delivery_time);
    const estimatedTime = moment(order.estimated_delivery_time);
    const delayMinutes = actualTime.diff(estimatedTime, 'minutes');
    
    if (delayMinutes > CONFIG.timeoutThresholdMinutes) {
      const severity = delayMinutes >= CONFIG.timeoutHighSeverityMinutes ? 'high' : 
                       delayMinutes >= CONFIG.timeoutMediumSeverityMinutes ? 'medium' : 'low';
      
      exceptions.push({
        type: EXCEPTION_TYPES.TIMEOUT,
        severity,
        orderId: order.id,
        reason: `实际送达时间 ${actualTime.format('HH:mm')} 比预计 ${estimatedTime.format('HH:mm')} 晚 ${delayMinutes} 分钟，超过阈值 ${CONFIG.timeoutThresholdMinutes} 分钟`,
        evidence: {
          delayMinutes,
          threshold: CONFIG.timeoutThresholdMinutes,
          mediumSeverityThreshold: CONFIG.timeoutMediumSeverityMinutes,
          highSeverityThreshold: CONFIG.timeoutHighSeverityMinutes,
          estimatedTime: order.estimated_delivery_time,
          actualTime: order.actual_delivery_time,
          unit: 'minutes'
        },
        suggestion: severity === 'high'
          ? '高严重程度超时：建议立即联系骑手确认配送进度，是否遇到严重问题（如车辆故障、交通事故等），必要时联系客户说明情况'
          : severity === 'medium'
            ? '中等超时：建议联系骑手确认配送进度，是否有道路拥堵或配送点延迟，可考虑联系客户告知预计送达时间'
            : '轻微超时：建议查看骑手其他订单状态，确认是否存在配送顺序调整，可暂时观察',
        
        exception_type: EXCEPTION_TYPES.TIMEOUT,
        description: `超时配送，预计 ${estimatedTime.format('HH:mm')}，实际 ${actualTime.format('HH:mm')}，超时 ${delayMinutes} 分钟`,
        location_lat: parseFloat(order.destination_lat),
        location_lng: parseFloat(order.destination_lng),
        end_time: order.actual_delivery_time,
        extra_data: JSON.stringify({
          estimatedTime: order.estimated_delivery_time,
          actualTime: order.actual_delivery_time,
          delayMinutes,
          threshold: CONFIG.timeoutThresholdMinutes,
          mediumSeverityThreshold: CONFIG.timeoutMediumSeverityMinutes,
          highSeverityThreshold: CONFIG.timeoutHighSeverityMinutes
        })
      });
    }
  }
  
  return exceptions;
}

async function detectEarlySign(order, trackPoints) {
  if (order.status !== 'delivered' || !order.actual_delivery_time) return [];
  if (!trackPoints || trackPoints.length < 2) return [];
  
  const exceptions = [];
  const signTime = moment(order.actual_delivery_time);
  const lastTrackPoint = trackPoints[trackPoints.length - 1];
  const lastTrackTime = moment(lastTrackPoint.timestamp);
  
  const distanceToDest = calculateDistance(
    parseFloat(lastTrackPoint.lat), parseFloat(lastTrackPoint.lng),
    parseFloat(order.destination_lat), parseFloat(order.destination_lng)
  );
  
  const timeDiff = signTime.diff(lastTrackTime, 'minutes');
  
  if (distanceToDest > CONFIG.earlySignDistanceThreshold || timeDiff < CONFIG.earlySignTimeThreshold) {
    let description = '';
    let reasons = [];
    if (distanceToDest > CONFIG.earlySignDistanceThreshold) {
      description += `签收位置距离目的地 ${distanceToDest.toFixed(0)} 米`;
      reasons.push(`签收位置距离目的地 ${distanceToDest.toFixed(0)} 米，超过阈值 ${CONFIG.earlySignDistanceThreshold} 米`);
    }
    if (timeDiff < CONFIG.earlySignTimeThreshold) {
      description += `${description ? '，' : ''}签收时间早于最后轨迹点 ${Math.abs(timeDiff)} 分钟`;
      reasons.push(`签收时间早于最后轨迹点 ${Math.abs(timeDiff)} 分钟，超过阈值 ${Math.abs(CONFIG.earlySignTimeThreshold)} 分钟`);
    }
    
    const severity = distanceToDest > CONFIG.earlySignHighSeverityDistance ? 'high' : 'medium';
    
    exceptions.push({
      type: EXCEPTION_TYPES.EARLY_SIGN,
      severity,
      orderId: order.id,
      reason: reasons.join('，'),
      evidence: {
        distanceToDest: Number(distanceToDest.toFixed(2)),
        timeDiff,
        distanceThreshold: CONFIG.earlySignDistanceThreshold,
        timeThreshold: CONFIG.earlySignTimeThreshold,
        highSeverityDistance: CONFIG.earlySignHighSeverityDistance,
        lastTrackLat: parseFloat(lastTrackPoint.lat),
        lastTrackLng: parseFloat(lastTrackPoint.lng),
        destLat: parseFloat(order.destination_lat),
        destLng: parseFloat(order.destination_lng),
        distanceUnit: 'meters',
        timeUnit: 'minutes'
      },
      suggestion: severity === 'high'
        ? '高严重程度提前签收：建议立即联系骑手确认是否存在虚假签收行为，检查是否有订单纠纷风险，必要时联系客户确认实际送达情况'
        : '建议联系骑手确认签收情况，查看是否存在定位漂移或操作失误，可联系客户确认实际送达时间',
      
      exception_type: EXCEPTION_TYPES.EARLY_SIGN,
      description: `疑似提前签收：${description}`,
      location_lat: parseFloat(order.destination_lat),
      location_lng: parseFloat(order.destination_lng),
      end_time: order.actual_delivery_time,
      extra_data: JSON.stringify({
        distanceToDest,
        timeDiff,
        signTime: order.actual_delivery_time,
        lastTrackTime: lastTrackPoint.timestamp,
        distanceThreshold: CONFIG.earlySignDistanceThreshold,
        timeThreshold: CONFIG.earlySignTimeThreshold,
        highSeverityDistance: CONFIG.earlySignHighSeverityDistance
      })
    });
  }
  
  return exceptions;
}

async function detectTrackMissing(order, trackPoints) {
  if (!trackPoints || trackPoints.length === 0) {
    return [{
      type: EXCEPTION_TYPES.TRACK_MISSING,
      severity: 'critical',
      orderId: order.id,
      reason: '完全无轨迹数据，无法监控配送路线',
      evidence: {
        totalPoints: 0,
        threshold: CONFIG.trackMissingThreshold,
        highSeverityThreshold: CONFIG.trackMissingHighSeverityMinutes
      },
      suggestion: '严重异常：立即联系骑手确认设备状态，检查是否存在定位关闭、设备故障或信号问题，必要时启动紧急联系流程',
      
      exception_type: EXCEPTION_TYPES.TRACK_MISSING,
      description: '完全无轨迹数据',
      location_lat: parseFloat(order.start_lat),
      location_lng: parseFloat(order.start_lng),
      extra_data: JSON.stringify({
        totalPoints: 0,
        threshold: CONFIG.trackMissingThreshold,
        highSeverityThreshold: CONFIG.trackMissingHighSeverityMinutes
      })
    }];
  }
  
  const exceptions = [];
  
  for (let i = 1; i < trackPoints.length; i++) {
    const prev = trackPoints[i - 1];
    const curr = trackPoints[i];
    const timeDiff = moment(curr.timestamp).diff(moment(prev.timestamp), 'minutes');
    
    if (timeDiff > CONFIG.trackMissingThreshold) {
      const severity = timeDiff > CONFIG.trackMissingHighSeverityMinutes ? 'high' : 'medium';
      
      exceptions.push({
        type: EXCEPTION_TYPES.TRACK_MISSING,
        severity,
        orderId: order.id,
        reason: `相邻轨迹点时间间隔 ${timeDiff} 分钟，超过阈值 ${CONFIG.trackMissingThreshold} 分钟`,
        evidence: {
          timeDiff,
          threshold: CONFIG.trackMissingThreshold,
          highSeverityThreshold: CONFIG.trackMissingHighSeverityMinutes,
          prevLat: parseFloat(prev.lat),
          prevLng: parseFloat(prev.lng),
          prevTime: prev.timestamp,
          currTime: curr.timestamp,
          unit: 'minutes'
        },
        suggestion: severity === 'high'
          ? '高严重程度轨迹缺失：建议立即联系骑手确认是否存在信号问题或设备故障，检查是否有长时间无定位数据'
          : '建议查看轨迹数据，确认是否存在定位漂移或信号波动，可联系骑手确认设备状态',
        
        exception_type: EXCEPTION_TYPES.TRACK_MISSING,
        description: `轨迹数据缺失，前一个轨迹点时间：${moment(prev.timestamp).format('HH:mm')}，后一个：${moment(curr.timestamp).format('HH:mm')}，间隔 ${timeDiff} 分钟`,
        location_lat: parseFloat(prev.lat),
        location_lng: parseFloat(prev.lng),
        start_time: prev.timestamp,
        end_time: curr.timestamp,
        extra_data: JSON.stringify({
          timeDiff,
          threshold: CONFIG.trackMissingThreshold,
          highSeverityThreshold: CONFIG.trackMissingHighSeverityMinutes,
          prevTime: prev.timestamp,
          currTime: curr.timestamp
        })
      });
    }
  }
  
  return exceptions;
}

async function detectAllExceptions(orderId) {
  const order = await Order.findByPk(orderId);
  if (!order) {
    throw new Error(`订单 ${orderId} 不存在`);
  }
  
  const trackPoints = await TrackPoint.findAll({
    where: { order_id: orderId },
    order: [['timestamp', 'ASC']]
  });
  
  const existingExceptions = await ExceptionRecord.findAll({
    where: { order_id: orderId }
  });
  
  await ExceptionRecord.destroy({
    where: { order_id: orderId }
  });
  
  const allExceptions = [];
  
  const detourExceptions = await detectDetour(order, trackPoints);
  allExceptions.push(...detourExceptions);
  
  const stayExceptions = await detectLongStay(order, trackPoints);
  allExceptions.push(...stayExceptions);
  
  const timeoutExceptions = await detectTimeout(order);
  allExceptions.push(...timeoutExceptions);
  
  const earlySignExceptions = await detectEarlySign(order, trackPoints);
  allExceptions.push(...earlySignExceptions);
  
  const trackMissingExceptions = await detectTrackMissing(order, trackPoints);
  allExceptions.push(...trackMissingExceptions);
  
  const createdExceptions = [];
  for (const exception of allExceptions) {
    const created = await ExceptionRecord.create({
      order_id: orderId,
      ...exception
    });
    createdExceptions.push(created);
  }
  
  return createdExceptions;
}

module.exports = {
  EXCEPTION_TYPES,
  CONFIG,
  calculateDistance,
  calculateTotalDistance,
  detectDetour,
  detectLongStay,
  detectTimeout,
  detectEarlySign,
  detectTrackMissing,
  detectAllExceptions
};
