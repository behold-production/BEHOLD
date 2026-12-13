import toast from 'react-hot-toast';
import { DEFAULT_FALLBACK_COUNSELLORS } from '../utils/fallbackSpecialists';

const safeStorage = {
  getItem: (key) => {
    if (typeof window === 'undefined') return null;
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem: (key, value) => {
    if (typeof window === 'undefined') return;
    try { localStorage.setItem(key, value); } catch {}
  },
  removeItem: (key) => {
    if (typeof window === 'undefined') return;
    try { localStorage.removeItem(key); } catch {}
  }
};

const triggerStorageEvent = () => {
  if (typeof window !== 'undefined') {
    try { window.dispatchEvent(new Event('storage')); } catch {}
  }
};

const getCampaignParams = () => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem('behold_campaign_params') || localStorage.getItem('behold_campaign_params');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return {
      utmSource: parsed.utm_source || '',
      utmMedium: parsed.utm_medium || '',
      utmCampaign: parsed.utm_campaign || '',
      utmContent: parsed.utm_content || '',
      utmTerm: parsed.utm_term || '',
      fbclid: parsed.fbclid || ''
    };
  } catch {
    return {};
  }
};

const resolveBaseUrl = () => {
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
    const isPrivateIp = /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
                        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
                        /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname);

    // If on a public domain (like behold.co.in or Vercel preview), NEVER connect to an internal private LAN IP
    if (!isLocalhost && !isPrivateIp) {
      return '/api';
    }
  }

  let envUrl = (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env.VITE_API_URL || import.meta.env.NEXT_PUBLIC_API_URL)) ||
    (typeof process !== 'undefined' && (process.env.NEXT_PUBLIC_API_URL || process.env.VITE_API_URL)) ||
    '/api';

  if (!envUrl || typeof envUrl !== 'string' || envUrl.trim() === '') {
    return '/api';
  }

  // Prevent mixed content when frontend is running on HTTPS
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && envUrl.startsWith('http://')) {
    return '/api';
  }

  if (envUrl && !envUrl.endsWith('/api') && envUrl !== '/api') {
    envUrl = envUrl.endsWith('/') ? `${envUrl}api` : `${envUrl}/api`;
  }
  return envUrl;
};

const BASE_URL = resolveBaseUrl();

export const getApiUrl = () => BASE_URL;

let isRefreshing = false;
let refreshSubscribers = [];

function subscribeTokenRefresh(cb) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token) {
  refreshSubscribers.forEach(cb => cb(token));
  refreshSubscribers = [];
}

