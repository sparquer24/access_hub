import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, Clock, UserX, CheckCircle, XCircle, FileText, Check, RefreshCw, AlertTriangle, Video, VideoOff } from 'lucide-react';
import moment from 'moment';
import { notificationsService } from '../../services/notificationsService';
import socketService from '../../services/socketService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

const getNotificationIcon = (type, title = '') => {
  switch (type) {
    case 'unknown_visitor':
    case 'security_alert':
      return (
        <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
      );
    case 'camera_offline':
      return (
        <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
          <VideoOff className="w-4 h-4" />
        </div>
      );
    case 'camera_online':
      return (
        <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <Video className="w-4 h-4" />
        </div>
      );
    case 'late_arrival':
      return (
        <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4" />
        </div>
      );
    case 'absent':
      return (
        <div className="w-8 h-8 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
          <UserX className="w-4 h-4" />
        </div>
      );
    case 'leave_decision':
      return title.toLowerCase().includes('approved') ? (
        <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <CheckCircle className="w-4 h-4" />
        </div>
      ) : (
        <div className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
          <XCircle className="w-4 h-4" />
        </div>
      );
    case 'correction_decision':
      return (
        <div className="w-8 h-8 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4" />
        </div>
      );
    default:
      return (
        <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
      );
  }
};

const NotificationBell = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const dropdownRef = useRef(null);
  const { user } = useAuth();
  const { success, error: showError } = useToast();

  const userRole = (typeof user?.role === 'string' ? user?.role : user?.role?.name || '').toLowerCase();
  const isManagerOrAdmin = ['org_admin', 'super_admin', 'manager'].includes(userRole);

  const fetchUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const count = await notificationsService.getUnreadCount();
      setUnreadCount(count);
    } catch (err) {
      console.error('Failed to get unread count:', err);
    }
  }, [user]);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const params = { per_page: 30 };
      if (filter === 'unread') {
        params.is_read = false;
      }
      const resp = await notificationsService.list(params);
      const items = resp.data?.items || resp.data || [];
      setNotifications(items);
      if (resp.data?.unread_count !== undefined) {
        setUnreadCount(resp.data.unread_count);
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [user, filter]);

  // Initial fetch and polling every 30s
  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  // Realtime socket listener
  useEffect(() => {
    if (!user) return;

    const handleNewNotification = (notif) => {
      setUnreadCount((prev) => prev + 1);
      setNotifications((prev) => [notif, ...prev.slice(0, 29)]);
    };

    try {
      const socket = socketService.getSocket?.();
      if (socket) {
        socket.on('new_notification', handleNewNotification);
        return () => {
          socket.off('new_notification', handleNewNotification);
        };
      }
    } catch (err) {
      console.error('Failed to bind notification socket:', err);
    }
  }, [user]);

  // Load list when dropdown opens or filter changes
  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen, filter, fetchNotifications]);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (notif) => {
    if (notif.is_read) return;
    try {
      await notificationsService.markRead(notif.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      success('All notifications marked as read');
    } catch (err) {
      console.error('Failed to mark all read:', err);
      showError('Failed to mark all as read');
    }
  };

  const handleScanAbsences = async () => {
    try {
      setScanning(true);
      const resp = await notificationsService.scanAbsent();
      const count = resp.data?.absent_count || 0;
      success(`Absence scan completed: ${count} absent staff flagged`);
      fetchNotifications();
      fetchUnreadCount();
    } catch (err) {
      console.error('Absence scan failed:', err);
      showError('Failed to run absence scan');
    } finally {
      setScanning(false);
    }
  };

  if (!user) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
        aria-label="View notifications"
        aria-expanded={isOpen}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[1rem] px-1 items-center justify-center rounded-full bg-rose-600 text-[0.7143rem] font-bold text-white shadow-sm animate-pulse">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-sm sm:w-96 rounded-2xl border border-gray-200 bg-white shadow-2xl p-0 origin-top-right z-50 overflow-hidden animate-fadeIn">
          {/* Header */}
          <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-gray-900 text-sm">Notifications</h3>
              {unreadCount > 0 && (
                <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-semibold">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {isManagerOrAdmin && (
                <button
                  type="button"
                  onClick={handleScanAbsences}
                  disabled={scanning}
                  title="Scan for absent staff today"
                  className="text-xs font-medium text-gray-600 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-200/60 inline-flex items-center gap-1 transition"
                >
                  <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} />
                  Scan
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs font-medium text-brand-600 hover:text-brand-800 px-2 py-1 rounded hover:bg-brand-50 transition"
                >
                  Mark all read
                </button>
              )}
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex border-b border-gray-100 px-4 py-2 gap-2 bg-white text-xs">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-full font-medium transition ${
                filter === 'all'
                  ? 'bg-gray-900 text-white font-semibold'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`px-3 py-1 rounded-full font-medium transition ${
                filter === 'unread'
                  ? 'bg-gray-900 text-white font-semibold'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {/* Notifications List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-gray-100">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-400">Loading notifications...</div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-700">No notifications</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {filter === 'unread' ? "You're all caught up!" : 'System alerts and updates will show here.'}
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleMarkAsRead(n)}
                  className={`p-3.5 flex items-start gap-3 hover:bg-gray-50 transition cursor-pointer ${
                    !n.is_read ? 'bg-brand-50/20' : ''
                  }`}
                >
                  {getNotificationIcon(n.type, n.title)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <p className={`text-xs font-semibold truncate ${!n.is_read ? 'text-gray-900' : 'text-gray-700'}`}>
                        {n.title}
                      </p>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-brand-600 shrink-0"></span>
                      )}
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5 line-clamp-2 leading-relaxed">
                      {n.message}
                    </p>
                    <span className="text-[0.7143rem] text-gray-400 mt-1 block">
                      {moment(n.created_at).fromNow()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
