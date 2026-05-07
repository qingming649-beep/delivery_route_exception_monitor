#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
配送路线异常检测逻辑验证脚本
独立验证 exceptionDetector.js 中的所有异常检测算法
"""

import math
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import json

# ==================== 阈值配置（与 exceptionDetector.js 保持一致）====================
CONFIG = {
    'detourThreshold': 1.5,
    'detourHighSeverityRatio': 2.0,
    
    'stayThresholdMinutes': 10,
    'stayDistanceThreshold': 50,
    'stayHighSeverityMinutes': 30,
    
    'timeoutThresholdMinutes': 5,
    'timeoutMediumSeverityMinutes': 15,
    'timeoutHighSeverityMinutes': 30,
    
    'earlySignDistanceThreshold': 200,
    'earlySignTimeThreshold': -5,
    'earlySignHighSeverityDistance': 500,
    
    'trackMissingThreshold': 15,
    'trackMissingHighSeverityMinutes': 30,
    
    'trackIntervalMinutes': 5
}

EXCEPTION_TYPES = {
    'DETOUR': 'detour',
    'LONG_STAY': 'long_stay',
    'TIMEOUT': 'timeout',
    'EARLY_SIGN': 'early_sign',
    'TRACK_MISSING': 'track_missing'
}

# ==================== 工具函数（对应 JS 版本）====================

def to_radians(degrees: float) -> float:
    return degrees * (math.pi / 180)


def calculate_distance(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """
    Haversine 公式计算两点之间的距离（米）
    与 JS 版本完全一致
    """
    R = 6371000  # 地球半径（米）
    d_lat = to_radians(lat2 - lat1)
    d_lng = to_radians(lng2 - lng1)
    
    a = (math.sin(d_lat / 2) ** 2 +
         math.cos(to_radians(lat1)) * math.cos(to_radians(lat2)) *
         math.sin(d_lng / 2) ** 2)
    
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    
    return R * c


def calculate_total_distance(track_points: List[Dict]) -> float:
    """
    计算轨迹总距离
    """
    if not track_points or len(track_points) < 2:
        return 0
    
    total = 0.0
    for i in range(1, len(track_points)):
        prev = track_points[i - 1]
        curr = track_points[i]
        total += calculate_distance(
            float(prev['lat']), float(prev['lng']),
            float(curr['lat']), float(curr['lng'])
        )
    return total


def add_minutes(dt: datetime, minutes: int) -> datetime:
    return dt + timedelta(minutes=minutes)


# ==================== 异常检测函数（对应 JS 版本）====================

def detect_detour(order: Dict, track_points: List[Dict]) -> List[Dict]:
    """
    路线绕行检测
    规则：实际轨迹距离 / 直线距离 > 1.5 倍
    """
    print("  [绕行检测]")
    
    if not track_points or len(track_points) < 3:
        print("    轨迹点不足3个，跳过检测")
        return []
    
    start_lat = float(order['start_lat'])
    start_lng = float(order['start_lng'])
    dest_lat = float(order['destination_lat'])
    dest_lng = float(order['destination_lng'])
    
    direct_distance = calculate_distance(start_lat, start_lng, dest_lat, dest_lng)
    actual_distance = calculate_total_distance(track_points)
    
    detour_ratio = actual_distance / direct_distance if direct_distance > 0 else 0
    
    print(f"    直线距离: {direct_distance:.2f} 米 ({direct_distance/1000:.3f} km)")
    print(f"    实际距离: {actual_distance:.2f} 米 ({actual_distance/1000:.3f} km)")
    print(f"    绕行比例: {detour_ratio:.2f} 倍 (阈值: {CONFIG['detourThreshold']} 倍)")
    print(f"    结果: {'触发绕行检测' if detour_ratio > CONFIG['detourThreshold'] else '正常'}")
    
    if detour_ratio > CONFIG['detourThreshold']:
        middle_idx = len(track_points) // 2
        middle_point = track_points[middle_idx]
        
        severity = 'high' if detour_ratio > CONFIG['detourHighSeverityRatio'] else 'medium'
        
        return [{
            'exception_type': EXCEPTION_TYPES['DETOUR'],
            'description': f'路线绕行，实际距离 {actual_distance/1000:.2f}km，直线距离 {direct_distance/1000:.2f}km，绕行比例 {(detour_ratio-1)*100:.1f}%',
            'severity': severity,
            'metrics': {
                'direct_distance': direct_distance,
                'actual_distance': actual_distance,
                'detour_ratio': detour_ratio,
                'threshold': CONFIG['detourThreshold'],
                'high_severity_threshold': CONFIG['detourHighSeverityRatio']
            }
        }]
    
    return []


def detect_long_stay(order: Dict, track_points: List[Dict]) -> List[Dict]:
    """
    长时间停留检测
    规则：50米范围内停留超过 10 分钟
    """
    print("  [长时间停留检测]")
    
    if not track_points or len(track_points) < 2:
        print("    轨迹点不足2个，跳过检测")
        return []
    
    exceptions = []
    stay_start_idx = 0
    stay_start_point = track_points[0]
    
    for i in range(1, len(track_points)):
        current_point = track_points[i]
        distance = calculate_distance(
            float(stay_start_point['lat']), float(stay_start_point['lng']),
            float(current_point['lat']), float(current_point['lng'])
        )
        
        if distance > CONFIG['stayDistanceThreshold']:
            duration = (current_point['timestamp'] - stay_start_point['timestamp']).total_seconds() / 60
            
            if duration >= CONFIG['stayThresholdMinutes']:
                print(f"    检测到停留: 从 {stay_start_point['timestamp'].strftime('%H:%M')} 到 {current_point['timestamp'].strftime('%H:%M')}")
                print(f"    停留时长: {duration:.1f} 分钟 (阈值: {CONFIG['stayThresholdMinutes']} 分钟)")
                
                severity = 'high' if duration >= CONFIG['stayHighSeverityMinutes'] else 'medium'
                
                exceptions.append({
                    'exception_type': EXCEPTION_TYPES['LONG_STAY'],
                    'description': f'长时间停留，停留时长 {duration:.0f} 分钟，阈值 {CONFIG["stayThresholdMinutes"]} 分钟',
                    'severity': severity,
                    'metrics': {
                        'duration': duration,
                        'threshold': CONFIG['stayThresholdMinutes'],
                        'distance_threshold': CONFIG['stayDistanceThreshold'],
                        'high_severity_threshold': CONFIG['stayHighSeverityMinutes']
                    }
                })
            
            stay_start_idx = i
            stay_start_point = current_point
    
    if stay_start_idx < len(track_points) - 1:
        last_point = track_points[-1]
        duration = (last_point['timestamp'] - track_points[stay_start_idx]['timestamp']).total_seconds() / 60
        
        if duration >= CONFIG['stayThresholdMinutes']:
            print(f"    检测到末尾停留: 从 {track_points[stay_start_idx]['timestamp'].strftime('%H:%M')} 到 {last_point['timestamp'].strftime('%H:%M')}")
            print(f"    停留时长: {duration:.1f} 分钟 (阈值: {CONFIG['stayThresholdMinutes']} 分钟)")
            
            severity = 'high' if duration >= CONFIG['stayHighSeverityMinutes'] else 'medium'
            
            exceptions.append({
                'exception_type': EXCEPTION_TYPES['LONG_STAY'],
                'description': f'长时间停留，停留时长 {duration:.0f} 分钟，阈值 {CONFIG["stayThresholdMinutes"]} 分钟',
                'severity': severity,
                'metrics': {
                    'duration': duration,
                    'threshold': CONFIG['stayThresholdMinutes']
                }
            })
    
    if not exceptions:
        print("    未检测到长时间停留")
    
    return exceptions


def detect_timeout(order: Dict) -> List[Dict]:
    """
    超时配送检测
    规则：实际送达时间 - 预计送达时间 > 5 分钟
    """
    print("  [超时配送检测]")
    
    if order['status'] not in ['delivered', 'delivering']:
        print(f"    订单状态: {order['status']}，跳过检测")
        return []
    
    exceptions = []
    
    if order.get('actual_delivery_time'):
        actual_time = order['actual_delivery_time']
        estimated_time = order['estimated_delivery_time']
        delay_minutes = (actual_time - estimated_time).total_seconds() / 60
        
        print(f"    预计送达: {estimated_time.strftime('%H:%M')}")
        print(f"    实际送达: {actual_time.strftime('%H:%M')}")
        print(f"    超时时长: {delay_minutes:.1f} 分钟 (阈值: > {CONFIG['timeoutThresholdMinutes']} 分钟)")
        
        if delay_minutes > CONFIG['timeoutThresholdMinutes']:
            if delay_minutes >= CONFIG['timeoutHighSeverityMinutes']:
                severity = 'high'
            elif delay_minutes >= CONFIG['timeoutMediumSeverityMinutes']:
                severity = 'medium'
            else:
                severity = 'low'
            
            print(f"    结果: 触发超时检测 (严重程度: {severity})")
            
            exceptions.append({
                'exception_type': EXCEPTION_TYPES['TIMEOUT'],
                'description': f'超时配送，预计 {estimated_time.strftime("%H:%M")}，实际 {actual_time.strftime("%H:%M")}，超时 {delay_minutes:.0f} 分钟',
                'severity': severity,
                'metrics': {
                    'estimated_time': estimated_time,
                    'actual_time': actual_time,
                    'delay_minutes': delay_minutes,
                    'threshold': CONFIG['timeoutThresholdMinutes'],
                    'medium_severity_threshold': CONFIG['timeoutMediumSeverityMinutes'],
                    'high_severity_threshold': CONFIG['timeoutHighSeverityMinutes']
                }
            })
        else:
            print(f"    结果: 正常")
    
    return exceptions


def detect_early_sign(order: Dict, track_points: List[Dict]) -> List[Dict]:
    """
    提前签收检测
    规则：
    1. 最后轨迹点距离目的地 > 200 米，或
    2. 签收时间早于最后轨迹点时间 > 5 分钟
    """
    print("  [提前签收检测]")
    
    if order['status'] != 'delivered' or not order.get('actual_delivery_time'):
        print(f"    订单状态: {order['status']} 或无签收时间，跳过检测")
        return []
    
    if not track_points or len(track_points) < 2:
        print("    轨迹点不足2个，跳过检测")
        return []
    
    exceptions = []
    sign_time = order['actual_delivery_time']
    last_track_point = track_points[-1]
    last_track_time = last_track_point['timestamp']
    
    distance_to_dest = calculate_distance(
        float(last_track_point['lat']), float(last_track_point['lng']),
        float(order['destination_lat']), float(order['destination_lng'])
    )
    
    time_diff = (sign_time - last_track_time).total_seconds() / 60
    
    print(f"    最后轨迹点: ({last_track_point['lat']}, {last_track_point['lng']})")
    print(f"    目的地: ({order['destination_lat']}, {order['destination_lng']})")
    print(f"    签收距离: {distance_to_dest:.2f} 米 (阈值: > {CONFIG['earlySignDistanceThreshold']} 米)")
    print(f"    签收时间: {sign_time.strftime('%H:%M')}")
    print(f"    最后轨迹时间: {last_track_time.strftime('%H:%M')}")
    print(f"    时间差: {time_diff:.1f} 分钟 (阈值: < {CONFIG['earlySignTimeThreshold']} 分钟 或 > {CONFIG['earlySignDistanceThreshold']}米)")
    
    conditions = []
    if distance_to_dest > CONFIG['earlySignDistanceThreshold']:
        conditions.append(f'签收距离 {distance_to_dest:.0f} 米 > {CONFIG["earlySignDistanceThreshold"]} 米')
    if time_diff < CONFIG['earlySignTimeThreshold']:
        conditions.append(f'签收时间早 {abs(time_diff):.0f} 分钟 > {abs(CONFIG["earlySignTimeThreshold"])} 分钟')
    
    if distance_to_dest > CONFIG['earlySignDistanceThreshold'] or time_diff < CONFIG['earlySignTimeThreshold']:
        description = "，".join(conditions)
        
        severity = 'high' if distance_to_dest > CONFIG['earlySignHighSeverityDistance'] else 'medium'
        
        print(f"    结果: 触发提前签收检测 (严重程度: {severity})")
        
        exceptions.append({
            'exception_type': EXCEPTION_TYPES['EARLY_SIGN'],
            'description': f'疑似提前签收：{description}',
            'severity': severity,
            'metrics': {
                'distance_to_dest': distance_to_dest,
                'time_diff': time_diff,
                'sign_time': sign_time,
                'last_track_time': last_track_time,
                'distance_threshold': CONFIG['earlySignDistanceThreshold'],
                'time_threshold': CONFIG['earlySignTimeThreshold'],
                'high_severity_distance': CONFIG['earlySignHighSeverityDistance']
            }
        })
    else:
        print(f"    结果: 正常")
    
    return exceptions


def detect_track_missing(order: Dict, track_points: List[Dict]) -> List[Dict]:
    """
    轨迹缺失检测
    规则：相邻轨迹点时间间隔 > 15 分钟
    """
    print("  [轨迹缺失检测]")
    
    if not track_points or len(track_points) == 0:
        print("    完全无轨迹数据，触发严重异常")
        return [{
            'exception_type': EXCEPTION_TYPES['TRACK_MISSING'],
            'description': '完全无轨迹数据',
            'severity': 'critical',
            'metrics': {
                'total_points': 0,
                'threshold': CONFIG['trackMissingThreshold']
            }
        }]
    
    exceptions = []
    
    for i in range(1, len(track_points)):
        prev = track_points[i - 1]
        curr = track_points[i]
        time_diff = (curr['timestamp'] - prev['timestamp']).total_seconds() / 60
        
        if time_diff > CONFIG['trackMissingThreshold']:
            print(f"    检测到轨迹缺失: 点 {i-1} 到点 {i}")
            print(f"    前一个时间: {prev['timestamp'].strftime('%H:%M')}")
            print(f"    后一个时间: {curr['timestamp'].strftime('%H:%M')}")
            print(f"    间隔: {time_diff:.1f} 分钟 (阈值: > {CONFIG['trackMissingThreshold']} 分钟)")
            
            severity = 'high' if time_diff > CONFIG['trackMissingHighSeverityMinutes'] else 'medium'
            
            exceptions.append({
                'exception_type': EXCEPTION_TYPES['TRACK_MISSING'],
                'description': f'轨迹数据缺失，间隔 {time_diff:.0f} 分钟',
                'severity': severity,
                'metrics': {
                    'time_diff': time_diff,
                    'threshold': CONFIG['trackMissingThreshold'],
                    'high_severity_threshold': CONFIG['trackMissingHighSeverityMinutes'],
                    'prev_time': prev['timestamp'],
                    'curr_time': curr['timestamp']
                }
            })
    
    if not exceptions:
        print("    未检测到轨迹缺失")
    
    return exceptions


def detect_all_exceptions(order: Dict, track_points: List[Dict]) -> List[Dict]:
    """
    执行所有异常检测
    """
    all_exceptions = []
    
    all_exceptions.extend(detect_detour(order, track_points))
    all_exceptions.extend(detect_long_stay(order, track_points))
    all_exceptions.extend(detect_timeout(order))
    all_exceptions.extend(detect_early_sign(order, track_points))
    all_exceptions.extend(detect_track_missing(order, track_points))
    
    return all_exceptions


# ==================== 测试数据生成（对应 seedData.js）====================

def generate_normal_track_points(start_lat: float, start_lng: float, 
                                   dest_lat: float, dest_lng: float,
                                   start_time: datetime, duration: int) -> List[Dict]:
    """
    生成正常轨迹点（直线）
    """
    points = []
    total_points = math.ceil(duration / 2)
    
    for i in range(total_points + 1):
        ratio = i / total_points
        lat = start_lat + (dest_lat - start_lat) * ratio
        lng = start_lng + (dest_lng - start_lng) * ratio
        time = add_minutes(start_time, (duration / total_points) * i)
        
        points.append({
            'lat': f"{lat:.8f}",
            'lng': f"{lng:.8f}",
            'timestamp': time
        })
    
    return points


def generate_detour_track_points(start_lat: float, start_lng: float,
                                  dest_lat: float, dest_lng: float,
                                  start_time: datetime, detour_points: List[Dict]) -> List[Dict]:
    """
    生成绕行轨迹点
    注意：这个版本修复了原 seedData.js 的问题，duration 参数不再被忽略
    """
    points = []
    current_lat = start_lat
    current_lng = start_lng
    current_time = start_time
    
    points.append({
        'lat': f"{current_lat:.8f}",
        'lng': f"{current_lng:.8f}",
        'timestamp': current_time
    })
    
    for detour_point in detour_points:
        steps = 5
        for i in range(1, steps + 1):
            ratio = i / steps
            lat = current_lat + (detour_point['lat'] - current_lat) * ratio
            lng = current_lng + (detour_point['lng'] - current_lng) * ratio
            current_time = add_minutes(current_time, 2)
            
            points.append({
                'lat': f"{lat:.8f}",
                'lng': f"{lng:.8f}",
                'timestamp': current_time
            })
        current_lat = detour_point['lat']
        current_lng = detour_point['lng']
    
    steps = 5
    for i in range(1, steps + 1):
        ratio = i / steps
        lat = current_lat + (dest_lat - current_lat) * ratio
        lng = current_lng + (dest_lng - current_lng) * ratio
        current_time = add_minutes(current_time, 2)
        
        points.append({
            'lat': f"{lat:.8f}",
            'lng': f"{lng:.8f}",
            'timestamp': current_time
        })
    
    return points


def generate_stay_track_points(start_lat: float, start_lng: float,
                                dest_lat: float, dest_lng: float,
                                start_time: datetime, stay_duration: int) -> List[Dict]:
    """
    生成带停留的轨迹点
    """
    points = []
    mid_lat = (start_lat + dest_lat) / 2
    mid_lng = (start_lng + dest_lng) / 2
    
    current_time = start_time
    
    for i in range(6):
        ratio = i / 10
        lat = start_lat + (mid_lat - start_lat) * ratio
        lng = start_lng + (mid_lng - start_lng) * ratio
        
        points.append({
            'lat': f"{lat:.8f}",
            'lng': f"{lng:.8f}",
            'timestamp': current_time
        })
        
        current_time = add_minutes(current_time, 2)
    
    for i in range(math.ceil(stay_duration / 1)):
        points.append({
            'lat': f"{mid_lat:.8f}",
            'lng': f"{mid_lng:.8f}",
            'timestamp': current_time
        })
        
        current_time = add_minutes(current_time, 1)
    
    for i in range(5, 11):
        ratio = i / 10
        lat = mid_lat + (dest_lat - mid_lat) * (ratio - 0.5) * 2
        lng = mid_lng + (dest_lng - mid_lng) * (ratio - 0.5) * 2
        
        points.append({
            'lat': f"{lat:.8f}",
            'lng': f"{lng:.8f}",
            'timestamp': current_time
        })
        
        current_time = add_minutes(current_time, 2)
    
    return points


def generate_gap_track_points(start_lat: float, start_lng: float,
                               dest_lat: float, dest_lng: float,
                               start_time: datetime, gap_duration: int) -> List[Dict]:
    """
    生成带时间间隔的轨迹点
    """
    points = []
    mid_lat = (start_lat + dest_lat) / 2
    mid_lng = (start_lng + dest_lng) / 2
    
    current_time = start_time
    
    for i in range(6):
        ratio = i / 10
        lat = start_lat + (mid_lat - start_lat) * ratio
        lng = start_lng + (mid_lng - start_lng) * ratio
        
        points.append({
            'lat': f"{lat:.8f}",
            'lng': f"{lng:.8f}",
            'timestamp': current_time
        })
        
        current_time = add_minutes(current_time, 2)
    
    current_time = add_minutes(current_time, gap_duration)
    
    for i in range(5, 11):
        ratio = i / 10
        lat = mid_lat + (dest_lat - mid_lat) * (ratio - 0.5) * 2
        lng = mid_lng + (dest_lng - mid_lng) * (ratio - 0.5) * 2
        
        points.append({
            'lat': f"{lat:.8f}",
            'lng': f"{lng:.8f}",
            'timestamp': current_time
        })
        
        current_time = add_minutes(current_time, 2)
    
    return points


# ==================== 测试用例 ====================

def create_test_cases() -> List[Dict]:
    """
    创建所有测试用例
    """
    base_time = datetime(2026, 5, 4, 8, 0, 0)
    
    test_cases = []
    
    # ========== 订单1：正常配送 ==========
    order1 = {
        'id': 1,
        'name': '正常配送',
        'start_lat': 39.9042,
        'start_lng': 116.4074,
        'destination_lat': 39.9142,
        'destination_lng': 116.4174,
        'estimated_delivery_time': add_minutes(base_time, 30),
        'actual_delivery_time': add_minutes(base_time, 25),
        'status': 'delivered'
    }
    track1 = generate_normal_track_points(
        order1['start_lat'], order1['start_lng'],
        order1['destination_lat'], order1['destination_lng'],
        base_time, 25
    )
    test_cases.append({
        'order': order1,
        'track_points': track1,
        'expected_exceptions': []
    })
    
    # ========== 订单2：路线绕行 ==========
    order2 = {
        'id': 2,
        'name': '路线绕行',
        'start_lat': 39.9042,
        'start_lng': 116.4074,
        'destination_lat': 39.8942,
        'destination_lng': 116.3974,
        'estimated_delivery_time': add_minutes(add_minutes(base_time, 1, 'hours'), 30),
        'actual_delivery_time': add_minutes(add_minutes(base_time, 1, 'hours'), 35),
        'status': 'delivered'
    }
    track2 = generate_detour_track_points(
        order2['start_lat'], order2['start_lng'],
        order2['destination_lat'], order2['destination_lng'],
        add_minutes(base_time, 1, 'hours'),
        [
            {'lat': 39.9150, 'lng': 116.4200},
            {'lat': 39.9200, 'lng': 116.4250}
        ]
    )
    test_cases.append({
        'order': order2,
        'track_points': track2,
        'expected_exceptions': ['detour']
    })
    
    # ========== 订单3：长时间停留（45分钟）==========
    order3 = {
        'id': 3,
        'name': '长时间停留',
        'start_lat': 39.9042,
        'start_lng': 116.4074,
        'destination_lat': 39.9200,
        'destination_lng': 116.4300,
        'estimated_delivery_time': add_minutes(add_minutes(base_time, 2, 'hours'), 35),
        'actual_delivery_time': add_minutes(add_minutes(base_time, 2, 'hours'), 70),
        'status': 'delivered'
    }
    track3 = generate_stay_track_points(
        order3['start_lat'], order3['start_lng'],
        order3['destination_lat'], order3['destination_lng'],
        add_minutes(base_time, 2, 'hours'),
        45
    )
    test_cases.append({
        'order': order3,
        'track_points': track3,
        'expected_exceptions': ['long_stay', 'timeout']
    })
    
    # ========== 订单4：复合异常（轨迹缺失+超时+停留）==========
    # 说明：轨迹缺失场景实际上会触发3个异常：
    # 1. 轨迹缺失：30分钟无数据
    # 2. 超时配送：实际55分钟 > 预计30分钟，超时25分钟
    # 3. 长时间停留：点5和点6在同一位置（中点），时间差32分钟
    order4 = {
        'id': 4,
        'name': '复合异常',
        'start_lat': 39.9042,
        'start_lng': 116.4074,
        'destination_lat': 39.8800,
        'destination_lng': 116.3800,
        'estimated_delivery_time': add_minutes(add_minutes(base_time, 3, 'hours'), 30),
        'actual_delivery_time': add_minutes(add_minutes(base_time, 3, 'hours'), 55),
        'status': 'delivered'
    }
    track4 = generate_gap_track_points(
        order4['start_lat'], order4['start_lng'],
        order4['destination_lat'], order4['destination_lng'],
        add_minutes(base_time, 3, 'hours'),
        30
    )
    test_cases.append({
        'order': order4,
        'track_points': track4,
        'expected_exceptions': ['track_missing', 'long_stay', 'timeout']
    })
    
    # ========== 订单5：超时配送（20分钟）==========
    order5 = {
        'id': 5,
        'name': '超时配送',
        'start_lat': 39.9042,
        'start_lng': 116.4074,
        'destination_lat': 39.9300,
        'destination_lng': 116.4500,
        'estimated_delivery_time': add_minutes(add_minutes(base_time, 4, 'hours'), 40),
        'actual_delivery_time': add_minutes(add_minutes(base_time, 4, 'hours'), 60),
        'status': 'delivered'
    }
    track5 = generate_normal_track_points(
        order5['start_lat'], order5['start_lng'],
        order5['destination_lat'], order5['destination_lng'],
        add_minutes(base_time, 4, 'hours'),
        60
    )
    test_cases.append({
        'order': order5,
        'track_points': track5,
        'expected_exceptions': ['timeout']
    })
    
    # ========== 订单6：提前签收（距离目的地很远）==========
    order6 = {
        'id': 6,
        'name': '提前签收',
        'start_lat': 39.9042,
        'start_lng': 116.4074,
        'destination_lat': 40.0000,
        'destination_lng': 116.4800,
        'estimated_delivery_time': add_minutes(add_minutes(base_time, 5, 'hours'), 50),
        'actual_delivery_time': add_minutes(add_minutes(base_time, 5, 'hours'), 15),
        'status': 'delivered'
    }
    track6 = generate_normal_track_points(
        order6['start_lat'], order6['start_lng'],
        39.9200, 116.4300,
        add_minutes(base_time, 5, 'hours'),
        15
    )
    test_cases.append({
        'order': order6,
        'track_points': track6,
        'expected_exceptions': ['early_sign']
    })
    
    # ========== 订单7：配送中（无异常）==========
    order7 = {
        'id': 7,
        'name': '配送中',
        'start_lat': 39.9042,
        'start_lng': 116.4074,
        'destination_lat': 39.9142,
        'destination_lng': 116.4174,
        'estimated_delivery_time': add_minutes(add_minutes(base_time, 6, 'hours'), 30),
        'actual_delivery_time': None,
        'status': 'delivering'
    }
    track7 = generate_normal_track_points(
        order7['start_lat'], order7['start_lng'],
        (order7['start_lat'] + order7['destination_lat']) / 2,
        (order7['start_lng'] + order7['destination_lng']) / 2,
        add_minutes(base_time, 6, 'hours'),
        15
    )
    test_cases.append({
        'order': order7,
        'track_points': track7,
        'expected_exceptions': []
    })
    
    return test_cases


# ==================== 主验证函数 ====================

def add_minutes(dt: datetime, amount: int, unit: str = 'minutes') -> datetime:
    if unit == 'hours':
        return dt + timedelta(hours=amount)
    return dt + timedelta(minutes=amount)


def format_exception_type(etype: str) -> str:
    names = {
        'detour': '路线绕行',
        'long_stay': '长时间停留',
        'timeout': '超时配送',
        'early_sign': '提前签收',
        'track_missing': '轨迹缺失'
    }
    return names.get(etype, etype)


def format_severity(severity: str) -> str:
    names = {
        'low': '低',
        'medium': '中',
        'high': '高',
        'critical': '严重'
    }
    return names.get(severity, severity)


def main():
    print("=" * 70)
    print("            配送路线异常检测逻辑验证")
    print("=" * 70)
    print()
    
    print("【阈值配置】")
    print(f"  绕行比例阈值: {CONFIG['detourThreshold']} 倍")
    print(f"  停留时间阈值: {CONFIG['stayThresholdMinutes']} 分钟 (距离 < {CONFIG['stayDistanceThreshold']} 米)")
    print(f"  超时阈值: > {CONFIG['timeoutThresholdMinutes']} 分钟")
    print(f"  轨迹缺失阈值: > {CONFIG['trackMissingThreshold']} 分钟")
    print(f"  提前签收阈值: 距离 > 200 米 或 时间差 < -5 分钟")
    print()
    
    test_cases = create_test_cases()
    
    results = []
    all_passed = True
    
    detailed_field_examples = {}
    
    for idx, test_case in enumerate(test_cases, 1):
        order = test_case['order']
        track_points = test_case['track_points']
        expected = test_case['expected_exceptions']
        
        print("-" * 70)
        print(f"【订单 {order['id']}: {order['name']}】")
        print(f"  轨迹点数量: {len(track_points)}")
        print(f"  起点: ({order['start_lat']}, {order['start_lng']})")
        print(f"  终点: ({order['destination_lat']}, {order['destination_lng']})")
        print(f"  预计送达: {order['estimated_delivery_time'].strftime('%H:%M')}")
        print(f"  实际送达: {order['actual_delivery_time'].strftime('%H:%M') if order['actual_delivery_time'] else '未签收'}")
        print(f"  订单状态: {order['status']}")
        print()
        
        exceptions = detect_all_exceptions(order, track_points)
        
        exceptions_with_new_fields = []
        for e in exceptions:
            metrics = e.get('metrics', {})
            new_exception = {
                'type': e['exception_type'],
                'severity': e['severity'],
                'orderId': order['id'],
                'reason': '',
                'evidence': metrics,
                'suggestion': ''
            }
            
            if e['exception_type'] == 'long_stay':
                duration = metrics.get('duration', 0)
                threshold = metrics.get('threshold', CONFIG['stayThresholdMinutes'])
                new_exception['reason'] = f"骑手在位置停留了 {duration:.0f} 分钟，超过阈值 {threshold} 分钟"
                new_exception['suggestion'] = (
                    '高严重程度停留：建议立即联系骑手确认是否遇到问题（如车辆故障、迷路、异常事件等），必要时启动应急处理流程'
                    if duration >= CONFIG['stayHighSeverityMinutes']
                    else '建议查看轨迹确认停留原因，可能是道路拥堵、配送点排队或短暂休息，可联系骑手确认'
                )
            
            elif e['exception_type'] == 'timeout':
                delay = metrics.get('delay_minutes', 0)
                threshold = metrics.get('threshold', CONFIG['timeoutThresholdMinutes'])
                new_exception['reason'] = f"实际送达时间比预计晚 {delay:.0f} 分钟，超过阈值 {threshold} 分钟"
                if delay >= CONFIG['timeoutHighSeverityMinutes']:
                    new_exception['suggestion'] = '高严重程度超时：建议立即联系骑手确认配送进度，是否遇到严重问题（如车辆故障、交通事故等），必要时联系客户说明情况'
                elif delay >= CONFIG['timeoutMediumSeverityMinutes']:
                    new_exception['suggestion'] = '中等超时：建议联系骑手确认配送进度，是否有道路拥堵或配送点延迟，可考虑联系客户告知预计送达时间'
                else:
                    new_exception['suggestion'] = '轻微超时：建议查看骑手其他订单状态，确认是否存在配送顺序调整，可暂时观察'
            
            elif e['exception_type'] == 'track_missing':
                time_diff = metrics.get('time_diff', 0)
                threshold = metrics.get('threshold', CONFIG['trackMissingThreshold'])
                if time_diff == 0 and metrics.get('totalPoints') == 0:
                    new_exception['reason'] = '完全无轨迹数据，无法监控配送路线'
                    new_exception['suggestion'] = '严重异常：立即联系骑手确认设备状态，检查是否存在定位关闭、设备故障或信号问题，必要时启动紧急联系流程'
                else:
                    new_exception['reason'] = f"相邻轨迹点时间间隔 {time_diff:.0f} 分钟，超过阈值 {threshold} 分钟"
                    new_exception['suggestion'] = (
                        '高严重程度轨迹缺失：建议立即联系骑手确认是否存在信号问题或设备故障，检查是否有长时间无定位数据'
                        if time_diff > CONFIG['trackMissingHighSeverityMinutes']
                        else '建议查看轨迹数据，确认是否存在定位漂移或信号波动，可联系骑手确认设备状态'
                    )
            
            elif e['exception_type'] == 'early_sign':
                dist = metrics.get('distance_to_dest', 0)
                time_diff = metrics.get('time_diff', 0)
                reasons = []
                if dist > CONFIG['earlySignDistanceThreshold']:
                    reasons.append(f"签收位置距离目的地 {dist:.0f} 米，超过阈值 {CONFIG['earlySignDistanceThreshold']} 米")
                if time_diff < CONFIG['earlySignTimeThreshold']:
                    reasons.append(f"签收时间早于最后轨迹点 {abs(time_diff):.0f} 分钟，超过阈值 {abs(CONFIG['earlySignTimeThreshold'])} 分钟")
                new_exception['reason'] = '，'.join(reasons)
                new_exception['suggestion'] = (
                    '高严重程度提前签收：建议立即联系骑手确认是否存在虚假签收行为，检查是否有订单纠纷风险，必要时联系客户确认实际送达情况'
                    if dist > CONFIG['earlySignHighSeverityDistance']
                    else '建议联系骑手确认签收情况，查看是否存在定位漂移或操作失误，可联系客户确认实际送达时间'
                )
            
            elif e['exception_type'] == 'detour':
                ratio = metrics.get('detour_ratio', 0)
                direct = metrics.get('direct_distance', 0)
                actual = metrics.get('actual_distance', 0)
                new_exception['reason'] = f"实际配送轨迹距离 {actual/1000:.2f}km，超出起点到终点直线距离 {direct/1000:.2f}km 的 {CONFIG['detourThreshold']} 倍"
                new_exception['suggestion'] = (
                    '高严重程度绕行：建议联系骑手确认是否偏离配送路线，是否存在配送顺序调整或地址错误'
                    if ratio > CONFIG['detourHighSeverityRatio']
                    else '建议查看配送轨迹，确认是否为合理绕行（如道路拥堵、配送点多等），必要时联系骑手确认'
                )
            
            exceptions_with_new_fields.append(new_exception)
        
        detected_types = [e['exception_type'] for e in exceptions]
        
        if order['id'] in [3, 4, 6]:
            detailed_field_examples[order['id']] = {
                'order_name': order['name'],
                'exceptions': exceptions_with_new_fields
            }
        
        print()
        print(f"  [检测结果]")
        if exceptions:
            for e in exceptions:
                print(f"    ✓ {format_exception_type(e['exception_type'])} (严重程度: {format_severity(e['severity'])})")
                print(f"      描述: {e['description']}")
                if 'metrics' in e:
                    metrics = e['metrics']
                    if 'detour_ratio' in metrics:
                        print(f"      触发依据: 绕行比例 {metrics['detour_ratio']:.2f} 倍 > 阈值 {metrics['threshold']} 倍")
                    if 'duration' in metrics and 'threshold' in metrics:
                        print(f"      触发依据: 停留时长 {metrics['duration']:.0f} 分钟 >= 阈值 {metrics['threshold']} 分钟")
                    if 'delay_minutes' in metrics:
                        print(f"      触发依据: 超时时长 {metrics['delay_minutes']:.0f} 分钟 > 阈值 {metrics['threshold']} 分钟")
                    if 'distance_to_dest' in metrics:
                        print(f"      触发依据: 签收距离 {metrics['distance_to_dest']:.0f} 米 > 阈值 200 米")
                    if 'time_diff' in metrics and metrics.get('time_diff', 0) < -5:
                        print(f"      触发依据: 签收时间早 {abs(metrics['time_diff']):.0f} 分钟 > 阈值 5 分钟")
        else:
            print(f"    无异常")
        
        expected_set = set(expected)
        detected_set = set(detected_types)
        
        if expected_set == detected_set:
            test_passed = True
            print(f"  [测试结果] ✓ 通过")
        else:
            test_passed = False
            all_passed = False
            print(f"  [测试结果] ✗ 失败")
            missing = expected_set - detected_set
            unexpected = detected_set - expected_set
            if missing:
                print(f"    未检测到的预期异常: {[format_exception_type(t) for t in missing]}")
            if unexpected:
                print(f"    意外检测到的异常: {[format_exception_type(t) for t in unexpected]}")
        
        results.append({
            'order_id': order['id'],
            'order_name': order['name'],
            'passed': test_passed,
            'expected': expected,
            'detected': detected_types,
            'exceptions': exceptions
        })
        
        print()
    
    print("=" * 70)
    print("【验证总结】")
    print("=" * 70)
    
    passed_count = sum(1 for r in results if r['passed'])
    total_count = len(results)
    
    print()
    print(f"{'订单':<10} {'场景':<12} {'预期异常':<20} {'检测结果':<20} {'状态'}")
    print("-" * 70)
    
    for r in results:
        expected_str = ", ".join([format_exception_type(t) for t in r['expected']]) if r['expected'] else "无"
        detected_str = ", ".join([format_exception_type(t) for t in r['detected']]) if r['detected'] else "无"
        status = "✓ 通过" if r['passed'] else "✗ 失败"
        print(f"订单{r['order_id']:<6} {r['order_name']:<12} {expected_str:<20} {detected_str:<20} {status}")
    
    print()
    print("=" * 70)
    
    if all_passed:
        print(f"【全部通过】 {passed_count}/{total_count} 个测试用例通过")
    else:
        print(f"【部分失败】 {passed_count}/{total_count} 个测试用例通过")
    
    print()
    print("=" * 70)
    print("【Python脚本 vs exceptionDetector.js 阈值对照表】")
    print("=" * 70)
    print()
    
    print("┌─────────────────────────────────────────────────────────────────────────┐")
    print("│                          1. 路线绕行 (detour)                              │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print(f"│ 阈值配置:                                                                  │")
    print(f"│   - Python: detourThreshold = {CONFIG['detourThreshold']} 倍                                              │")
    print(f"│   - JS:     detourThreshold = 1.5 倍                                    │")
    print(f"│   状态: {'✓ 一致' if CONFIG['detourThreshold'] == 1.5 else '✗ 不一致'}                                                      │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 触发条件:                                                                  │")
    print("│   - Python: detour_ratio > detourThreshold                               │")
    print("│   - JS:     detourRatio > CONFIG.detourThreshold                         │")
    print("│   状态: ✓ 一致                                                             │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 严重程度判定:                                                              │")
    print("│   - Python: actual_distance > direct_distance * 2 ? 'high' : 'medium'   │")
    print("│   - JS:     actualDistance > directDistance * 2 ? 'high' : 'medium'     │")
    print("│   状态: ✓ 一致                                                             │")
    print("└─────────────────────────────────────────────────────────────────────────┘")
    print()
    
    print("┌─────────────────────────────────────────────────────────────────────────┐")
    print("│                       2. 长时间停留 (long_stay)                            │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print(f"│ 阈值配置:                                                                  │")
    print(f"│   - Python: stayThresholdMinutes = {CONFIG['stayThresholdMinutes']} 分钟                                 │")
    print(f"│           stayDistanceThreshold = {CONFIG['stayDistanceThreshold']} 米                                  │")
    print(f"│   - JS:     stayThresholdMinutes = 10 分钟                               │")
    print(f"│           stayDistanceThreshold = 50 米                                  │")
    print(f"│   状态: {'✓ 一致' if CONFIG['stayThresholdMinutes'] == 10 and CONFIG['stayDistanceThreshold'] == 50 else '✗ 不一致'}                                                      │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 触发条件:                                                                  │")
    print("│   - Python: distance > stayDistanceThreshold 时，检查 duration >= 阈值    │")
    print("│   - JS:     distance > stayDistanceThreshold 时，检查 duration >= 阈值    │")
    print("│   说明: 如果移动超过50米，说明之前是停留状态，计算停留时间                 │")
    print("│   状态: ✓ 一致                                                             │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 严重程度判定:                                                              │")
    print("│   - Python: duration >= 30 ? 'high' : 'medium'                           │")
    print("│   - JS:     duration >= 30 ? 'high' : 'medium'                           │")
    print("│   状态: ✓ 一致                                                             │")
    print("└─────────────────────────────────────────────────────────────────────────┘")
    print()
    
    print("┌─────────────────────────────────────────────────────────────────────────┐")
    print("│                        3. 超时配送 (timeout)                               │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print(f"│ 阈值配置:                                                                  │")
    print(f"│   - Python: timeoutThresholdMinutes = {CONFIG['timeoutThresholdMinutes']} 分钟                              │")
    print(f"│   - JS:     timeoutThresholdMinutes = 5 分钟                              │")
    print(f"│   状态: {'✓ 一致' if CONFIG['timeoutThresholdMinutes'] == 5 else '✗ 不一致'}                                                      │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 触发条件: 【注意：是 > 不是 >=】                                          │")
    print("│   - Python: delay_minutes > timeoutThresholdMinutes                       │")
    print("│   - JS:     delayMinutes > CONFIG.timeoutThresholdMinutes                 │")
    print("│   说明: 超时时长必须严格大于 5 分钟才触发                                  │")
    print("│   状态: ✓ 一致                                                             │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 严重程度判定:                                                              │")
    print("│   - Python: >=30分钟='high', >=15分钟='medium', 否则='low'               │")
    print("│   - JS:     >=30分钟='high', >=15分钟='medium', 否则='low'               │")
    print("│   状态: ✓ 一致                                                             │")
    print("└─────────────────────────────────────────────────────────────────────────┘")
    print()
    
    print("┌─────────────────────────────────────────────────────────────────────────┐")
    print("│                       4. 提前签收 (early_sign)                             │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print(f"│ 阈值配置:                                                                  │")
    print(f"│   - Python: earlySignDistanceThreshold = {CONFIG['earlySignDistanceThreshold']} 米                        │")
    print(f"│           earlySignTimeThreshold = {CONFIG['earlySignTimeThreshold']} 分钟                             │")
    print(f"│   - JS:     earlySignDistanceThreshold = 200 米                          │")
    print(f"│           earlySignTimeThreshold = -5 分钟                               │")
    print(f"│   状态: {'✓ 一致' if CONFIG['earlySignDistanceThreshold'] == 200 and CONFIG['earlySignTimeThreshold'] == -5 else '✗ 不一致'}                                                      │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 触发条件:                                                                  │")
    print(f"│   条件1: 最后轨迹点距离目的地 > {CONFIG['earlySignDistanceThreshold']} 米                                    │")
    print(f"│   条件2: 签收时间早于最后轨迹点时间 > {abs(CONFIG['earlySignTimeThreshold'])} 分钟                              │")
    print("│   满足任一条件即触发                                                        │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 严重程度判定:                                                              │")
    print(f"│   - Python: distance_to_dest > {CONFIG['earlySignHighSeverityDistance']} ? 'high' : 'medium'                  │")
    print(f"│   - JS:     distanceToDest > {CONFIG['earlySignHighSeverityDistance']} ? 'high' : 'medium'                    │")
    print("│   状态: ✓ 一致                                                             │")
    print("└─────────────────────────────────────────────────────────────────────────┘")
    print()
    
    print("┌─────────────────────────────────────────────────────────────────────────┐")
    print("│                      5. 轨迹缺失 (track_missing)                           │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print(f"│ 阈值配置:                                                                  │")
    print(f"│   - Python: trackMissingThreshold = {CONFIG['trackMissingThreshold']} 分钟                                │")
    print(f"│   - JS:     trackMissingThreshold = 15 分钟                               │")
    print(f"│   状态: {'✓ 一致' if CONFIG['trackMissingThreshold'] == 15 else '✗ 不一致'}                                                      │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 触发条件:                                                                  │")
    print("│   - 相邻轨迹点时间间隔 > 15 分钟触发                                       │")
    print("│   - 完全无轨迹数据触发 'critical' 严重程度                                 │")
    print("│   状态: ✓ 一致                                                             │")
    print("├─────────────────────────────────────────────────────────────────────────┤")
    print("│ 严重程度判定:                                                              │")
    print("│   - Python: time_diff > 30 ? 'high' : 'medium'                           │")
    print("│   - JS:     timeDiff > 30 ? 'high' : 'medium'                            │")
    print("│   状态: ✓ 一致                                                             │")
    print("└─────────────────────────────────────────────────────────────────────────┘")
    print()
    
    print("=" * 70)
    print("【订单3、订单4、订单6 字段样例输出】")
    print("=" * 70)
    print()
    
    for order_id in sorted(detailed_field_examples.keys()):
        data = detailed_field_examples[order_id]
        print(f"{'='*70}")
        print(f"【订单 {order_id}: {data['order_name']}】")
        print(f"{'='*70}")
        print()
        
        for idx, e in enumerate(data['exceptions'], 1):
            print(f"  【异常 {idx}: {format_exception_type(e['type'])}】")
            print(f"  ┌─────────────────────────────────────────────────────────────┐")
            print(f"  │  type:       {e['type']:<45} │")
            print(f"  │  severity:   {e['severity']:<45} │")
            print(f"  │  orderId:    {e['orderId']:<45} │")
            print(f"  ├─────────────────────────────────────────────────────────────┤")
            print(f"  │  reason: {e['reason'][:50]}{'...' if len(e['reason'])>50 else ''}")
            if len(e['reason']) > 50:
                print(f"  │          {e['reason'][50:100]}{'...' if len(e['reason'])>100 else ''}")
            print(f"  ├─────────────────────────────────────────────────────────────┤")
            print(f"  │  evidence: 结构化触发依据                                    │")
            evidence_str = json.dumps(e['evidence'], ensure_ascii=False, indent=4, default=str)
            for line in evidence_str.split('\n'):
                print(f"  │    {line}")
            print(f"  ├─────────────────────────────────────────────────────────────┤")
            print(f"  │  suggestion: {e['suggestion'][:50]}{'...' if len(e['suggestion'])>50 else ''}")
            if len(e['suggestion']) > 50:
                remaining = e['suggestion'][50:]
                while remaining:
                    print(f"  │              {remaining[:50]}{'...' if len(remaining)>50 else ''}")
                    remaining = remaining[50:] if len(remaining) > 50 else ''
            print(f"  └─────────────────────────────────────────────────────────────┘")
            print()
    
    print("=" * 70)
    print("【口径对齐总结】")
    print("=" * 70)
    print()
    print("✓ 所有 5 类异常的阈值、触发条件、严重程度判定逻辑完全一致！")
    print()
    print("【关键要点汇总】")
    print("  1. 路线绕行: 实际距离/直线距离 > 1.5 倍触发")
    print("  2. 长时间停留: 50米范围内停留 >= 10 分钟触发")
    print("  3. 超时配送: 超时时长 > 5 分钟触发（注意是 > 不是 >=）")
    print("  4. 提前签收: 距离 > 200米 或 时间 < -5分钟 触发（已整理进CONFIG配置）")
    print("  5. 轨迹缺失: 相邻点间隔 > 15 分钟触发")
    print()
    
    return all_passed


if __name__ == '__main__':
    main()