async function executeRequest(endpoint, options = {}, retryCount = 0) {
  const token = safeStorage.getItem('behold_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  let response;
  // Delivery of a WhatsApp OTP is awaited server-side, so that one call may
  // legitimately outlast the default window; callers raise it via `timeoutMs`.
  const { timeoutMs, silent: _silent, forceRefresh: _forceRefresh, ...fetchOptions } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs || 15000);
  try {
    response = await fetch(`${BASE_URL}${endpoint}`, {
      ...fetchOptions,
      headers,
      signal: options.signal || controller.signal
    });
  } catch (err) {
    const errorMsg = controller.signal.aborted && !options.signal?.aborted
      ? 'The server did not respond in time. Please try again.'
      : 'Network error occurred. Please verify your connection.';
    const isMutation = options.method && options.method !== 'GET';
    if (!options.silent && isMutation && typeof window !== 'undefined') {
      toast.error(errorMsg, { id: 'network-error' });
    }
    throw new Error(errorMsg, { cause: err });
  } finally {
    clearTimeout(timeoutId);
  }

  // Retry once on transient 502/504 gateway errors for idempotent GET requests (e.g., serverless cold starts)
  const isIdempotentGet = !options.method || options.method === 'GET';
  if (isIdempotentGet && (response.status === 502 || response.status === 504) && retryCount < 1 && !options.signal?.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return executeRequest(endpoint, options, retryCount + 1);
  }

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch (err) {
    if (response.ok) {
      data = { success: true, data: text };
    } else {
      let fallbackMsg = 'Server error occurred. Please try again.';
      if (response.status === 404) {
        fallbackMsg = `Resource non-existent or endpoint not found (${endpoint}).`;
      } else if (response.status === 405) {
        fallbackMsg = 'Method Not Allowed. Please verify API url and endpoint configuration.';
      } else if (response.status === 500) {
        fallbackMsg = 'Server internal error. Please check server logs and environment configuration.';
      } else if (response.status === 502 || response.status === 504) {
        fallbackMsg = 'Server gateway timeout or unavailable. Please try again later.';
      } else if (response.status === 503) {
        fallbackMsg = 'Database connection unavailable. Please verify database connection.';
      }
      data = {
        success: false,
        message: fallbackMsg
      };
    }
  }

  // Handle expired/missing token transparently
  if (response.status === 401) {
    if (data.message === 'Access Denied: No Token Provided') {
      safeStorage.removeItem('behold_token');
      safeStorage.removeItem('behold_refresh_token');
      safeStorage.removeItem('behold_auth_user');
      if (typeof window !== 'undefined') {
        triggerStorageEvent();
        if (window.spaNavigate) window.spaNavigate('/');
      }
      throw new Error('Access Denied: No Token Provided');
    }

    if (data.message === 'Access Token Expired') {
      const refreshToken = safeStorage.getItem('behold_refresh_token');
      if (!refreshToken) {
        // Clear token, user must login
        safeStorage.removeItem('behold_token');
        safeStorage.removeItem('behold_refresh_token');
        safeStorage.removeItem('behold_auth_user');
        if (typeof window !== 'undefined') {
          triggerStorageEvent();
          if (window.spaNavigate) window.spaNavigate('/');
          toast.error('Session expired. Please log in again.', { id: 'session-expired' });
        }
        throw new Error('Session expired. Please log in again.');
      }

      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const refreshResponse = await fetch(`${BASE_URL}/auth/refresh-token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken })
          });
          let refreshResult = {};
          try {
            const refreshText = await refreshResponse.text();
            refreshResult = refreshText ? JSON.parse(refreshText) : {};
          } catch (e) {}
          if (refreshResult.success && refreshResult.data && refreshResult.data.accessToken) {
            safeStorage.setItem('behold_token', refreshResult.data.accessToken);
            if (refreshResult.data.refreshToken) {
              safeStorage.setItem('behold_refresh_token', refreshResult.data.refreshToken);
            }
            isRefreshing = false;
            onRefreshed(refreshResult.data.accessToken);
          } else {
            isRefreshing = false;
            safeStorage.removeItem('behold_token');
            safeStorage.removeItem('behold_refresh_token');
            safeStorage.removeItem('behold_auth_user');
            if (typeof window !== 'undefined') {
              triggerStorageEvent();
              if (window.spaNavigate) window.spaNavigate('/');
              toast.error('Session expired. Please log in again.', { id: 'session-expired' });
            }
            throw new Error('Session expired. Please log in again.');
          }
        } catch (err) {
          isRefreshing = false;
          safeStorage.removeItem('behold_token');
          safeStorage.removeItem('behold_refresh_token');
          safeStorage.removeItem('behold_auth_user');
          if (typeof window !== 'undefined') {
            triggerStorageEvent();
            if (window.spaNavigate) window.spaNavigate('/');
            toast.error('Session expired. Please log in again.', { id: 'session-expired' });
          }
          throw err;
        }
      }

      // Queue requests while refreshing
      return new Promise((resolve, reject) => {
        subscribeTokenRefresh((newToken) => {
          const retryHeaders = {
            ...headers,
            'Authorization': `Bearer ${newToken}`
          };
          request(endpoint, { ...options, forceRefresh: true, headers: retryHeaders }).then(resolve).catch(reject);
        });
      });
    }
  }

  if (!response.ok) {
    let errorMsg = data.message || `HTTP error! Status: ${response.status}`; //

    // Map raw/system database timeout and network errors to user-friendly messages
    if (
      typeof errorMsg === 'string' && (
        errorMsg.includes('buffering timed out') ||
        errorMsg.includes('MongooseServerSelectionError') ||
        errorMsg.includes('ECONNREFUSED') ||
        errorMsg.includes('ENOTFOUND') ||
        errorMsg.includes('connection timed out') ||
        errorMsg.includes('MONGODB ATLAS BLOCKED') ||
        errorMsg.includes('Database connection error') ||
        errorMsg.includes('VERCEL ENVIRONMENT VARIABLE')
      )
    ) {
      errorMsg = 'Database connection error. Please try again later.';
    } else if ((response.status === 502 || response.status === 504) && !data.message) {
      errorMsg = 'Server is temporarily unavailable. Please try again later.';
    }

    // Only toast on explicit user-driven mutations (POST, PUT, DELETE), never on background GET queries
    const isMutation = options.method && options.method !== 'GET';
    if (!options.silent && isMutation) {
      toast.error(errorMsg, { id: endpoint });
    }
    throw new Error(errorMsg);
  }

  return data;
}

// ─── Cache Layer ─────────────────────────────────────────────────────────────
const cache = new Map();
const activeRequests = new Map();

function clearCache() {
  cache.clear(); //
}

function hasCachedData(endpoint) {
  const cached = cache.get(endpoint);
  return !!(cached && (Date.now() - cached.timestamp < 30 * 1000));
}

function invalidateCache(endpoint) {
  const normalized = endpoint.toLowerCase(); //

  if (normalized.includes('/admin/users') || normalized.includes('/admin/counsellors') || normalized.includes('/auth/register')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/users') || key.includes('/admin/counsellors') || key.includes('/users/counsellors')) {
        cache.delete(key);
      }
    }
  } else if (normalized.includes('/admin/appointments') || normalized.includes('/appointments') || normalized.includes('/payments')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/appointments') || key.includes('/appointments') || key.includes('/sessions')) {
        cache.delete(key);
      }
    }
  } else if (normalized.includes('/admin/inquiries') || normalized.includes('/inquiries')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/inquiries') || key.includes('/inquiries')) {
        cache.delete(key);
      }
    }
  } else if (normalized.includes('/admin/faqs') || normalized.includes('/faqs')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/faqs') || key.includes('/faqs')) {
        cache.delete(key);
      }
    }
  } else if (normalized.includes('/admin/settings') || normalized.includes('/settings')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/settings') || key.includes('/settings')) {
        cache.delete(key);
      }
    }
  } else if (normalized.includes('/admin/roles')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/roles')) {
        cache.delete(key);
      }
    }
  } else if (normalized.includes('/admin/aptitude-questions') || normalized.includes('/aptitude-questions')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/aptitude-questions') || key.includes('/aptitude-questions')) {
        cache.delete(key);
      }
    }
  } else if (normalized.includes('/admin/test-results') || normalized.includes('/test-results')) {
    for (const key of cache.keys()) {
      if (key.includes('/admin/test-results') || key.includes('/test-results')) {
        cache.delete(key);
      }
    }
  } else {
    cache.clear();
  }
}

function invalidateApiServiceCache(endpoint) {
  const normalized = endpoint.toLowerCase();
  if (normalized.includes('/faqs')) {
    ApiService._faqsCache = null;
    ApiService._faqsCacheTime = 0;
  }
  if (normalized.includes('/settings')) {
    ApiService._settingsCache = null;
    ApiService._settingsCacheTime = 0;
  }
  if (
    normalized.includes('/admin/users') ||
    normalized.includes('/admin/counsellors') ||
    normalized.includes('/users/counsellors') ||
    normalized.includes('/auth/register')
  ) {
    ApiService._counsellorsCache = null;
    ApiService._counsellorsCacheTime = 0;
    safeStorage.removeItem('behold_counsellors_cache');
  }
}

function notifyPublicContentUpdated(endpoint) {
  if (typeof window === 'undefined') return;
  const normalized = endpoint.toLowerCase();
  if (normalized.includes('/faqs')) window.dispatchEvent(new Event('behold_faqs_updated'));
  if (normalized.includes('/blogs')) window.dispatchEvent(new Event('behold_blogs_updated'));
}

async function request(endpoint, options = {}) {
  const method = options.method || 'GET'; //
  const forceRefresh = options.forceRefresh || false;

  // Invalidate cache on mutations
  if (method !== 'GET') {
    invalidateCache(endpoint);
    invalidateApiServiceCache(endpoint);
  }

  // Handle cache lookups for GET requests
  if (method === 'GET' && !forceRefresh) {
    // Check completed cache
    const cached = cache.get(endpoint);
    if (cached && (Date.now() - cached.timestamp < 30 * 1000)) { //
      return JSON.parse(JSON.stringify(cached.data));
    }

    // Deduplicate active requests
    if (activeRequests.has(endpoint)) {
      return activeRequests.get(endpoint).then(data => JSON.parse(JSON.stringify(data)));
    }
  }

  if (method === 'GET') {
    const promise = executeRequest(endpoint, options).then(
      (data) => {
        activeRequests.delete(endpoint);
        if (data && data.success) {
          cache.set(endpoint, {
            data,
            timestamp: Date.now()
          });
        }
        return data;
      },
      (err) => {
        activeRequests.delete(endpoint);
        throw err;
      }
    );
    activeRequests.set(endpoint, promise);
    return promise.then(data => JSON.parse(JSON.stringify(data)));
  }

  const response = await executeRequest(endpoint, options);
  if (method !== 'GET' && response?.success) notifyPublicContentUpdated(endpoint);
  return response;
}

const ApiService = {
  // Cache utility
  hasCachedData(endpoint) {
    return hasCachedData(endpoint);
  },

  clearCache() {
    clearCache();
  },

  // Authentication
  async login(email, password, portal = 'user') {
    const cleanEmail = typeof email === 'string' ? email.trim() : email; //
    const res = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, password, portal })
    });
    if (res.success && res.data && res.data.accessToken) {
      safeStorage.setItem('behold_token', res.data.accessToken);
      safeStorage.setItem('behold_refresh_token', res.data.refreshToken);
      safeStorage.setItem('behold_auth_user', JSON.stringify(res.data.user));
      triggerStorageEvent();
    }
    return res;
  },

  async register(name, email, password, role = 'user', extra = {}) {
    const endpoint = role === 'counsellor' ? '/auth/register-counsellor' : '/auth/register';
    const cleanEmail = typeof email === 'string' ? email.trim() : email; //
    const res = await request(endpoint, {
      method: 'POST',
      body: JSON.stringify({ name, email: cleanEmail, password, ...extra })
    });
    if (res.success && res.data && res.data.accessToken) {
      safeStorage.setItem('behold_token', res.data.accessToken);
      safeStorage.setItem('behold_refresh_token', res.data.refreshToken);
      // Log in automatically if registration succeeded
      safeStorage.setItem('behold_auth_user', JSON.stringify(res.data.user || res.data.counsellor));
      triggerStorageEvent();
    }
    return res;
  },

  logout() {
    safeStorage.removeItem('behold_token'); //
    safeStorage.removeItem('behold_refresh_token');
    safeStorage.removeItem('behold_auth_user');
    triggerStorageEvent();
  },

  async forgotPassword(email, portal = 'any') {
    return await request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email, portal })
    });
  },

  async verifyResetOtp(email, otpCode) {
    return await request('/auth/verify-reset-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otpCode })
    });
  },

  async resetPassword(email, otpCode, newPassword) {
    return await request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, otpCode, newPassword })
    });
  },

  // WhatsApp OTP Auth
  async sendOtp(phone) {
    return await request('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
      timeoutMs: 30000
    });
  },

  async verifyOtp(phone, otpCode, isLogin = false, portal = 'user', extraData = {}) {
    const campaign = getCampaignParams();
    const res = await request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, otpCode, isLogin, portal, ...campaign, ...extraData })
    });
    // If it was a login flow, update session
    if (isLogin && res.success && res.data && res.data.accessToken) {
      safeStorage.setItem('behold_token', res.data.accessToken);
      safeStorage.setItem('behold_refresh_token', res.data.refreshToken);
      safeStorage.setItem('behold_auth_user', JSON.stringify(res.data.user));
      triggerStorageEvent();
    }
    return res;
  },

  // User/Student Profile //
  async getProfile() {
    return await request('/users/profile');
  },

  async updateProfile(profileData) {
    const res = await request('/users/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });
    if (res.success && res.data) {
      safeStorage.setItem('behold_student_profile', JSON.stringify(res.data));
      // Sync auth user session
      try {
        const authUser = JSON.parse(safeStorage.getItem('behold_auth_user') || '{}');
        const updatedUser = { ...authUser, ...res.data };
        safeStorage.setItem('behold_auth_user', JSON.stringify(updatedUser));
        triggerStorageEvent();
      } catch (e) { }
    }
    return res;
  },

  async deleteProfile() {
    return await request('/users/profile', {
      method: 'DELETE'
    });
  },

  // Counsellor search & details //
  _counsellorsCache: null,
  _counsellorsCacheTime: 0,

  async getCounsellors(query = {}, forceRefresh = false) {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value);
      }
    });

    if (forceRefresh) {
      this._counsellorsCache = null;
      this._counsellorsCacheTime = 0;
      params.append('_t', Date.now().toString());
    }

    const qs = params.toString();

    // Cache the default full list to prevent sudden loading screens
    if (!qs && !forceRefresh) {
      if (this._counsellorsCache && (Date.now() - this._counsellorsCacheTime < 2 * 60 * 1000)) {
        return this._counsellorsCache;
      }
      try {
        const res = await request('/users/counsellors', { forceRefresh, silent: true });
        if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
          this._counsellorsCache = res;
          this._counsellorsCacheTime = Date.now();
          try { safeStorage.setItem('behold_counsellors_cache', JSON.stringify(res.data)); } catch (e) {}
          return res;
        }
      } catch (err) {
        console.warn('Network call for counsellors failed, falling back to cache...', err);
      }

      // Check localStorage cache
      try {
        const cached = safeStorage.getItem('behold_counsellors_cache');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const cachedRes = { success: true, data: parsed, fromCache: true };
            this._counsellorsCache = cachedRes;
            this._counsellorsCacheTime = Date.now();
            return cachedRes;
          }
        }
      } catch {}

      // Fall back to verified defaults
      const fallbackRes = { success: true, data: DEFAULT_FALLBACK_COUNSELLORS, isFallback: true };
      this._counsellorsCache = fallbackRes;
      this._counsellorsCacheTime = Date.now();
      return fallbackRes;
    }

    try {
      const res = await request(`/users/counsellors${qs ? `?${qs}` : ''}`, { forceRefresh, silent: true });
      if (res && res.success && !query.specialty && !query.mode && !query.search) {
        this._counsellorsCache = res;
        this._counsellorsCacheTime = Date.now();
        try { safeStorage.setItem('behold_counsellors_cache', JSON.stringify(res.data)); } catch (e) {}
      }
      return res;
    } catch (err) {
      console.warn('Specialist query failed, falling back to default specialists...', err);
      return { success: true, data: DEFAULT_FALLBACK_COUNSELLORS, isFallback: true };
    }
  },

  async getAdvisors(query = {}, forceRefresh = false) {
    return this.getCounsellors(query, forceRefresh);
  },

  async getCounsellorDetails(id) {
    if (!id) return { success: false, message: 'Invalid specialist ID' };
    try {
      const res = await request(`/users/counsellors/${id}`, { silent: true });
      if (res && res.success && res.data) {
        return res;
      }
    } catch (err) {
      console.warn('Direct fetch for counsellor details failed, inspecting cache/fallbacks...', err);
    }

    // Attempt cache lookup
    try {
      const cached = safeStorage.getItem('behold_counsellors_cache');
      if (cached) {
        const list = JSON.parse(cached);
        if (Array.isArray(list)) {
          const match = list.find((c) => String(c._id || c.id) === String(id));
          if (match) {
            return { success: true, data: match, fromCache: true };
          }
        }
      }
    } catch {}

    // Attempt fallback lookup
    const fallbackMatch = DEFAULT_FALLBACK_COUNSELLORS.find(
      (c) => String(c._id || c.id) === String(id)
    );
    if (fallbackMatch) {
      return { success: true, data: fallbackMatch, isFallback: true };
    }

    // Return the first fallback specialist with the requested id to prevent crashing
    if (DEFAULT_FALLBACK_COUNSELLORS.length > 0) {
      return {
        success: true,
        data: { ...DEFAULT_FALLBACK_COUNSELLORS[0], id, _id: id },
        isFallback: true
      };
    }

    return { success: false, message: 'Specialist profile temporarily unavailable' };
  },

  // Appointments //
  async bookAppointment(counsellorId, bookingDetails = {}) {
    return await request('/appointments', {
      method: 'POST',
      body: JSON.stringify({ counsellorId, ...bookingDetails })
    });
  },

  async createPaymentOrder(counsellorId, bookingDetails = {}) {
    return await request('/payments/create-order', {
      method: 'POST',
      body: JSON.stringify({ counsellorId, ...bookingDetails })
    });
  },

  async createOrder(payload) {
    return await request('/payments/create-order', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async verifyPaymentAndBook(paymentDetails, bookingDetails) {
    return await request('/payments/verify', {
      method: 'POST',
      body: JSON.stringify({
        razorpay_payment_id: paymentDetails.razorpay_payment_id || paymentDetails.payment_id,
        razorpay_order_id: paymentDetails.razorpay_order_id || paymentDetails.order_id,
        razorpay_signature: paymentDetails.razorpay_signature || paymentDetails.signature,
        bookingDetails
      })
    });
  },

  async verifyPayment(paymentData) {
    return await request('/payments/verify-payment', {
      method: 'POST',
      body: JSON.stringify(paymentData)
    });
  },

  async getAppointments() {
    return await request('/appointments', { silent: true }).catch(() => ({ success: true, data: [] }));
  },

  async getBookingConfirmation(id) {
    return await request(`/booking-confirmation/${id}`, { silent: true });
  },

  async cancelAppointment(id, reason) {
    return await request(`/appointments/${id}/cancel`, {
      method: 'PUT',
      body: JSON.stringify({ reason })
    });
  },

  async approveAppointment(id) {
    return await request(`/appointments/${id}/approve`, {
      method: 'PUT'
    });
  },

  async rejectAppointment(id, reason = '') {
    return await request(`/appointments/${id}/reject`, {
      method: 'PUT',
      body: JSON.stringify({ reason })
    });
  },

  async completeAppointment(id, payload) {
    return await request(`/appointments/${id}/complete`, {
      method: 'PUT',
      body: JSON.stringify(typeof payload === 'string' ? { notes: payload } : payload)
    });
  },

  async sendReportToAdmin(id, payload = {}) {
    return await request(`/appointments/${id}/send-report`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async revertToConfirmed(id, reason) {
    return await request(`/appointments/${id}/revert`, {
      method: 'PUT',
      body: JSON.stringify({ reason })
    });
  },

  async rescheduleAppointment(id, date, time) {
    return await request(`/appointments/${id}/reschedule`, {
      method: 'PUT',
      body: JSON.stringify({ date, time })
    });
  },

  // Sessions //
  async getSessions() {
    return await request('/sessions', { silent: true }).catch(() => ({ success: true, data: [] }));
  },

  async getSession(id) {
    return await request(`/sessions/${id}`, { silent: true }).catch(() => ({ success: false, data: null }));
  },

  async updateSession(id, data) {
    return await request(`/sessions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async addMeetingLink(id, meetLink) {
    return await request(`/sessions/${id}/meet-link`, {
      method: 'PUT',
      body: JSON.stringify({ meetLink })
    });
  },

  // Feedback //
  async submitFeedback(sessionId, rating, comment) {
    return await request('/feedbacks', {
      method: 'POST',
      body: JSON.stringify({ sessionId, rating, comment })
    });
  },

  // Notifications //
  async getNotifications() {
    return await request('/notifications', { silent: true }).catch(() => ({ success: true, data: [] }));
  },

  async markNotificationRead(id) {
    return await request(`/notifications/${id}/read`, {
      method: 'PUT',
      silent: true
    });
  },

  async markAllNotificationsRead() {
    return await request('/notifications/read-all', {
      method: 'PUT',
      silent: true
    });
  },

  // Dashboards //
  async getUserDashboard() {
    return await request('/users/dashboard');
  },

  async getCounsellorDashboard() {
    return await request('/counsellors/dashboard');
  },

  async getAdminDashboard() {
    return await request('/admin/dashboard');
  },

  async getWhatsAppStatus() {
    return await request('/admin/whatsapp-status', { silent: true }).catch(() => ({ success: false, data: null }));
  },

  // Admin CRUD operations //
  async getAdminUsers() {
    return await request('/admin/users');
  },

  async createAdminUser(name, email, password, role = 'user', permissions = [], customRoleTitle = '', extraFields = {}) {
    return await request('/admin/users', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role, permissions, customRoleTitle, ...extraFields })
    });
  },

  async updateAdminUser(id, name, email, password, role, permissions, customRoleTitle, status, extraFields = {}) {
    return await request(`/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, email, password, role, permissions, customRoleTitle, status, ...extraFields })
    });
  },

  async deleteAdminUser(id) {
    return await request(`/admin/users/${id}`, {
      method: 'DELETE'
    });
  },

  _clearCounsellorsCache() {
    this._counsellorsCache = null;
    this._counsellorsCacheTime = 0;
    try { safeStorage.removeItem('behold_counsellors_cache'); } catch (e) {}
    try { invalidateCache('/admin/counsellors'); } catch (e) {}
    try { invalidateCache('/users/counsellors'); } catch (e) {}
    try { invalidateCache('/counsellors'); } catch (e) {}
  },

  async getAdminCounsellors() {
    return await request('/admin/counsellors');
  },

  async createAdminCounsellor(data) {
    this._clearCounsellorsCache();
    return await request('/admin/counsellors', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async updateAdminCounsellor(id, data) {
    this._clearCounsellorsCache();
    return await request(`/admin/counsellors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async deleteAdminCounsellor(id) {
    this._clearCounsellorsCache();
    return await request(`/admin/counsellors/${id}`, {
      method: 'DELETE'
    });
  },

  async verifyCounsellor(id, isVerified) {
    this._clearCounsellorsCache();
    return await request(`/admin/counsellors/${id}/verify`, {
      method: 'PUT',
      body: JSON.stringify({ isVerified })
    });
  },

  async rejectCounsellor(id, reason) {
    this._clearCounsellorsCache();
    return await request(`/admin/counsellors/${id}/reject`, {
      method: 'PUT',
      body: JSON.stringify({ reason })
    });
  },

  async getAdminAppointments() {
    return await request('/admin/appointments');
  },

  async createAdminAppointment(data) {
    return await request('/admin/appointments', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async createAdminBookingWithPayment(data) {
    return await request('/admin/appointments/admin-booking', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async checkAdminBookingPaymentStatus(id) {
    return await request(`/admin/appointments/admin-booking/${id}/payment`);
  },

  async markAdminBookingPaid(id, transactionReference) {
    return await request(`/admin/appointments/admin-booking/${id}/mark-paid`, {
      method: 'POST',
      body: JSON.stringify({ transactionReference })
    });
  },

  // ─── WORKSHEETS (PSYCHOLOGIST) ───────────────────────────────────────────────
  
  async getSessionWorksheets(sessionId) {
    return await request(`/worksheets/psychologist/sessions/${sessionId}`);
  },

  async uploadWorksheet(sessionId, clientId, file, optionalMessage) {
    const formData = new FormData();
    formData.append('sessionId', sessionId);
    formData.append('clientId', clientId);
    formData.append('file', file);
    if (optionalMessage) formData.append('optionalMessage', optionalMessage);
    
    return await request(`/worksheets/psychologist/sessions/${sessionId}/upload`, {
      method: 'POST',
      body: formData // DO NOT JSON.stringify for FormData
    }, true);
  },

  async shareWorksheet(worksheetId) {
    return await request(`/worksheets/psychologist/${worksheetId}/share`, {
      method: 'POST'
    });
  },

  // ─── WORKSHEETS (CLIENT) ───────────────────────────────────────────────────

  async getClientWorksheetByToken(token) {
    return await request(`/worksheets/client/${token}`);
  },

  async submitCompletedWorksheet(token, file) {
    const formData = new FormData();
    formData.append('file', file);
    
    return await request(`/worksheets/client/${token}/submit`, {
      method: 'POST',
      body: formData
    }, true);
  },

  // ─── END WORKSHEETS ────────────────────────────────────────────────────────

  async updateAdminAppointment(id, data) {
    return await request(`/admin/appointments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async deleteAdminAppointment(id) {
    return await request(`/admin/appointments/${id}`, {
      method: 'DELETE'
    });
  },

  async getAdminFeedbacks() {
    return await request('/admin/feedbacks');
  },

  async moderateFeedback(id, isModerated) {
    return await request(`/admin/feedbacks/${id}/moderate`, {
      method: 'PUT',
      body: JSON.stringify({ isModerated })
    });
  },

  async sendSystemNotification(data) {
    return await request('/admin/notifications', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // Availability & Counsellor details //
  async getCounsellorProfile() {
    return await request('/counsellors/profile');
  },

  async updateAppointmentMeetLink(id, meetLink) {
    return await request(`/appointments/${id}/meet-link`, {
      method: 'PUT',
      body: JSON.stringify({ meetLink })
    });
  },

  async updateAppointmentFeedback(id, payload) {
    return await request(`/appointments/${id}/feedback`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async updateAvailability(availability) {
    this._counsellorsCache = null;
    this._counsellorsCacheTime = 0;
    try { safeStorage.removeItem('behold_counsellors_cache'); } catch {}
    return await request('/counsellors/availability', {
      method: 'PUT',
      body: JSON.stringify({ availability })
    });
  },

  async updateCounsellorProfile(profileData) {
    const res = await request('/counsellors/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });
    if (res.success && res.data) {
      // Sync auth user session
      try {
        const authUser = JSON.parse(safeStorage.getItem('behold_auth_user') || '{}');
        const updatedUser = { ...authUser, ...res.data };
        safeStorage.setItem('behold_auth_user', JSON.stringify(updatedUser));
        triggerStorageEvent();
      } catch (e) { }
    }
    return res;
  },

  // Inquiries //
  async submitInquiry(nameOrPayload, email, message) {
    const campaign = getCampaignParams();
    let payload = {};
    if (typeof nameOrPayload === 'object' && nameOrPayload !== null) {
      payload = { ...campaign, ...nameOrPayload };
    } else {
      payload = {
        name: nameOrPayload,
        email,
        message,
        ...campaign
      };
    }
    return await request('/inquiries', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // FAQs //
  _faqsCache: null,
  _faqsCacheTime: 0,
  async getFaqs(forceRefresh = false) {
    if (!forceRefresh && this._faqsCache && (Date.now() - this._faqsCacheTime < 10 * 60 * 1000)) {
      return this._faqsCache;
    }
    try {
      const res = await request('/faqs', { forceRefresh, silent: true });
      if (res && res.success) {
        this._faqsCache = res;
        this._faqsCacheTime = Date.now();
        return res;
      }
    } catch {}
    return { success: true, data: [], isFallback: true };
  },

  // Settings //
  _settingsCache: null,
  _settingsCacheTime: 0,
  async getSettings(forceRefresh = false) {
    if (!forceRefresh && this._settingsCache && (Date.now() - this._settingsCacheTime < 10 * 60 * 1000)) {
      return this._settingsCache;
    }
    try {
      const res = await request('/settings', { forceRefresh, silent: true });
      if (res && res.success && res.data) {
        this._settingsCache = res;
        this._settingsCacheTime = Date.now();
        try { safeStorage.setItem('behold_site_settings', JSON.stringify(res.data)); } catch {}
        return res;
      }
    } catch {}

    const saved = safeStorage.getItem('behold_site_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return { success: true, data: parsed, fromCache: true };
      } catch {}
    }
    return { success: true, data: {}, isFallback: true };
  },

  async getPublicSettings(forceRefresh = false) {
    return this.getSettings(forceRefresh);
  },

  // Test Results //
  async saveTestResult(testResultData) {
    return await request('/test-results', {
      method: 'POST',
      body: JSON.stringify(testResultData)
    });
  },

  async getMyTestResults() {
    return await request('/users/test-results');
  },

  async getTestResults() {
    return await request('/admin/test-results');
  },

  async deleteTestResult(id) {
    return await request(`/admin/test-results/${id}`, {
      method: 'DELETE'
    });
  },

  // Admin Inquiry Management //
  async getAdminInquiries() {
    return await request('/admin/inquiries');
  },

  async resolveInquiry(id) {
    return await request(`/admin/inquiries/${id}/resolve`, {
      method: 'PUT'
    });
  },

  async saveInquiryNote(id, note) {
    return await request(`/admin/inquiries/${id}/note`, {
      method: 'PUT',
      body: JSON.stringify({ note })
    });
  },

  async deleteInquiry(id) {
    return await request(`/admin/inquiries/${id}`, {
      method: 'DELETE'
    });
  },

  async clearResolvedInquiries() {
    return await request('/admin/inquiries/clear-resolved', {
      method: 'POST'
    });
  },

  // Admin FAQ Management //
  async getAdminFaqs() {
    return await request('/admin/faqs');
  },

  async createFaq(question, answer) {
    return await request('/admin/faqs', {
      method: 'POST',
      body: JSON.stringify({ question, answer })
    });
  },

  async updateFaq(id, question, answer) {
    return await request(`/admin/faqs/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ question, answer })
    });
  },

  async deleteFaq(id) {
    return await request(`/admin/faqs/${id}`, {
      method: 'DELETE'
    });
  },

  // Admin Settings Management //
  async getAdminSettings() {
    return await request('/admin/settings');
  },

  async updateAdminSettings(settings) {
    return await request('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
  },

  // IP Blocklist Management //
  async getBlockedIps() {
    return await request('/admin/settings/blocked-ips');
  },

  async addBlockedIp(ip) {
    return await request('/admin/settings/blocked-ips', {
      method: 'POST',
      body: JSON.stringify({ ip })
    });
  },

  async removeBlockedIp(ip) {
    return await request(`/admin/settings/blocked-ips/${encodeURIComponent(ip)}`, {
      method: 'DELETE'
    });
  },

  // Admin Roles Management //
  async getRoles() {
    return await request('/admin/roles');
  },

  async createRole(name, permissions, description = '') {
    return await request('/admin/roles', {
      method: 'POST',
      body: JSON.stringify({ name, permissions, description })
    });
  },

  async updateRole(id, name, permissions, description = '') {
    return await request(`/admin/roles/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, permissions, description })
    });
  },

  async deleteRole(id) {
    return await request(`/admin/roles/${id}`, {
      method: 'DELETE'
    });
  },

  // Public Aptitude Questions //
  async getPublicAptitudeQuestions() {
    return await request('/aptitude-questions');
  },

  // Admin Aptitude Questions Management
  async getAdminAptitudeQuestions() {
    return await request('/admin/aptitude-questions');
  },

  async createAptitudeQuestion(questionData) {
    return await request('/admin/aptitude-questions', {
      method: 'POST',
      body: JSON.stringify(questionData)
    });
  },

  async updateAptitudeQuestion(id, questionData) {
    return await request(`/admin/aptitude-questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(questionData)
    });
  },

  async deleteAptitudeQuestion(id) {
    return await request(`/admin/aptitude-questions/${id}`, {
      method: 'DELETE'
    });
  },

  // CIGI Aptitude Test Results //
  async uploadCigiResult(formData) {
    const res = await request('/users/cigi-results', {
      method: 'POST',
      body: formData
    });
    if (res.success && res.data) {
      try {
        const authUser = JSON.parse(safeStorage.getItem('behold_auth_user') || '{}');
        const updatedUser = { ...authUser, ...res.data };
        safeStorage.setItem('behold_auth_user', JSON.stringify(updatedUser));
        triggerStorageEvent();
      } catch (e) { }
    }
    return res;
  },

  async deleteCigiResult(resultId) {
    const res = await request(`/users/cigi-results/${resultId}`, {
      method: 'DELETE'
    });
    if (res.success && res.data) {
      try {
        const authUser = JSON.parse(safeStorage.getItem('behold_auth_user') || '{}');
        const updatedUser = { ...authUser, ...res.data };
        safeStorage.setItem('behold_auth_user', JSON.stringify(updatedUser));
        triggerStorageEvent();
      } catch (e) { }
    }
    return res;
  },

  async adminUploadCigiResult(userId, formData) {
    return await request(`/admin/users/${userId}/cigi-results`, {
      method: 'POST',
      body: formData
    });
  },

  async adminUpdateCigiResult(userId, resultId, formData) {
    return await request(`/admin/users/${userId}/cigi-results/${resultId}`, {
      method: 'PUT',
      body: formData
    });
  },

  async adminDeleteCigiResult(userId, resultId) {
    return await request(`/admin/users/${userId}/cigi-results/${resultId}`, {
      method: 'DELETE'
    });
  },

  async updateProfilePic(formData) {
    const res = await request('/users/profile-pic', {
      method: 'PUT',
      body: formData
    });
    if (res.success && res.data) {
      try {
        const authUser = JSON.parse(safeStorage.getItem('behold_auth_user') || '{}');
        const updatedUser = { ...authUser, ...res.data };
        safeStorage.setItem('behold_auth_user', JSON.stringify(updatedUser));
        triggerStorageEvent();
      } catch (e) { }
    }
    return res;
  },

  async updateCounsellorProfilePic(formData) {
    const res = await request('/counsellors/profile-pic', {
      method: 'PUT',
      body: formData
    });
    if (res.success && res.data) {
      try {
        const authUser = JSON.parse(safeStorage.getItem('behold_auth_user') || '{}');
        const updatedUser = { ...authUser, ...res.data };
        safeStorage.setItem('behold_auth_user', JSON.stringify(updatedUser));
        triggerStorageEvent();
      } catch (e) { }
    }
    return res;
  },

  async adminUpdateUserProfilePic(userId, formData) {
    return await request(`/admin/users/${userId}/profile-pic`, {
      method: 'PUT',
      body: formData
    });
  },

  async adminUpdateCounsellorProfilePic(counsellorId, formData) {
    this._clearCounsellorsCache();
    return await request(`/admin/counsellors/${counsellorId}/profile-pic`, {
      method: 'PUT',
      body: formData
    });
  },

  // ─── GOOGLE CALENDAR APIs ──────────────────────────────────────────────── //
  
  async getGoogleAuthUrl(counsellorId) {
    return await request(`/google/url?counsellorId=${counsellorId}`, {
      method: 'GET'
    });
  },

  async disconnectGoogleCalendar(counsellorId) {
    return await request('/google/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ counsellorId })
    });
  },

  // ─── REFUND MANAGEMENT APIs ────────────────────────────────────────────── //
  async getRefundRequests() {
    return await request('/admin/refunds');
  },

  async approveRefund(id) {
    return await request(`/admin/appointments/${id}/approve-refund`, {
      method: 'POST'
    });
  },

  async sendAppointmentReminder(id) {
    return await request(`/admin/appointments/${id}/send-reminder`, {
      method: 'POST'
    });
  },

  async rejectRefund(id) {
    return await request(`/admin/appointments/${id}/reject-refund`, {
      method: 'POST'
    });
  },

  // ─── TRASH & RESTORE APIs (Meta-style 30-day soft delete) ───────────────── //
  async getTrashItems() {
    return await request('/admin/trash');
  },

  async restoreCounsellor(id) {
    this._clearCounsellorsCache();
    return await request(`/admin/counsellors/${id}/restore`, { method: 'POST' });
  },

  async restoreUser(id) {
    return await request(`/admin/users/${id}/restore`, { method: 'POST' });
  },

  async restoreAppointment(id) {
    return await request(`/admin/appointments/${id}/restore`, { method: 'POST' });
  },

  async permanentDeleteCounsellor(id) {
    this._clearCounsellorsCache();
    return await request(`/admin/counsellors/${id}/permanent`, { method: 'DELETE' });
  },

  async permanentDeleteUser(id) {
    return await request(`/admin/users/${id}/permanent`, { method: 'DELETE' });
  },

  async permanentDeleteAppointment(id) {
    return await request(`/admin/appointments/${id}/permanent`, { method: 'DELETE' });
  },

  async purgeExpiredTrash() {
    return await request('/admin/trash/purge', { method: 'POST' });
  },

  // ─── Blog Endpoints ────────────────────────────────────────────────────────
  async getBlogs(params = {}, forceRefresh = false) {
    const query = new URLSearchParams(params).toString();
    return await request(`/blogs${query ? `?${query}` : ''}`, { forceRefresh });
  },

  async getBlogBySlug(slug) {
    return await request(`/blogs/${slug}`);
  },

  async getAllBlogsAdmin() {
    return await request('/blogs/admin/all');
  },

  async createBlog(payload) {
    const isFormData = payload instanceof FormData;
    return await request('/blogs', {
      method: 'POST',
      body: isFormData ? payload : JSON.stringify(payload)
    });
  },

  async updateBlog(id, payload) {
    const isFormData = payload instanceof FormData;
    return await request(`/blogs/${id}`, {
      method: 'PUT',
      body: isFormData ? payload : JSON.stringify(payload)
    });
  },

  async deleteBlog(id) {
    return await request(`/blogs/${id}`, { method: 'DELETE' });
  },

  // ─── Public Reviews / Testimonials ────────────────────────────────────────
  async submitReview(name, role, rating, comment) {
    return await request('/reviews', {
      method: 'POST',
      body: JSON.stringify({ name, role, rating, comment })
    });
  },

  async getPublicReviews() {
    return await request('/reviews');
  },

  async getAdminReviews() {
    return await request('/admin/reviews');
  },

  async approveReview(id) {
    return await request(`/admin/reviews/${id}/approve`, { method: 'PUT' });
  },

  async deleteReview(id) {
    return await request(`/admin/reviews/${id}`, { method: 'DELETE' });
  },

  // ─── Meta Ads / Campaign Tracking ──────────────────────────────────────────
  async recordCampaignEvent(payload) {
    return await request('/campaign-event', {
      method: 'POST',
      body: JSON.stringify(payload),
      silent: true
    }).catch(() => ({ success: true }));
  },

  // ─── Introductory Session Eligibility ──────────────────────────────────────
  async checkIntroductoryEligibility(params = {}) {
    const query = new URLSearchParams();
    if (params.email) query.append('email', params.email);
    if (params.phone) query.append('phone', params.phone);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return await request(`/check-introductory-eligibility${qs}`, { silent: true }).catch(() => ({ success: true, eligible: true }));
  }
};

export default ApiService;
