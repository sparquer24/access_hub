import api from './api';

export const notificationsService = {
  list: async (params = {}) => {
    try {
      const response = await api.get('/api/v2/notifications', { params });
      return response.data;
    } catch (error) {
      console.error('Error fetching notifications:', error);
      throw error;
    }
  },

  getUnreadCount: async () => {
    try {
      const response = await api.get('/api/v2/notifications/unread-count');
      return response.data?.data?.unread_count ?? 0;
    } catch (error) {
      console.error('Error fetching unread notification count:', error);
      return 0;
    }
  },

  markRead: async (notificationId) => {
    try {
      const response = await api.put(`/api/v2/notifications/${notificationId}/read`);
      return response.data;
    } catch (error) {
      console.error(`Error marking notification ${notificationId} as read:`, error);
      throw error;
    }
  },

  markAllRead: async () => {
    try {
      const response = await api.put('/api/v2/notifications/mark-all-read');
      return response.data;
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      throw error;
    }
  },

  scanAbsent: async (data = {}) => {
    try {
      const response = await api.post('/api/v2/notifications/scan-absent', data);
      return response.data;
    } catch (error) {
      console.error('Error scanning absent employees:', error);
      throw error;
    }
  },
};

export default notificationsService;
