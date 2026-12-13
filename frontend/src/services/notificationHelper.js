import React from 'react';
import toast from 'react-hot-toast';
import ApiService from './api';

export const isNotificationSupported = () => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

export const getNotificationPermission = () => {
  if (!isNotificationSupported()) return 'denied';
  try {
    return Notification.permission;
  } catch (e) {
    return 'denied';
  }
};

export const requestNotificationPermission = async () => {
  if (!isNotificationSupported()) return 'denied';
  try {
    return await new Promise((resolve) => {
      try {
        const res = Notification.requestPermission((perm) => {
          resolve(perm);
        });
        if (res && typeof res.then === 'function') {
          res.then(resolve).catch(() => resolve('default'));
        }
      } catch (err) {
        resolve('default');
      }
    });
  } catch (e) {
    return 'default';
  }
};

export const sendLocalNotification = async (title, body, options = {}) => {
  const isSysSupported = isNotificationSupported();
  const perm = isSysSupported ? getNotificationPermission() : 'denied';

  // If native Notification is supported & granted, ONLY send OS/device system notification
  if (isSysSupported && perm === 'granted') {
    const notificationOptions = {
      body,
      tag: options.tag || 'behold-alert',
      renotify: options.renotify !== false,
      icon: options.icon || '/favicon.svg',
      badge: options.badge || '/favicon.svg',
      data: {
        onClickUrl: options.onClickUrl || '/'
      },
      ...options
    };

    // Try service worker first (mobile Android / PWA)
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.ready;
        if (registration && 'showNotification' in registration) {
          await registration.showNotification(title, notificationOptions);
          return true;
        }
      } catch (e) {
        console.warn('Service worker notification failed, falling back to standard', e);
      }
    }

    // Standard Desktop Notification
    try {
      const notification = new Notification(title, notificationOptions);
      notification.onclick = () => {
        window.focus();
        if (options.onClickUrl && window.spaNavigate) {
          window.spaNavigate(options.onClickUrl);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        notification.close();
      };
      return notification;
    } catch (e) {
      console.warn('Desktop notification failed', e);
    }
  }

  // Fallback: Only trigger interactive in-app toast if system notifications are denied or unsupported
  try {
    toast(
      (t) => React.createElement(
        'div',
        {
          onClick: () => {
            toast.dismiss(t.id);
            if (options.onClickUrl && window.spaNavigate) {
              window.spaNavigate(options.onClickUrl);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          },
          className: 'cursor-pointer flex flex-col gap-1 pr-1 text-left'
        },
        React.createElement('span', { className: 'font-extrabold text-xs text-[#0f172a] font-sans uppercase tracking-wide block' }, title),
        React.createElement('span', { className: 'text-xs text-slate-600 font-medium leading-snug block' }, body)
      ),
      {
        icon: '🔔',
        duration: 6000,
        id: options.tag || undefined,
        style: {
          background: '#ffffff',
          color: '#0f172a',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '12px 16px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)'
        }
      }
    );
  } catch (e) {
    console.error('Error rendering toast notification', e);
  }

  return true;
};

export const getReadGlobalIds = (userId) => {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`behold_read_globals_${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const markGlobalNotificationRead = (userId, notifId) => {
  if (!userId || !notifId || typeof window === 'undefined') return;
  try {
    const current = getReadGlobalIds(userId);
    if (!current.includes(notifId)) {
      const next = [...current, notifId].slice(-200);
      localStorage.setItem(`behold_read_globals_${userId}`, JSON.stringify(next));
    }
  } catch {}
};

export const markAllGlobalNotificationsRead = (userId, notifIds = []) => {
  if (!userId || typeof window === 'undefined') return;
  try {
    const current = getReadGlobalIds(userId);
    const next = Array.from(new Set([...current, ...notifIds])).slice(-200);
    localStorage.setItem(`behold_read_globals_${userId}`, JSON.stringify(next));
  } catch {}
};

export const isNotificationUnread = (notification, userId) => {
  if (!notification) return false;
  const notifId = notification.id || notification._id;
  const isGlobal = notification.recipientId === 'ALL' || notification.recipientId === 'all';
  if (isGlobal) {
    return !getReadGlobalIds(userId).includes(notifId);
  }
  return !notification.isRead;
};

export const dispatchNotificationsUpdated = (notifications = null) => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('behold_notifications_updated', { detail: notifications }));
  } catch {}
};

// Tracks and fetches unread notifications from backend and fires local device & toast alerts
export const syncAndNotifyLocal = async (userId, userRole) => {
  if (!userId || !userRole) return;

  try {
    const res = await ApiService.getNotifications();
    if (res.success && Array.isArray(res.data)) {
      // Get list of already popped notification IDs from localStorage
      let notifiedList = [];
      try {
        const stored = localStorage.getItem(`behold_notified_${userId}`);
        if (stored) notifiedList = JSON.parse(stored);
      } catch (e) {}

      const allNotifications = res.data;
      const newNotifications = allNotifications.filter(n => {
        const notifId = n.id || n._id;
        if (notifiedList.includes(notifId)) return false;
        return isNotificationUnread(n, userId);
      });

      if (newNotifications.length > 0) {
        // Trigger a notification for each new alert without prematurely marking it read in the inbox
        newNotifications.forEach(n => {
          const notifId = n.id || n._id;
          const roleUpper = userRole.toUpperCase();
          sendLocalNotification(n.title, n.message, {
            tag: notifId,
            onClickUrl: roleUpper === 'ADMIN' || roleUpper === 'SUPER_ADMIN' || roleUpper === 'SUB_ADMIN'
              ? '/admin'
              : roleUpper === 'PSYCHOLOGIST' || roleUpper === 'COUNSELLOR'
                ? '/counsellor'
                : '/profile?tab=appointments'
          });
          notifiedList.push(notifId);
        });

        // Save back to localStorage (keep max 200 items to avoid swelling)
        if (notifiedList.length > 200) {
          notifiedList = notifiedList.slice(notifiedList.length - 200);
        }
        localStorage.setItem(`behold_notified_${userId}`, JSON.stringify(notifiedList));
      }

      dispatchNotificationsUpdated(allNotifications);
    }
  } catch (err) {
    console.error('Failed to sync local notifications:', err);
  }
};
