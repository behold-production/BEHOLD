import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import NotificationCenterModal from '../NotificationCenterModal';
import ApiService from '../../../services/api';
import { isNotificationUnread, markGlobalNotificationRead } from '../../../services/notificationHelper';

const createMemoryStorage = () => {
  let store = {};
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; },
  };
};

if (typeof globalThis.localStorage?.clear !== 'function') {
  Object.defineProperty(globalThis, 'localStorage', { value: createMemoryStorage(), writable: true });
}
if (typeof globalThis.sessionStorage?.clear !== 'function') {
  Object.defineProperty(globalThis, 'sessionStorage', { value: createMemoryStorage(), writable: true });
}

const mockUser = { id: 'user_123', name: 'Asha', role: 'USER' };
let activeMockUser = mockUser;

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: activeMockUser }),
}));

describe('NotificationCenterModal & notificationHelper', () => {
  beforeEach(() => {
    activeMockUser = mockUser;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('tracks global notification unread state in localStorage independently of server isRead', () => {
    const globalNotif = { _id: 'g1', recipientId: 'ALL', isRead: false, title: 'Broadcast' };
    expect(isNotificationUnread(globalNotif, 'user_123')).toBe(true);
    markGlobalNotificationRead('user_123', 'g1');
    expect(isNotificationUnread(globalNotif, 'user_123')).toBe(false);
  });

  it('renders notifications, shows unread count, and marks all as read', async () => {
    vi.spyOn(ApiService, 'getNotifications').mockResolvedValue({
      success: true,
      data: [
        {
          _id: 'n1',
          recipientId: 'user_123',
          title: 'Session Confirmed',
          message: 'Your appointment with Dr. Amitha is confirmed.',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
    });
    const markAllSpy = vi.spyOn(ApiService, 'markAllNotificationsRead').mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <NotificationCenterModal isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Session Confirmed')).toBeInTheDocument();
      expect(screen.getByText('1 new')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Mark all read'));

    await waitFor(() => {
      expect(markAllSpy).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('1 new')).not.toBeInTheDocument();
    });
  });

  it('prompts guest users to sign in when opening notifications', () => {
    activeMockUser = null;
    render(
      <MemoryRouter>
        <NotificationCenterModal isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.getByText('Sign in to view your alerts')).toBeInTheDocument();
  });

  it('preserves backend 502 error message and suppresses toast on silent notification read', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 502,
      text: async () => JSON.stringify({ success: false, message: 'WhatsApp provider unavailable' }),
    });

    await expect(ApiService.sendOtp('9876543210')).rejects.toThrow('WhatsApp provider unavailable');
    expect(toastErrorSpy).toHaveBeenCalledWith('WhatsApp provider unavailable', { id: '/auth/send-otp' });

    toastErrorSpy.mockClear();
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 502,
      text: async () => '<html>502 Bad Gateway</html>',
    });

    await expect(ApiService.markNotificationRead('n1')).rejects.toThrow(
      'Server gateway timeout or unavailable. Please try again later.'
    );
    expect(toastErrorSpy).not.toHaveBeenCalled();
  });
});
