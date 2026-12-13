import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Phone, User, Mail, Loader2, RefreshCw, ArrowLeft, CheckCircle2, Lock, AlertCircle } from 'lucide-react';
import ApiService from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { validateIndianPhone, parseIndianPhone, validateEmail } from '../../utils/validation';
import OtpPinInput from '../../components/common/OtpPinInput';
import { useScrollLock } from '../../utils/scrollLock';
import { trackCompleteRegistration, setMetaUserData } from '../../utils/metaPixel';

const OTP_RESEND_SECONDS = 60;

export default function BookingAuthModal({ isOpen, onClose, onSuccess, bookingForm, setBookingForm }) {
  const { updateUser, login } = useAuth() || {};

  const [authMode, setAuthMode] = useState('whatsapp'); // 'whatsapp' | 'email'
  const [authStep, setAuthStep] = useState('phone'); // 'phone' | 'otp' | 'details'
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [emailLoginForm, setEmailLoginForm] = useState({ email: '', password: '' });

  // OTP State
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  // How long the current code stays valid — taken from the server response.
  const [otpExpirySeconds, setOtpExpirySeconds] = useState(300);

  // Details State
  const [detailsForm, setDetailsForm] = useState({ name: '', email: '' });
  const [authenticatedUser, setAuthenticatedUser] = useState(null);

  // Resend timer
  const [resendTimer, setResendTimer] = useState(0);
  const timerRef = useRef(null);

  const startResendTimer = useCallback(() => {
    setResendTimer(OTP_RESEND_SECONDS);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) { clearInterval(timerRef.current); return 0; }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const handleModalBack = useCallback(() => {
    if (authStep === 'details') {
      setAuthStep('otp');
      return;
    }
    if (authStep === 'otp') {
      setAuthStep('phone');
      setOtpCode('');
      clearInterval(timerRef.current);
      setResendTimer(0);
      return;
    }
    onClose();
  }, [authStep, onClose]);

  const handleModalBackRef = useRef(handleModalBack);
  useEffect(() => {
    handleModalBackRef.current = handleModalBack;
  }, [handleModalBack]);

  // Counted lock: closing this sheet must not unfreeze the page while the
  // booking wizard behind it is still open.
  useScrollLock(isOpen);
  useEffect(() => {
    if (isOpen) {
      setAuthStep('phone');
      setFieldErrors({});

      const initialPhone = bookingForm?.phone ? parseIndianPhone(bookingForm.phone).phone10 : '';
      const initialName = (bookingForm?.name && bookingForm.name !== 'New User' && !bookingForm.name.includes('Behold User') && !bookingForm.name.toLowerCase().includes('test student')) ? bookingForm.name : '';
      const initialEmail = (bookingForm?.email && !bookingForm.email.includes('@temp.behold') && bookingForm.email.includes('@')) ? bookingForm.email : '';

      setOtpPhone(initialPhone);
      setOtpCode('');
      setDetailsForm({ name: initialName, email: initialEmail });
      setAuthenticatedUser(null);
      setResendTimer(0);
      clearInterval(timerRef.current);
    } else {
      clearInterval(timerRef.current);
    }
  }, [isOpen]);

  // Esc to close + popstate history back (stable: attaches once per modal open)
  useEffect(() => {
    if (!isOpen) return;

    const stateId = `booking_auth_modal_${Date.now()}`;
    window.history.pushState({ modalState: stateId }, '');

    const handleEsc = (e) => { if (e.key === 'Escape') handleModalBackRef.current?.(); };
    const handlePopState = () => { handleModalBackRef.current?.(); };

    document.addEventListener('keydown', handleEsc);
    window.addEventListener('popstate', handlePopState);

    return () => {
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const showToast = (msg, type = 'error') => {
    import('react-hot-toast').then(mod => {
      if (type === 'success') mod.toast.success(msg);
      else mod.toast.error(msg);
    });
  };

  const sendOtp = async (phone) => {
    const cleanPhone = parseIndianPhone(phone).phone10;
    const res = await ApiService.sendOtp(cleanPhone);
    if (res.success) return res;
    throw new Error(res.message || 'Failed to send OTP');
  };

  const handleEmailLoginSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    const cleanEmail = (emailLoginForm.email || '').trim().toLowerCase();
    const password = emailLoginForm.password || '';
    if (!cleanEmail || !validateEmail(cleanEmail)) {
      setFieldErrors({ emailLogin: 'Please enter a valid email address.' });
      return;
    }
    if (!password) {
      setFieldErrors({ emailLogin: 'Please enter your password.' });
      return;
    }

    setIsLoading(true);
    try {
      const res = typeof login === 'function'
        ? await login(cleanEmail, password, 'user')
        : await ApiService.login(cleanEmail, password, 'user');
      if (res?.success && res?.data?.user) {
        const loggedUser = res.data.user;
        if (setBookingForm) {
          setBookingForm((prev) => ({
            ...prev,
            name: loggedUser.name || prev.name,
            email: loggedUser.email || prev.email,
            phone: loggedUser.phone || prev.phone
          }));
        }
        showToast(`Welcome back, ${loggedUser.name || 'Friend'}!`, 'success');
        if (onSuccess) onSuccess(loggedUser);
        onClose();
      } else {
        throw new Error(res?.message || 'Invalid email or password.');
      }
    } catch (err) {
      const msg = err?.message || 'Unable to sign in with email right now.';
      setFieldErrors({ emailLogin: msg });
      showToast(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Step 1 (Phone) & Step 2 (OTP) Submit
  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setIsLoading(true);

    try {
      if (authStep === 'phone') {
        const cleanPhone = parseIndianPhone(otpPhone).phone10;
        if (!cleanPhone) throw new Error('Phone number is required');
        if (!validateIndianPhone(cleanPhone)) throw new Error('Please enter a valid phone number (include country code if outside India)');

        const sendRes = await sendOtp(cleanPhone);
        if (sendRes?.data?.expiresInSeconds) setOtpExpirySeconds(sendRes.data.expiresInSeconds);
        setOtpPhone(cleanPhone);
        setOtpCode('');
        setAuthStep('otp');
        startResendTimer();
        showToast('Verification code sent on WhatsApp!', 'success');
        setIsLoading(false);
        return;
      } else if (authStep === 'otp') {
        if (!otpCode.trim() || otpCode.length !== 6) throw new Error('Please enter the 6-digit code');
        const cleanPhone = parseIndianPhone(otpPhone).phone10;
        const res = await ApiService.verifyOtp(cleanPhone, otpCode, true, 'user');

        if (res.success && res.data && res.data.user) {
          const loggedUser = res.data.user;
          setAuthenticatedUser(loggedUser);

          // Update Auth context immediately so user session is valid
          if (updateUser) {
            updateUser(loggedUser);
          }

          setMetaUserData({
            ph: cleanPhone,
            id: loggedUser.id,
            fn: loggedUser.name
          });
          trackCompleteRegistration({
            method: 'whatsapp_otp',
            role: loggedUser.role || 'user'
          });

          let savedLocalUser = null;
          try {
            const raw = localStorage.getItem('behold_auth_user');
            if (raw) savedLocalUser = JSON.parse(raw);
          } catch (e) {}

          const isCleanName = (name) => {
            if (!name || typeof name !== 'string') return false;
            const trimmed = name.trim();
            const lower = trimmed.toLowerCase();
            if (trimmed.length < 2) return false;
            if (['new user', 'student', 'test student', 'user', 'patient', 'client', 'anonymous'].includes(lower)) return false;
            if (lower.startsWith('behold user') || lower.startsWith('test ') || lower.startsWith('user_')) return false;
            return true;
          };

          const isCleanEmail = (email) => {
            if (!email || typeof email !== 'string') return false;
            const trimmed = email.trim().toLowerCase();
            if (!trimmed.includes('@')) return false;
            if (trimmed.includes('@temp.behold') || trimmed.includes('temp.behold.co.in') || trimmed.includes('@example.com')) return false;
            return validateEmail(trimmed);
          };

          const resolvedName = [loggedUser?.name, savedLocalUser?.name, bookingForm?.name].find(isCleanName) || '';
          const resolvedEmail = [loggedUser?.email, savedLocalUser?.email, bookingForm?.email].find(isCleanEmail) || '';

          if (resolvedName && resolvedEmail) {
            const finalUser = {
              ...loggedUser,
              name: resolvedName,
              email: resolvedEmail,
              isProfileCompleted: true
            };
            if (loggedUser.name !== resolvedName || loggedUser.email !== resolvedEmail) {
              ApiService.updateProfile({ name: resolvedName, email: resolvedEmail, isProfileCompleted: true }).catch(() => {});
            }
            if (setBookingForm) {
              setBookingForm(prev => ({
                ...prev,
                name: resolvedName,
                email: resolvedEmail,
                phone: cleanPhone
              }));
            }
            showToast(`Welcome back, ${resolvedName}!`, 'success');
            setIsLoading(false);
            if (onSuccess) onSuccess(finalUser);
            onClose();
            return;
          }

          // Otherwise show details popup with missing info
          setDetailsForm({
            name: resolvedName || '',
            email: resolvedEmail || ''
          });
          setAuthStep('details');
          setIsLoading(false);
          return;
        } else {
          throw new Error(res.message || 'Invalid OTP');
        }
      }
    } catch (err) {
      const msg = err?.message || 'Authentication failed. Please check your phone number and try again.';
      showToast(msg);
      if (authStep === 'phone') {
        setFieldErrors(prev => ({ ...prev, otpPhone: msg }));
      } else if (authStep === 'otp') {
        setFieldErrors(prev => ({ ...prev, otpCode: msg }));
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3 (Details) Submit
  const handleDetailsSubmit = async (e) => {
    e.preventDefault();
    const errs = {};

    const cleanName = (detailsForm.name || '').trim();
    const cleanEmail = (detailsForm.email || '').trim().toLowerCase();
    const cleanPhone = parseIndianPhone(otpPhone).phone10;

    if (!cleanName) {
      errs.name = 'Full name is required for booking confirmation';
    } else if (cleanName.length < 2) {
      errs.name = 'Please enter a valid full name (at least 2 characters)';
    } else if (
      cleanName.toLowerCase() === 'new user' ||
      cleanName.toLowerCase() === 'test student' ||
      cleanName.toLowerCase() === 'student' ||
      cleanName.toLowerCase().startsWith('behold user')
    ) {
      errs.name = 'Please enter your actual real name';
    }

    if (!cleanEmail) {
      errs.email = 'Valid email is required for session confirmations & receipts';
    } else if (!validateEmail(cleanEmail) || cleanEmail.includes('@temp.behold') || cleanEmail.includes('temp.behold.co.in')) {
      errs.email = 'Please enter a valid, active email address';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      const firstErr = Object.values(errs)[0];
      showToast(firstErr);
      return;
    }

    setIsLoading(true);
    try {
      const updatePayload = {
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        isProfileCompleted: true
      };

      const res = await ApiService.updateProfile(updatePayload);
      const finalUser = {
        ...(authenticatedUser || {}),
        ...(res?.data || {}),
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        isProfileCompleted: true
      };

      if (updateUser) {
        updateUser(finalUser);
      }

      if (setBookingForm) {
        setBookingForm(prev => ({
          ...prev,
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone
        }));
      }

      setMetaUserData({
        em: cleanEmail,
        fn: cleanName,
        id: finalUser.id,
        ph: finalUser.phone
      });

      showToast(`Welcome, ${cleanName}! Details confirmed.`, 'success');
      if (onSuccess) onSuccess(finalUser);
      onClose();
    } catch (err) {
      showToast(err.message || 'Error saving booking details');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || isResending) return;
    setIsResending(true);
    try {
      const sendRes = await sendOtp(otpPhone);
      if (sendRes?.data?.expiresInSeconds) setOtpExpirySeconds(sendRes.data.expiresInSeconds);
      setOtpCode('');
      startResendTimer();
      showToast('New code sent on WhatsApp!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to resend OTP');
    } finally {
      setIsResending(false);
    }
  };

  const formatTimer = (s) => `0:${String(s).padStart(2, '0')}`;
  const canResend = resendTimer === 0 && !isResending;

  return createPortal(
    <>
      <div className="bh-booking-auth-backdrop fixed inset-0 z-[120] bg-black/40 backdrop-blur-sm animate-in fade-in duration-300" onClick={authStep === 'details' ? undefined : onClose} aria-hidden="true" />
      <div className="bh-booking-auth-overlay fixed inset-0 z-[125] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-labelledby="booking-auth-modal-title" onClick={authStep === 'details' ? undefined : onClose}>
        <div className="bh-booking-auth-dialog relative w-full max-w-full sm:max-w-md bg-[#fbf8f1] rounded-t-lg sm:rounded-md shadow-2xl overflow-y-auto animate-in fade-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-90 duration-500 ease-out-expo text-left border border-[#e6dfd0] flex flex-col max-h-full pb-[calc(1rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>

          {/* Mobile Bottom Sheet Pull Indicator */}
          <div className="w-12 h-1.5 bg-[#e6dfd0] rounded-full mx-auto mt-3 mb-0 sm:hidden shrink-0" />

          {/* Header */}
          <div className="flex justify-between items-start gap-4 p-6 sm:p-7 border-b border-[#e6dfd0]">
            <div className="flex items-center gap-3 min-w-0">
              {authStep === 'otp' && (
                <button
                  type="button"
                  onClick={handleModalBack}
                  className="w-9 h-9 shrink-0 bg-white hover:bg-[#e6dfd0] text-[#0e1111] rounded-md transition-colors cursor-pointer flex items-center justify-center border border-[#e6dfd0]"
                  aria-label="Back"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <h2 id="booking-auth-modal-title" className="font-serif-hero text-2xl sm:text-3xl font-bold tracking-tight text-[#0e1111]">
                  {authStep === 'details'
                    ? 'Enter Your Details'
                    : authStep === 'otp'
                    ? 'Verify OTP'
                    : 'Verify WhatsApp'}
                  <span className="text-[#0e7490]">.</span>
                </h2>
                <p className="text-xs text-[#55605f] font-normal mt-1 leading-relaxed">
                  {authStep === 'details'
                    ? 'Please enter your name and email to link and confirm your booking.'
                    : authStep === 'otp'
                    ? `Code sent to WhatsApp +91 ${parseIndianPhone(otpPhone).phone10 || otpPhone}`
                    : 'Verify your WhatsApp number to link this booking securely.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (authStep === 'details') {
                  ApiService.logout();
                  if (updateUser) updateUser(null);
                  try {
                    localStorage.removeItem('behold_auth_user');
                    localStorage.removeItem('behold_token');
                    localStorage.removeItem('behold_refresh_token');
                    window.dispatchEvent(new Event('storage'));
                  } catch {}
                  showToast('Booking cancelled. Please enter details to book.');
                }
                onClose();
              }}
              aria-label="Close dialog"
              className="w-9 h-9 shrink-0 bg-[#f1eadc] hover:bg-[#e6dfd0] rounded-md transition-colors cursor-pointer flex items-center justify-center border-none"
            >
              <X className="w-4 h-4 text-[#0e1111]" />
            </button>
          </div>

          {authStep === 'details' ? (
            /* Step 3: Mandatory Details Entry */
            <form onSubmit={handleDetailsSubmit} className="p-6 space-y-4">
              <div className="bg-[#efe8db] border border-[#e6dfd0] rounded-md p-3.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-sm bg-[#0e7490]/10 flex items-center justify-center text-[#0e7490] shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0e1111]">Phone Verified: +91 {parseIndianPhone(otpPhone).phone10 || otpPhone}</p>
                  <p className="text-[11px] text-[#55605f]">Only the details you enter will be saved for this booking.</p>
                </div>
              </div>

              {/* Full Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0e1111] block">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <User className="absolute left-4 w-4 h-4 text-[#55605f]" />
                  <input
                    type="text"
                    value={detailsForm.name}
                    onChange={(e) => {
                      setDetailsForm(prev => ({ ...prev, name: e.target.value }));
                      if (fieldErrors.name) setFieldErrors(prev => ({ ...prev, name: null }));
                    }}
                    placeholder="e.g. Rahul Sharma"
                    autoFocus
                    className={`w-full pl-11 pr-4 py-3 rounded-md text-sm font-medium text-[#0e1111] outline-none transition border ${
                      fieldErrors.name
                        ? 'bg-rose-50/40 border-rose-400'
                        : 'bg-white border-[#e6dfd0] focus:border-[#0e7490] focus:ring-4 focus:ring-[#0e7490]/10'
                    }`}
                  />
                </div>
                {fieldErrors.name && <p className="text-xs font-medium text-rose-500">{fieldErrors.name}</p>}
              </div>

              {/* Email Address */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0e1111] block">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <Mail className="absolute left-4 w-4 h-4 text-[#55605f]" />
                  <input
                    type="email"
                    value={detailsForm.email}
                    onChange={(e) => {
                      setDetailsForm(prev => ({ ...prev, email: e.target.value }));
                      if (fieldErrors.email) setFieldErrors(prev => ({ ...prev, email: null }));
                    }}
                    placeholder="you@example.com"
                    className={`w-full pl-11 pr-4 py-3 rounded-md text-sm font-medium text-[#0e1111] outline-none transition border ${
                      fieldErrors.email
                        ? 'bg-rose-50/40 border-rose-400'
                        : 'bg-white border-[#e6dfd0] focus:border-[#0e7490] focus:ring-4 focus:ring-[#0e7490]/10'
                    }`}
                  />
                </div>
                {fieldErrors.email && <p className="text-xs font-medium text-rose-500">{fieldErrors.email}</p>}
                <p className="text-[11px] text-[#55605f]">Used for session calendar invites & confirmation receipts.</p>
              </div>

              {/* Submit button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#0e1111] px-4 py-2.5 text-[13px] font-semibold text-white transition-all disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer border-none shadow-md hover:bg-[#0e7490]"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Save Details & Continue to Booking</span>}
                </button>
              </div>
            </form>
          ) : (
            /* Step 1 & 2: Phone Input & OTP Verification */
            <div className="p-6 space-y-4">
              {authStep === 'phone' && (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#f1ebdd] rounded-xl border border-[#e6dfd0]">
                  <button
                    type="button"
                    onClick={() => { setAuthMode('whatsapp'); setFieldErrors({}); }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer border-none ${
                      authMode === 'whatsapp'
                        ? 'bg-white text-[#0e7490] shadow-xs'
                        : 'bg-transparent text-[#55605f] hover:text-[#0e1111]'
                    }`}
                  >
                    WhatsApp OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('email'); setFieldErrors({}); }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer border-none ${
                      authMode === 'email'
                        ? 'bg-white text-[#0e7490] shadow-xs'
                        : 'bg-transparent text-[#55605f] hover:text-[#0e1111]'
                    }`}
                  >
                    Email &amp; Password
                  </button>
                </div>
              )}

              {authStep === 'phone' && authMode === 'email' ? (
                <form onSubmit={handleEmailLoginSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#0e1111] block">Email Address</label>
                    <div className="relative flex items-center">
                      <Mail className="absolute left-3.5 w-4 h-4 text-[#55605f]" />
                      <input
                        type="email"
                        value={emailLoginForm.email}
                        onChange={(e) => {
                          setEmailLoginForm((prev) => ({ ...prev, email: e.target.value }));
                          if (fieldErrors.emailLogin) setFieldErrors({});
                        }}
                        placeholder="you@example.com"
                        autoFocus
                        className="w-full pl-10 pr-4 py-3 bg-white border border-[#e6dfd0] rounded-xl text-sm text-[#0e1111] focus:border-[#0e7490] focus:ring-4 focus:ring-[#0e7490]/10 outline-none transition-all font-medium"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#0e1111] block">Password</label>
                    <div className="relative flex items-center">
                      <Lock className="absolute left-3.5 w-4 h-4 text-[#55605f]" />
                      <input
                        type="password"
                        value={emailLoginForm.password}
                        onChange={(e) => {
                          setEmailLoginForm((prev) => ({ ...prev, password: e.target.value }));
                          if (fieldErrors.emailLogin) setFieldErrors({});
                        }}
                        placeholder="Enter your password"
                        className="w-full pl-10 pr-4 py-3 bg-white border border-[#e6dfd0] rounded-xl text-sm text-[#0e1111] focus:border-[#0e7490] focus:ring-4 focus:ring-[#0e7490]/10 outline-none transition-all font-medium"
                      />
                    </div>
                  </div>
                  {fieldErrors.emailLogin && (
                    <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs text-rose-700 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{fieldErrors.emailLogin}</span>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0e7490] hover:bg-[#0b5c73] px-4 py-2.5 text-[13px] font-semibold text-white transition-all disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer border-none shadow-md"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Sign In &amp; Continue Booking</span>}
                  </button>
                </form>
              ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-4">

              {/* Phone input */}
              {authStep === 'phone' && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#0e1111] block">WhatsApp Phone Number</label>
                  <div className="relative flex items-center">
                    <Phone className="absolute left-4 w-4 h-4 text-[#55605f]" />
                    <span className="absolute left-10 text-sm font-semibold text-[#0e1111]">+91</span>
                    <input
                      type="tel"
                      value={otpPhone}
                      onChange={(e) => {
                        let val = e.target.value.replace(/\D/g, '');
                        if (val.length > 10 && (val.startsWith('91') || val.startsWith('0'))) {
                          val = val.startsWith('91') ? val.slice(2) : val.slice(1);
                        }
                        val = val.slice(0, 10);
                        setOtpPhone(val);
                        if (fieldErrors.otpPhone) setFieldErrors(prev => ({ ...prev, otpPhone: null }));
                      }}
                      maxLength={10}
                      placeholder="10-digit number"
                      autoFocus
                      className={`w-full pl-18 pr-4 py-3 rounded-xl text-sm text-[#0e1111] outline-none transition-all border ${fieldErrors.otpPhone ? 'bg-rose-50/40 border-rose-400' : 'bg-white border-[#e6dfd0] focus:border-[#0e7490] focus:ring-4 focus:ring-[#0e7490]/10'}`}
                    />
                  </div>
                  {fieldErrors.otpPhone && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 space-y-2">
                      <div className="flex items-start gap-2 text-xs text-amber-900 font-medium">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                        <span>{fieldErrors.otpPhone}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setAuthMode('email'); setFieldErrors({}); }}
                        className="text-xs font-bold text-[#0e7490] hover:underline bg-transparent border-none p-0 cursor-pointer"
                      >
                        Use Email &amp; Password instead →
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* OTP input + resend */}
              {authStep === 'otp' && (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 bg-[#f7f2e7] border border-[#e6dfd0] rounded-md px-3 py-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#0e7490] shrink-0 mt-0.5" />
                    <p className="text-[11px] leading-snug text-[#3c4747]">
                      Sent on WhatsApp to{' '}
                      <span className="font-semibold text-[#0e1111] tabular-nums">
                        +91 {parseIndianPhone(otpPhone).phone10 || otpPhone}
                      </span>
                      <span className="block text-[10px] text-[#55605f]">
                        Expires in {Math.max(1, Math.round(otpExpirySeconds / 60))} minutes · never share this code
                      </span>
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#0e1111] block">6-Digit Verification Code</label>
                    <OtpPinInput
                      value={otpCode}
                      onChange={(code) => {
                        setOtpCode(code);
                        if (fieldErrors.otpCode) setFieldErrors(prev => ({ ...prev, otpCode: null }));
                      }}
                      hasError={!!fieldErrors.otpCode}
                      disabled={isLoading}
                    />
                    {fieldErrors.otpCode && <p className="text-xs font-medium text-rose-500">{fieldErrors.otpCode}</p>}
                  </div>

                  {/* Resend row */}
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-xs text-[#55605f]">Didn't receive the code?</span>
                    {canResend ? (
                      <button
                        type="button"
                        onClick={handleResend}
                        disabled={isResending}
                        className="flex items-center gap-1.5 text-xs font-semibold text-[#0e7490] hover:text-[#0b5c73] transition-colors cursor-pointer border-none bg-transparent disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                        Resend OTP
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#55605f] tabular-nums">
                        Resend in{' '}
                        <span className="text-[#0e7490] font-semibold">{formatTimer(resendTimer)}</span>
                      </span>
                    )}
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1 bg-[#e6dfd0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0e7490] rounded-full transition-all duration-1000 ease-linear"
                      style={{ width: `${(resendTimer / OTP_RESEND_SECONDS) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Submit button */}
              <div className="pt-2">
                <button type="submit" disabled={isLoading} className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0e7490] px-4 py-2.5 text-[13px] font-semibold text-white transition-all disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer border-none shadow-md hover:bg-[#0b5c73]">
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{authStep === 'phone' ? 'Sending code on WhatsApp…' : 'Verifying…'}</span>
                    </>
                  ) : (
                    <span>{authStep === 'phone' ? 'Send OTP via WhatsApp' : 'Verify & Continue'}</span>
                  )}
                </button>
              </div>

              {/* Back link */}
              {authStep === 'otp' && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthStep('phone');
                      setOtpCode('');
                      clearInterval(timerRef.current);
                      setResendTimer(0);
                    }}
                    className="text-xs text-[#55605f] hover:text-[#0e1111] transition-colors cursor-pointer bg-transparent border-none"
                  >
                    ← Change phone number
                  </button>
                </div>
              )}
            </form>
              )}
            </div>
          )}

        </div>
      </div>
    </>,
    document.body
  );
}
