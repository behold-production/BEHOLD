import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Bell, CheckCheck, X, Calendar, Sparkles, ShieldCheck, CheckCircle2, BellRing
} from 'lucide-react';
import toast from 'react-hot-toast';
import ApiService from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useScrollLock } from '../../utils/scrollLock';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendLocalNotification,
  isNotificationUnread,
  markGlobalNotificationRead,
  markAllGlobalNotificationsRead,
  dispatchNotificationsUpdated,
} from '../../services/notificationHelper';

const formatTimeAgo = (iso) => {
  if (!iso) return 'Just now';
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return 'Recent';
  }
};

export default function NotificationCenterModal({ isOpen, onClose }) {
  const { user } = useAuth() || {};
  const navigate = useNavigate();
  useScrollLock(isOpen);

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [permission, setPermission] = useState(() => getNotificationPermission());
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unread'

  const userId = user?.id || user?._id;

  const loadNotifications = useCallback(async () => {
    if (!userId) {
      setNotifications([]);
      return;
    }
    setLoading(true);
    try {
      const res = await ApiService.getNotifications();
      if (res?.success && Array.isArray(res.data)) {
        setNotifications(res.data);
      }
    } catch {
      // Keep existing list on offline
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (isOpen) {
      setPermission(getNotificationPermission());
      loadNotifications();
    }
  }, [isOpen, loadNotifications]);

  useEffect(() => {
    const handleUpdated = (e) => {
      if (Array.isArray(e?.detail)) {
        setNotifications(e.detail);
      } else if (isOpen) {
        loadNotifications();
      }
    };
    window.addEventListener('behold_notifications_updated', handleUpdated);
    return () => window.removeEventListener('behold_notifications_updated', handleUpdated);
  }, [isOpen, loadNotifications]);

  if (!isOpen || typeof document === 'undefined') return null;

  const unreadCount = notifications.filter((n) => isNotificationUnread(n, userId)).length;

  const handleEnablePush = async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      toast.success('Browser & device alerts enabled!');
      sendLocalNotification('BEHOLD Alerts Active', 'You will receive reminders for your upcoming sessions.');
    } else if (result === 'denied') {
      toast.error('Notifications are blocked in your browser settings.');
    } else {
      toast('Browser notifications are not supported on this device.');
    }
  };

  const handleMarkOneRead = async (notif) => {
    const nid = notif.id || notif._id;
    const isGlobal = notif.recipientId === 'ALL' || notif.recipientId === 'all';

    if (isGlobal) {
      markGlobalNotificationRead(userId, nid);
    } else if (!notif.isRead) {
      ApiService.markNotificationRead(nid).catch(() => {});
    }

    const updated = notifications.map((item) =>
      (item.id || item._id) === nid ? { ...item, isRead: true } : item
    );
    setNotifications(updated);
    dispatchNotificationsUpdated(updated);

    // Navigate user to the relevant screen
    const roleUpper = (user?.role || 'USER').toUpperCase();
    onClose();
    if (roleUpper === 'ADMIN' || roleUpper === 'SUPER_ADMIN' || roleUpper === 'SUB_ADMIN') {
      navigate('/admin');
    } else if (roleUpper === 'PSYCHOLOGIST' || roleUpper === 'COUNSELLOR') {
      navigate('/counsellor');
    } else {
      navigate('/profile?tab=appointments');
    }
  };

  const handleMarkAllRead = async () => {
    if (!userId || notifications.length === 0) return;
    const globalIds = notifications
      .filter((n) => n.recipientId === 'ALL' || n.recipientId === 'all')
      .map((n) => n.id || n._id);
    markAllGlobalNotificationsRead(userId, globalIds);

    const updated = notifications.map((n) => ({ ...n, isRead: true }));
    setNotifications(updated);
    dispatchNotificationsUpdated(updated);

    try {
      await ApiService.markAllNotificationsRead();
      toast.success('All notifications marked as read');
    } catch {}
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/50 backdrop-blur-xs p-0 md:p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl md:rounded-3xl bg-white shadow-2xl border-t md:border border-slate-200 overflow-hidden flex flex-col max-h-[85vh] animate-slide-up"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-[#0E7490]">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#0E7490] px-2 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">Session reminders, updates &amp; alerts</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {userId && unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer border-none"
              >
                <CheckCheck className="h-3.5 w-3.5 text-[#0E7490]" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors cursor-pointer border-none"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Browser / Device Alert Status Bar + All/Unread Filter */}
        <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {permission === 'granted' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <BellRing className="h-4 w-4 text-[#0E7490] shrink-0" />
            )}
            <span className="text-xs font-medium text-slate-700 truncate">
              {permission === 'granted'
                ? 'Device push alerts active'
                : permission === 'denied'
                  ? 'Push blocked in browser settings'
                  : 'Enable push reminders'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {userId && (
              <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer border-none ${
                    filterMode === 'all'
                      ? 'bg-white text-[#0E7490] shadow-2xs'
                      : 'bg-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('unread')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer border-none ${
                    filterMode === 'unread'
                      ? 'bg-white text-[#0E7490] shadow-2xs'
                      : 'bg-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Unread ({unreadCount})
                </button>
              </div>
            )}
            {permission !== 'granted' && (
              <button
                type="button"
                onClick={handleEnablePush}
                className="shrink-0 rounded-xl bg-[#0E7490] hover:bg-[#0B5C73] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition-colors cursor-pointer border-none"
              >
                Enable
              </button>
            )}
          </div>
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {!userId ? (
            <div className="py-10 text-center px-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-50 text-[#0E7490] mb-3">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-900">Sign in to view your alerts</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                Receive live session confirmations, Google Meet links, and appointment reminders in one place.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent('behold:open_auth'));
                }}
                className="mt-4 rounded-xl bg-[#0E7490] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#0B5C73] transition-colors cursor-pointer border-none"
              >
                Sign In / Register
              </button>
            </div>
          ) : loading && notifications.length === 0 ? (
            <div className="space-y-2.5 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : (() => {
            const visibleNotifications = filterMode === 'unread'
              ? notifications.filter((n) => isNotificationUnread(n, userId))
              : notifications;
            if (visibleNotifications.length === 0) {
              return (
                <div className="py-10 text-center px-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
                    <Bell className="h-6 w-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {filterMode === 'unread' ? 'All caught up!' : 'No notifications yet'}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    {filterMode === 'unread'
                      ? 'You have no unread notifications right now.'
                      : 'Session updates and reminders will appear here.'}
                  </p>
                  {filterMode === 'unread' && notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterMode('all')}
                      className="mt-3 text-xs font-bold text-[#0E7490] hover:underline bg-transparent border-none cursor-pointer"
                    >
                      View all notifications
                    </button>
                  )}
                </div>
              );
            }
            return visibleNotifications.map((notif) => {
              const nid = notif.id || notif._id;
              const unread = isNotificationUnread(notif, userId);
              const isGlobal = notif.recipientId === 'ALL' || notif.recipientId === 'all';
              return (
                <button
                  key={nid}
                  type="button"
                  onClick={() => handleMarkOneRead(notif)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-all cursor-pointer flex items-start gap-3 ${
                    unread
                      ? 'bg-cyan-50/40 border-[#0E7490]/30 shadow-2xs'
                      : 'bg-white border-slate-200/80 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isGlobal ? 'bg-amber-50 text-amber-600' : 'bg-cyan-50 text-[#0E7490]'
                    }`}
                  >
                    {isGlobal ? <Sparkles className="h-4 w-4" /> : <Calendar className="h-4 w-4" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className={`text-xs ${unread ? 'font-extrabold text-slate-900' : 'font-bold text-slate-700'}`}>
                        {notif.title || 'BEHOLD Update'}
                      </h4>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-medium text-slate-400">
                          {formatTimeAgo(notif.createdAt)}
                        </span>
                        {unread && <span className="h-2 w-2 rounded-full bg-[#0E7490]" />}
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {notif.message}
                    </p>
                  </div>
                </button>
              );
            });
          })()}
        </div>
      </div>
    </div>,
    document.body
  );
}
