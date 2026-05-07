const API_BASE_URL = 'http://localhost:3000/api';

const api = {
  async health() {
    return await axios.get(`${API_BASE_URL}/health`);
  },
  
  async getRiders(params = {}) {
    return await axios.get(`${API_BASE_URL}/riders`, { params });
  },
  
  async getRiderDetail(id) {
    return await axios.get(`${API_BASE_URL}/riders/${id}`);
  },
  
  async getRiderOrders(id, params = {}) {
    return await axios.get(`${API_BASE_URL}/riders/${id}/orders`, { params });
  },
  
  async getOrders(params = {}) {
    return await axios.get(`${API_BASE_URL}/orders`, { params });
  },
  
  async getOrderDetail(id) {
    return await axios.get(`${API_BASE_URL}/orders/${id}`);
  },
  
  async getOrderTrack(id) {
    return await axios.get(`${API_BASE_URL}/orders/${id}/track`);
  },
  
  async detectExceptions(orderId) {
    return await axios.post(`${API_BASE_URL}/orders/${orderId}/detect-exceptions`);
  },
  
  async getOrderStatistics(params = {}) {
    return await axios.get(`${API_BASE_URL}/orders/statistics/summary`, { params });
  },
  
  async getExceptions(params = {}) {
    return await axios.get(`${API_BASE_URL}/exceptions`, { params });
  },
  
  async getExceptionDetail(id) {
    return await axios.get(`${API_BASE_URL}/exceptions/${id}`);
  },
  
  async updateExceptionStatus(id, status, handlerNote = null) {
    return await axios.put(`${API_BASE_URL}/exceptions/${id}/status`, {
      status,
      handlerNote
    });
  },
  
  async getExceptionStatistics(params = {}) {
    return await axios.get(`${API_BASE_URL}/exceptions/statistics/overview`, { params });
  }
};

window.api = api;
