const { createApp, ref, reactive, computed, onMounted, watch, nextTick } = Vue;
const { ElMessage, ElLoading } = ElementPlus;

createApp({
  setup() {
    const activeMenu = ref('dashboard');
    const mapInstance = ref(null);
    const trackPolyline = ref(null);
    const startMarker = ref(null);
    const endMarker = ref(null);
    const trackMarkers = ref([]);
    
    const pageTitle = computed(() => {
      const titles = {
        dashboard: '数据概览',
        riders: '骑手管理',
        orders: '订单管理',
        exceptions: '异常监控'
      };
      return titles[activeMenu.value] || '配送路线异常监控系统';
    });
    
    const loading = reactive({
      riders: false,
      orders: false,
      exceptions: false,
      dashboard: false
    });
    
    const dialogs = reactive({
      orderDetail: { visible: false, data: null },
      trackMap: { visible: false, data: null },
      exceptionDetail: { visible: false, data: null },
      riderDetail: { visible: false, data: null }
    });
    
    const dashboardStats = reactive({
      riderCount: 0,
      totalOrders: 0,
      exceptionCount: 0,
      pendingExceptions: 0
    });
    
    const exceptionTypeStats = ref([]);
    const recentExceptions = ref([]);
    
    const riders = ref([]);
    const riderFilter = reactive({
      status: null
    });
    const riderPagination = reactive({
      page: 1,
      pageSize: 10,
      total: 0
    });
    
    const orders = ref([]);
    const orderFilter = reactive({
      status: null,
      hasException: false
    });
    const orderPagination = reactive({
      page: 1,
      pageSize: 10,
      total: 0
    });
    
    const exceptions = ref([]);
    const exceptionFilter = reactive({
      exceptionType: null,
      severity: null,
      status: null
    });
    const exceptionPagination = reactive({
      page: 1,
      pageSize: 10,
      total: 0
    });
    
    const riderStatusMap = {
      active: { name: '活跃', color: 'success' },
      inactive: { name: '非活跃', color: 'info' },
      offline: { name: '离线', color: 'danger' }
    };
    
    const orderStatusMap = {
      pending: { name: '待配送', color: 'info' },
      delivering: { name: '配送中', color: 'primary' },
      delivered: { name: '已完成', color: 'success' },
      cancelled: { name: '已取消', color: 'danger' }
    };
    
    const exceptionTypeMap = {
      detour: { name: '路线绕行', color: 'warning' },
      long_stay: { name: '长时间停留', color: 'danger' },
      timeout: { name: '超时配送', color: 'danger' },
      early_sign: { name: '提前签收', color: 'warning' },
      track_missing: { name: '轨迹缺失', color: 'info' }
    };
    
    const severityMap = {
      low: { name: '低', color: 'info' },
      medium: { name: '中', color: 'warning' },
      high: { name: '高', color: 'danger' },
      critical: { name: '严重', color: 'danger' }
    };
    
    const exceptionStatusMap = {
      pending: { name: '待处理', color: 'warning' },
      processing: { name: '处理中', color: 'primary' },
      resolved: { name: '已解决', color: 'success' },
      dismissed: { name: '已忽略', color: 'info' }
    };
    
    function getRiderStatusName(status) {
      return riderStatusMap[status]?.name || status;
    }
    
    function getRiderStatusColor(status) {
      return riderStatusMap[status]?.color || 'info';
    }
    
    function getOrderStatusName(status) {
      return orderStatusMap[status]?.name || status;
    }
    
    function getOrderStatusColor(status) {
      return orderStatusMap[status]?.color || 'info';
    }
    
    function getExceptionTypeName(type) {
      return exceptionTypeMap[type]?.name || type;
    }
    
    function getExceptionTypeColor(type) {
      return exceptionTypeMap[type]?.color || 'info';
    }
    
    function getSeverityName(severity) {
      return severityMap[severity]?.name || severity;
    }
    
    function getSeverityColor(severity) {
      return severityMap[severity]?.color || 'info';
    }
    
    function getExceptionStatusName(status) {
      return exceptionStatusMap[status]?.name || status;
    }
    
    function getExceptionStatusColor(status) {
      return exceptionStatusMap[status]?.color || 'info';
    }
    
    function formatDateTime(date) {
      if (!date) return null;
      return dayjs(date).format('YYYY-MM-DD HH:mm');
    }
    
    function formatTime(date) {
      if (!date) return null;
      return dayjs(date).format('HH:mm');
    }
    
    async function loadDashboard() {
      loading.dashboard = true;
      try {
        const [ordersRes, exceptionsRes] = await Promise.all([
          api.getOrderStatistics(),
          api.getExceptionStatistics()
        ]);
        
        if (ordersRes.data.success) {
          const orderStats = ordersRes.data.data.orderStats;
          dashboardStats.totalOrders = orderStats.total_orders || 0;
        }
        
        if (exceptionsRes.data.success) {
          const data = exceptionsRes.data.data;
          dashboardStats.exceptionCount = data.totalCount || 0;
          exceptionTypeStats.value = data.typeStats || [];
          
          const pendingStatus = data.statusStats?.find(s => s.status === 'pending');
          const processingStatus = data.statusStats?.find(s => s.status === 'processing');
          dashboardStats.pendingExceptions = (pendingStatus?.count || 0) + (processingStatus?.count || 0);
        }
        
        const ridersRes = await api.getRiders({ page: 1, pageSize: 100, status: 'active' });
        if (ridersRes.data.success) {
          dashboardStats.riderCount = ridersRes.data.data.pagination.total || 0;
        }
        
        const recentRes = await api.getExceptions({ page: 1, pageSize: 5 });
        if (recentRes.data.success) {
          recentExceptions.value = recentRes.data.data.exceptions || [];
        }
      } catch (error) {
        console.error('加载概览数据失败:', error);
        ElMessage.error('加载概览数据失败');
      } finally {
        loading.dashboard = false;
      }
    }
    
    async function loadRiders() {
      loading.riders = true;
      try {
        const params = {
          page: riderPagination.page,
          pageSize: riderPagination.pageSize
        };
        if (riderFilter.status) {
          params.status = riderFilter.status;
        }
        
        const res = await api.getRiders(params);
        if (res.data.success) {
          riders.value = res.data.data.riders || [];
          riderPagination.total = res.data.data.pagination.total || 0;
        }
      } catch (error) {
        console.error('加载骑手列表失败:', error);
        ElMessage.error('加载骑手列表失败');
      } finally {
        loading.riders = false;
      }
    }
    
    async function loadOrders() {
      loading.orders = true;
      try {
        const params = {
          page: orderPagination.page,
          pageSize: orderPagination.pageSize
        };
        if (orderFilter.status) {
          params.status = orderFilter.status;
        }
        if (orderFilter.hasException) {
          params.hasException = 'true';
        }
        
        const res = await api.getOrders(params);
        if (res.data.success) {
          orders.value = res.data.data.orders || [];
          orderPagination.total = res.data.data.pagination.total || 0;
        }
      } catch (error) {
        console.error('加载订单列表失败:', error);
        ElMessage.error('加载订单列表失败');
      } finally {
        loading.orders = false;
      }
    }
    
    async function loadExceptions() {
      loading.exceptions = true;
      try {
        const params = {
          page: exceptionPagination.page,
          pageSize: exceptionPagination.pageSize
        };
        if (exceptionFilter.exceptionType) {
          params.exceptionType = exceptionFilter.exceptionType;
        }
        if (exceptionFilter.severity) {
          params.severity = exceptionFilter.severity;
        }
        if (exceptionFilter.status) {
          params.status = exceptionFilter.status;
        }
        
        const res = await api.getExceptions(params);
        if (res.data.success) {
          exceptions.value = res.data.data.exceptions || [];
          exceptionPagination.total = res.data.data.pagination.total || 0;
        }
      } catch (error) {
        console.error('加载异常列表失败:', error);
        ElMessage.error('加载异常列表失败');
      } finally {
        loading.exceptions = false;
      }
    }
    
    async function viewOrderDetail(order) {
      try {
        const res = await api.getOrderDetail(order.id);
        if (res.data.success) {
          dialogs.orderDetail.data = {
            ...res.data.data.order,
            statistics: res.data.data.statistics
          };
          dialogs.orderDetail.visible = true;
        }
      } catch (error) {
        console.error('获取订单详情失败:', error);
        ElMessage.error('获取订单详情失败');
      }
    }
    
    async function viewOrderTrack(order) {
      try {
        const res = await api.getOrderTrack(order.id);
        if (res.data.success) {
          dialogs.trackMap.data = res.data.data;
          dialogs.trackMap.visible = true;
          
          await nextTick();
          initMap();
        }
      } catch (error) {
        console.error('获取轨迹数据失败:', error);
        ElMessage.error('获取轨迹数据失败');
      }
    }
    
    function initMap() {
      const mapDiv = document.getElementById('track-map');
      if (!mapDiv) return;
      
      if (mapInstance.value) {
        mapInstance.value.remove();
      }
      
      const data = dialogs.trackMap.data;
      if (!data) return;
      
      const trackPoints = data.trackPoints || [];
      const orderData = data.order || {};
      
      if (trackPoints.length === 0) {
        ElMessage.warning('暂无轨迹数据');
        return;
      }
      
      const centerLat = orderData.destLat || trackPoints[0].lat;
      const centerLng = orderData.destLng || trackPoints[0].lng;
      
      mapInstance.value = L.map('track-map').setView([centerLat, centerLng], 13);
      
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(mapInstance.value);
      
      if (trackPoints.length > 0) {
        const latlngs = trackPoints.map(p => [parseFloat(p.lat), parseFloat(p.lng)]);
        trackPolyline.value = L.polyline(latlngs, { 
          color: '#409EFF', 
          weight: 4,
          opacity: 0.8
        }).addTo(mapInstance.value);
        
        trackMarkers.value.forEach(m => m.remove());
        trackMarkers.value = [];
        
        trackPoints.forEach((p, index) => {
          if (index % 5 === 0 || index === trackPoints.length - 1) {
            const marker = L.circleMarker([parseFloat(p.lat), parseFloat(p.lng)], {
              radius: 5,
              fillColor: '#409EFF',
              color: '#fff',
              weight: 2,
              fillOpacity: 0.8
            }).addTo(mapInstance.value);
            
            marker.bindPopup(`时间: ${formatDateTime(p.timestamp)}<br>速度: ${p.speed || '-'} km/h`);
            trackMarkers.value.push(marker);
          }
        });
        
        if (orderData.startLat && orderData.startLng) {
          startMarker.value = L.marker([orderData.startLat, orderData.startLng], {
            icon: L.divIcon({
              className: 'custom-marker start-marker',
              html: '<div class="marker-content">起</div>',
              iconSize: [30, 30]
            })
          }).addTo(mapInstance.value);
          startMarker.value.bindPopup('起点');
        }
        
        if (orderData.destLat && orderData.destLng) {
          endMarker.value = L.marker([orderData.destLat, orderData.destLng], {
            icon: L.divIcon({
              className: 'custom-marker end-marker',
              html: '<div class="marker-content">终</div>',
              iconSize: [30, 30]
            })
          }).addTo(mapInstance.value);
          endMarker.value.bindPopup('终点');
        }
        
        mapInstance.value.fitBounds(trackPolyline.value.getBounds(), {
          padding: [30, 30]
        });
      }
    }
    
    function closeTrackMap() {
      dialogs.trackMap.visible = false;
      if (mapInstance.value) {
        mapInstance.value.remove();
        mapInstance.value = null;
      }
    }
    
    async function runExceptionDetection(orderId) {
      try {
        const loading = ElLoading.service({
          lock: true,
          text: '正在检测异常...',
          background: 'rgba(0, 0, 0, 0.7)'
        });
        
        const res = await api.detectExceptions(orderId);
        loading.close();
        
        if (res.data.success) {
          ElMessage.success(res.data.message);
          
          if (dialogs.orderDetail.visible && dialogs.orderDetail.data?.id === orderId) {
            const detailRes = await api.getOrderDetail(orderId);
            if (detailRes.data.success) {
              dialogs.orderDetail.data = {
                ...detailRes.data.data.order,
                statistics: detailRes.data.data.statistics
              };
            }
          }
        }
      } catch (error) {
        console.error('异常检测失败:', error);
        ElMessage.error('异常检测失败');
      }
    }
    
    async function viewExceptionDetail(exception) {
      try {
        const res = await api.getExceptionDetail(exception.id);
        if (res.data.success) {
          dialogs.exceptionDetail.data = res.data.data.exception;
          dialogs.exceptionDetail.visible = true;
        }
      } catch (error) {
        console.error('获取异常详情失败:', error);
        ElMessage.error('获取异常详情失败');
      }
    }
    
    async function updateExceptionStatus(exception, status) {
      try {
        const res = await api.updateExceptionStatus(exception.id, status);
        if (res.data.success) {
          ElMessage.success('状态更新成功');
          await loadExceptions();
        }
      } catch (error) {
        console.error('更新状态失败:', error);
        ElMessage.error('更新状态失败');
      }
    }
    
    async function viewRiderDetail(rider) {
      try {
        const res = await api.getRiderDetail(rider.id);
        if (res.data.success) {
          dialogs.riderDetail.data = res.data.data.rider;
          dialogs.riderDetail.orderStats = res.data.data.orderStats;
          dialogs.riderDetail.exceptionStats = res.data.data.exceptionStats;
          dialogs.riderDetail.visible = true;
        }
      } catch (error) {
        console.error('获取骑手详情失败:', error);
        ElMessage.error('获取骑手详情失败');
      }
    }
    
    async function viewRiderOrders(rider) {
      orderFilter.riderId = rider.id;
      activeMenu.value = 'orders';
      await loadOrders();
    }
    
    function handleMenuSelect(index) {
      activeMenu.value = index;
    }
    
    watch(activeMenu, (newVal) => {
      switch (newVal) {
        case 'dashboard':
          loadDashboard();
          break;
        case 'riders':
          loadRiders();
          break;
        case 'orders':
          loadOrders();
          break;
        case 'exceptions':
          loadExceptions();
          break;
      }
    });
    
    onMounted(() => {
      loadDashboard();
    });
    
    return {
      activeMenu,
      pageTitle,
      loading,
      dialogs,
      dashboardStats,
      exceptionTypeStats,
      recentExceptions,
      riders,
      riderFilter,
      riderPagination,
      orders,
      orderFilter,
      orderPagination,
      exceptions,
      exceptionFilter,
      exceptionPagination,
      
      getRiderStatusName,
      getRiderStatusColor,
      getOrderStatusName,
      getOrderStatusColor,
      getExceptionTypeName,
      getExceptionTypeColor,
      getSeverityName,
      getSeverityColor,
      getExceptionStatusName,
      getExceptionStatusColor,
      formatDateTime,
      formatTime,
      
      loadDashboard,
      loadRiders,
      loadOrders,
      loadExceptions,
      viewOrderDetail,
      viewOrderTrack,
      closeTrackMap,
      runExceptionDetection,
      viewExceptionDetail,
      updateExceptionStatus,
      viewRiderDetail,
      viewRiderOrders,
      handleMenuSelect
    };
  }
})
.use(ElementPlus)
.mount('#app');
