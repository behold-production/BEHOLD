const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const StorageService = require('../services/storageService');
const EmailService = require('../services/emailService');
const WhatsAppService = require('../services/whatsappService');
const { normalizePhoneWithCountryCode, cleanUserName } = require('../utils/phoneUtils');
const { updateActiveSessionCache, invalidateSessionCache } = require('../middleware/authMiddleware');
const PasswordResetOtp = require('../models/PasswordResetOtp');

const ACCESS_EXPIRY = '15m';
const REFRESH_EXPIRY = '7d';

// ── One-time code policy ───────────────────────────────────────────────────
const OTP_TTL_MS = 5 * 60 * 1000;          // login code validity
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;  // minimum gap between codes per number
const OTP_REQUEST_WINDOW_MS = 60 * 60 * 1000;
const OTP_REQUEST_LIMIT = 5;               // codes per number per hour
const OTP_MAX_ATTEMPTS = 5;                // wrong entries before a code burns

/**
 * Codes have historically been stored under whichever shape the user typed
 * ('919876543210', '+919876543210', or the bare 10 digits). Any lookup has to
 * cover all three or a resend and a verify can end up on different records.
 */
function phoneLookupVariants(normalizedPhone) {
  const last10 = String(normalizedPhone).slice(-10);
  return [String(normalizedPhone), `+${normalizedPhone}`, last10];
}

/** Cryptographically sound 6-digit code — Math.random is predictable. */
function generateOtpCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

function buildEmailQuery(email) {
  const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { email: { $regex: new RegExp(`^${escaped}$`, 'i') } };
}

const getTableForRole = (role) => {
  const r = (role || '').toLowerCase();
  if (r === 'admin' || r === 'super_admin' || r === 'sub_admin') return 'admins';
  if (r === 'counsellor' || r === 'psychologist') return 'counsellors';
  return 'users';
};

const generateTokens = (user, sessionToken = '') => {
  const sess = sessionToken || user.sessionToken || '';
  const payload = { id: user.id, email: user.email, role: user.role, sessionToken: sess };
  const accessToken = jwt.sign(payload, process.env.JWT_SECRET || 'behold_jwt_secret_key_2026_xyz', {
    expiresIn: ACCESS_EXPIRY
  });
  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET || 'behold_jwt_refresh_secret_key_2026_abc', {
    expiresIn: REFRESH_EXPIRY
  });
  return { accessToken, refreshToken };
};

// Issues a fresh session token, invalidating any previous active session/device
const issueNewSession = async (user, table) => {
  const sessionToken = 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 10);
  try {
    await StorageService.update(table, user.id || user._id, { sessionToken });
  } catch (err) {}
  user.sessionToken = sessionToken;
  updateActiveSessionCache(user.id, user.role, sessionToken);
  return sessionToken;
};

// Helper to find any user across all tables by email
async function findAnyUserByEmail(email, portal = 'any') {
  if (!email) return null;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : email;

  // Ensure default admin exists if DB is empty
  try {
    await StorageService.seedDefaultAdmin();
  } catch (e) {}

  const emailQuery = buildEmailQuery(normalizedEmail);
  const userQuery = { ...emailQuery, status: { $ne: 'DELETED' } };

  if (portal === 'user') {
    const student = await StorageService.findOne('users', userQuery);
    if (student) return { user: student, table: 'users' };

    const counsellor = await StorageService.findOne('counsellors', userQuery);
    if (counsellor) return { user: counsellor, table: 'counsellors' };

    const admin = await StorageService.findOne('admins', emailQuery);
    if (admin) return { user: admin, table: 'admins' };

    return null;
  }

  if (portal === 'counsellor') {
    const counsellor = await StorageService.findOne('counsellors', userQuery);
    if (counsellor) return { user: counsellor, table: 'counsellors' };

    const admin = await StorageService.findOne('admins', emailQuery);
    if (admin) return { user: admin, table: 'admins' };

    const student = await StorageService.findOne('users', userQuery);
    if (student) return { user: student, table: 'users' };

    return null;
  }

  if (portal === 'admin') {
    const admin = await StorageService.findOne('admins', emailQuery);
    if (admin) return { user: admin, table: 'admins' };

    const counsellor = await StorageService.findOne('counsellors', userQuery);
    if (counsellor) return { user: counsellor, table: 'counsellors' };

    const student = await StorageService.findOne('users', userQuery);
    if (student) return { user: student, table: 'users' };

    return null;
  }

  const admin = await StorageService.findOne('admins', emailQuery);
  if (admin) return { user: admin, table: 'admins' };

  const counsellor = await StorageService.findOne('counsellors', userQuery);
  if (counsellor) return { user: counsellor, table: 'counsellors' };

  const student = await StorageService.findOne('users', userQuery);
  if (student) return { user: student, table: 'users' };

  return null;
}

// Helper to find any user across all tables by phone
async function findAnyUserByPhone(phone, portal = 'any') {
  if (!phone) return null;
  const rawStr = String(phone).trim();
  const phoneClean = rawStr.replace(/\D/g, '');
  if (!phoneClean) return null;
  const last10 = phoneClean.length >= 10 ? phoneClean.slice(-10) : phoneClean;
  const normalizedWithCountry = normalizePhoneWithCountryCode(rawStr);
  const digitsOnly = normalizedWithCountry.replace(/\D/g, '');

  // Helper inner predicate to check an in-memory document
  const isMatch = (item) => {
    if (!item) return false;
    // 1. Match phone field
    if (item.phone) {
      const uPhone = String(item.phone).replace(/\D/g, '');
      if (last10.length >= 10 && uPhone.length >= 10 && uPhone.slice(-10) === last10) return true;
      if (uPhone && (uPhone === phoneClean || uPhone === digitsOnly)) return true;
    }
    // 2. Match guardian phone field
    if (item.guardianPhone) {
      const gPhone = String(item.guardianPhone).replace(/\D/g, '');
      if (last10.length >= 10 && gPhone.length >= 10 && gPhone.slice(-10) === last10) return true;
    }
    // 3. Match WhatsApp temp email (e.g. whatsapp_917034060882@temp.behold.co.in)
    if (item.email && typeof item.email === 'string') {
      const em = item.email.toLowerCase();
      if (em.includes('whatsapp_') && (em.includes(last10) || em.includes(phoneClean) || em.includes(digitsOnly))) {
        return true;
      }
    }
    return false;
  };

  const tryFind = async (table) => {
    const baseFilter = table === 'admins' ? {} : { status: { $ne: 'DELETED' } };
    const orClauses = [];

    if (last10 && last10.length >= 10) {
      orClauses.push({ phone: { $regex: last10 + '$' } });
      orClauses.push({ email: { $regex: last10, $options: 'i' } });
    }
    if (phoneClean) {
      orClauses.push({ phone: phoneClean });
      orClauses.push({ phone: `+${phoneClean}` });
      orClauses.push({ phone: digitsOnly });
      orClauses.push({ phone: normalizedWithCountry });
    }

    // Try direct indexed/regex query first
    if (orClauses.length > 0) {
      try {
        const found = await StorageService.findOne(table, { ...baseFilter, $or: orClauses });
        if (found && isMatch(found)) return found;
      } catch (err) {
        // Fallback to table scan if regex or complex filter fails
      }
    }

    // Fallback: in-memory scan
    try {
      const items = await StorageService.findAll(table, baseFilter);
      return items.find((item) => isMatch(item)) || null;
    } catch (err) {
      return null;
    }
  };

  if (portal === 'user') {
    const student = await tryFind('users');
    if (student) return { user: student, table: 'users' };

    const counsellor = await tryFind('counsellors');
    if (counsellor) return { user: counsellor, table: 'counsellors' };

    const admin = await tryFind('admins');
    if (admin) return { user: admin, table: 'admins' };

    return null;
  }

  if (portal === 'counsellor') {
    const counsellor = await tryFind('counsellors');
    if (counsellor) return { user: counsellor, table: 'counsellors' };

    const admin = await tryFind('admins');
    if (admin) return { user: admin, table: 'admins' };

    const student = await tryFind('users');
    if (student) return { user: student, table: 'users' };

    return null;
  }

  if (portal === 'admin') {
    const admin = await tryFind('admins');
    if (admin) return { user: admin, table: 'admins' };

    const counsellor = await tryFind('counsellors');
    if (counsellor) return { user: counsellor, table: 'counsellors' };

    const student = await tryFind('users');
    if (student) return { user: student, table: 'users' };

    return null;
  }

  const admin = await tryFind('admins');
  if (admin) return { user: admin, table: 'admins' };

  const counsellor = await tryFind('counsellors');
  if (counsellor) return { user: counsellor, table: 'counsellors' };

  const student = await tryFind('users');
  if (student) return { user: student, table: 'users' };

  return null;
}

function validateEmailSyntax(email) {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(clean)) return false;
  if (clean.includes('@temp.behold') || clean.includes('@localhost')) return false;
  return true;
}

const AuthController = {
  // Register Student/User
  async registerUser(req, res, next) {
    try {
      const { name, email, password, phone } = req.body;
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : email;

      if (!name || !normalizedEmail || !password) {
        return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
      }

      if (!validateEmailSyntax(normalizedEmail)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid, active email address.' });
      }

      // Check if email already exists
      const existing = await findAnyUserByEmail(normalizedEmail);
      if (existing) {
        const roleTitle = existing.table === 'counsellors' ? 'Psychologist/Counsellor' : (existing.table === 'admins' ? 'Admin' : 'Student/User');
        return res.status(400).json({
          success: false,
          message: `An account with this email address already exists as a ${roleTitle}. The same email address cannot be registered for multiple roles.`
        });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const formattedPhone = normalizePhoneWithCountryCode(phone);

      const newUser = await StorageService.create('users', {
        name,
        email: normalizedEmail,
        password: hashedPassword,
        phone: formattedPhone,
        role: 'user',
        schoolName: '',
        grade: '',
        guardianName: '',
        guardianPhone: '',
        groupCode: ''
      });

      const sessionToken = await issueNewSession(newUser, 'users');
      const { password: _, ...userData } = newUser;
      const tokens = generateTokens(newUser, sessionToken);

      if (newUser.phone) {
        const cleanName = cleanUserName(newUser.name);
        const welcomeText = cleanName
          ? `Welcome to BEHOLD., ${cleanName}! Your account has been created successfully.`
          : `Welcome to BEHOLD.! Your account has been created successfully.`;
        WhatsAppService.sendNotification(newUser.phone, welcomeText).catch(err => console.error(err));
      }
      // Send welcome email
      EmailService.sendWelcomeUser(newUser).catch(err => console.error('[Email Welcome Error]:', err));

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: { user: userData, ...tokens }
      });
    } catch (error) {
      next(error);
    }
  },

  // Register Counsellor
  async registerCounsellor(req, res, next) {
    try {
      const {
        name,
        email,
        password,
        phone,
        specialties,
        education,
        price,
        halfSessionPrice,
        lang,
        bio,
        defaultMeetLink,
        hours,
        modes,
        title,
        availability,
        locationName,
        latitude,
        longitude
      } = req.body;
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : email;

      if (!name || !normalizedEmail || !password) {
        return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
      }

      // Check if email already exists
      const existing = await findAnyUserByEmail(normalizedEmail);
      if (existing) {
        const roleTitle = existing.table === 'counsellors' ? 'Psychologist/Counsellor' : (existing.table === 'admins' ? 'Admin' : 'Student/User');
        return res.status(400).json({
          success: false,
          message: `An account with this email address already exists as a ${roleTitle}. The same email address cannot be registered for multiple roles.`
        });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const newCounsellor = await StorageService.create('counsellors', {
        name,
        email: normalizedEmail,
        password: hashedPassword,
        phone: phone || '',
        role: 'counsellor',
        education: education || '',
        specialties: Array.isArray(specialties)
          ? specialties
          : specialties && typeof specialties === 'string'
            ? specialties
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        qualifications: education ? [education] : [],
        experience: bio || '',
        bio: bio || '',
        availability: availability || {},
        isVerified: false,
        isActive: true,
        rating: 5.0,
        reviewCount: 0,
        price: Number(price) || 1200,
        halfSessionPrice: Number(halfSessionPrice) || 499,
        lang: lang || 'English, Malayalam',
        defaultMeetLink: defaultMeetLink || '',
        modePreference: 'BOTH',
        hours: Number(hours) || 0,
        modes: Array.isArray(modes)
          ? modes
          : modes && typeof modes === 'string'
            ? modes
                .split(',')
                .map((m) => m.trim().toUpperCase())
                .filter(Boolean)
            : ['ONLINE', 'OFFLINE', 'DOOR_STEP'],
        title: title || 'Consultant Psychologist',
        locationName: locationName || '',
        latitude: Number(latitude) || 0,
        longitude: Number(longitude) || 0
      });

      const sessionToken = await issueNewSession(newCounsellor, 'counsellors');
      const { password: _, ...counsellorData } = newCounsellor;
      const tokens = generateTokens(newCounsellor, sessionToken);

      // Send welcome email to counsellor (Email ONLY for counsellors)
      EmailService.sendWelcomeCounsellor(newCounsellor).catch(err => console.error('[Email Welcome Counsellor Error]:', err));

      res.status(201).json({
        success: true,
        message: 'Counsellor application submitted successfully. Pending verification.',
        data: { counsellor: counsellorData, ...tokens }
      });
    } catch (error) {
      next(error);
    }
  },

  // Universal Login (Admin, Counsellor, User)
  async login(req, res, next) {
    try {
      const { email, password, portal = 'user' } = req.body;
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : email;

      if (!normalizedEmail || !password) {
        return res.status(400).json({ success: false, message: 'Email and password are required' });
      }

      let match = await findAnyUserByEmail(normalizedEmail, portal);
      if (!match && (!normalizedEmail.includes('@') || /^\+?\d+$/.test(normalizedEmail.replace(/\s+/g, '')))) {
        match = await findAnyUserByPhone(normalizedEmail, portal);
      }
      if (!match) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      const { user, table } = match;
      const roleUpper = (user.role || '').toUpperCase();

      // Enforce strict portal & role separation
      if (portal === 'user') {
        if (table === 'counsellors' || roleUpper === 'PSYCHOLOGIST' || roleUpper === 'COUNSELLOR') {
          return res.status(403).json({
            success: false,
            message: 'This email belongs to a Psychologist account. Please sign in at behold.co.in/counsellor'
          });
        }
        if (table === 'admins' || roleUpper === 'ADMIN' || roleUpper === 'SUPER_ADMIN' || roleUpper === 'SUB_ADMIN') {
          return res.status(403).json({
            success: false,
            message: 'This email belongs to an Admin account. Please sign in at behold.co.in/admin'
          });
        }
      } else if (portal === 'counsellor') {
        if (table !== 'counsellors' && roleUpper !== 'PSYCHOLOGIST' && roleUpper !== 'COUNSELLOR') {
          return res.status(403).json({
            success: false,
            message: 'Access Denied: This portal is exclusively for Psychologists/Counsellors.'
          });
        }
      } else if (portal === 'admin') {
        if (table !== 'admins' && roleUpper !== 'ADMIN' && roleUpper !== 'SUPER_ADMIN' && roleUpper !== 'SUB_ADMIN') {
          return res.status(403).json({
            success: false,
            message: 'Access Denied: This portal is exclusively for System Administrators.'
          });
        }
      }

      const isPasswordMatch = await bcrypt.compare(password, user.password);
      if (!isPasswordMatch) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      const sessionToken = await issueNewSession(user, table);
      const { password: _, ...userData } = user;
      const tokens = generateTokens(user, sessionToken);

      res.status(200).json({
        success: true,
        message: 'Login successful',
        data: { user: userData, ...tokens }
      });
    } catch (error) {
      next(error);
    }
  },

  // Refresh Token
  async refreshToken(req, res, next) {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        return res.status(400).json({ success: false, message: 'Refresh token is required' });
      }

      try {
        const decoded = jwt.verify(
          refreshToken,
          process.env.JWT_REFRESH_SECRET || 'behold_jwt_refresh_secret_key_2026_abc'
        );

        // Find user
        const userTable = getTableForRole(decoded.role);
        const userRecord = await StorageService.findById(userTable, decoded.id);

        if (!userRecord) {
          return res.status(401).json({ success: false, message: 'User not found' });
        }

        const tokens = generateTokens(userRecord, decoded.sessionToken || userRecord.sessionToken);
        res.status(200).json({
          success: true,
          message: 'Tokens refreshed successfully',
          data: tokens
        });
      } catch (err) {
        return res.status(403).json({ success: false, message: 'Invalid or expired refresh token' });
      }
    } catch (error) {
      next(error);
    }
  },

  // Forgot Password — sends 6-digit OTP to user's registered Email (and WhatsApp if available)
  async forgotPassword(req, res, next) {
    try {
      const { email, phone, portal = 'any' } = req.body;
      if (!email && !phone) {
        return res.status(400).json({ success: false, message: 'Email address or phone number is required' });
      }

      let match = null;
      if (email) {
        match = await findAnyUserByEmail(email.toLowerCase().trim(), portal);
      } else if (phone) {
        match = await findAnyUserByPhone(phone, portal);
      }

      if (!match) {
        if (portal === 'counsellor') {
          return res.status(404).json({
            success: false,
            message: 'No registered Psychologist account found with this email address.'
          });
        }
        return res.status(200).json({
          success: true,
          message: 'If registered, a 6-digit verification code has been sent to your email address.'
        });
      }

      const { user } = match;
      const cleanEmail = (user.email || email || '').toLowerCase().trim();
      const targetPhone = user.phone || phone || '';

      // Invalidate previous unused OTPs
      if (cleanEmail) {
        await PasswordResetOtp.updateMany({ email: cleanEmail, used: false }, { used: true });
      }

      // Generate 6-digit OTP
      const otpCode = generateOtpCode();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      await PasswordResetOtp.create({
        email: cleanEmail,
        otpCode,
        expiresAt,
        used: false
      });

      console.log(`\n======================================`);
      console.log(`🔑 PASSWORD RESET OTP: ${otpCode}`);
      console.log(`📱 FOR PHONE: ${targetPhone} | EMAIL: ${cleanEmail}`);
      console.log(`======================================\n`);

      // ── 1. Email Delivery (Primary for email requests) ───────────────
      let emailResult = null;
      if (cleanEmail) {
        emailResult = await EmailService.sendPasswordResetOTP(cleanEmail, user.name || 'Psychologist', otpCode).catch((err) => {
          console.error('[Email Reset OTP Error]:', err?.message || err);
          return null;
        });
      }

      // ── 2. WhatsApp OTP Delivery (If phone requested or user has phone) ─────
      let waSuccess = false;
      if (targetPhone && targetPhone.trim() !== '' && (!email || phone)) {
        const waRes = await WhatsAppService.sendPasswordResetOtp(targetPhone, otpCode, { minutes: 10 }).catch((err) => {
          console.error('[WhatsApp Reset OTP Error]:', err.message);
          return null;
        });
        waSuccess = Boolean(waRes && (waRes.success || waRes.mock));
      }

      // Phone-only resets ride on WhatsApp alone — never claim the code was
      // sent when the provider refused to deliver it (same honesty rule as
      // the login OTP endpoint).
      if (!email && targetPhone && !waSuccess) {
        return res.status(502).json({
          success: false,
          message: 'We could not deliver the reset code to your WhatsApp just now. Please try again or reset with your email address.'
        });
      }

      const maskedPhone = targetPhone ? targetPhone.replace(/.(?=.{4})/g, '•') : '';
      const maskedEmail = cleanEmail.replace(/(.{2})(.*)(?=@)/, (_, g1, g2) => g1 + '•'.repeat(Math.max(1, g2.length)));

      const responseMessage = email
        ? `A 6-digit verification code has been sent to ${cleanEmail}.`
        : 'A 6-digit verification code has been sent to your WhatsApp number.';

      res.status(200).json({
        success: true,
        message: responseMessage,
        data: {
          email: cleanEmail,
          maskedEmail,
          maskedPhone,
          emailSent: Boolean(emailResult?.success),
          waSent: waSuccess,
          ...(emailResult?.previewUrl ? { previewUrl: emailResult.previewUrl } : {}),
          ...(process.env.NODE_ENV !== 'production' || !process.env.WASENDER_TOKEN ? { devOtp: otpCode } : {})
        }
      });
    } catch (error) {
      next(error);
    }
  },

  // Verify Reset OTP
  async verifyResetOtp(req, res, next) {
    try {
      const { email, otpCode } = req.body;
      if (!email || !otpCode) {
        return res.status(400).json({ success: false, message: 'Email and verification code are required' });
      }

      const cleanEmail = email.toLowerCase().trim();
      const cleanOtp = String(otpCode).trim();

      const otpRecord = await PasswordResetOtp.findOne({
        email: cleanEmail,
        otpCode: cleanOtp,
        used: false,
        expiresAt: { $gt: new Date() }
      });

      if (!otpRecord) {
        return res.status(400).json({
          success: false,
          message: 'Invalid or expired verification code. Please check and try again.'
        });
      }

      res.status(200).json({
        success: true,
        message: 'Verification code verified successfully.'
      });
    } catch (error) {
      next(error);
    }
  },

  // Reset Password — verify OTP + new password together
  async resetPassword(req, res, next) {
    try {
      const { email, otpCode, newPassword } = req.body;

      if (!email || !otpCode || !newPassword) {
        return res.status(400).json({ success: false, message: 'Email, verification code, and new password are required' });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
      }

      const cleanEmail = email.toLowerCase().trim();
      const cleanOtp = String(otpCode).trim();

      // Find valid OTP
      const otpRecord = await PasswordResetOtp.findOne({
        email: cleanEmail,
        otpCode: cleanOtp,
        used: false,
        expiresAt: { $gt: new Date() }
      });

      if (!otpRecord) {
        return res.status(400).json({ success: false, message: 'Invalid or expired verification code. Please request a new one.' });
      }

      // Mark OTP as used
      otpRecord.used = true;
      await otpRecord.save();

      // Find user and update password
      const match = await findAnyUserByEmail(cleanEmail);
      if (!match) {
        return res.status(404).json({ success: false, message: 'User account not found' });
      }

      const { user, table } = match;
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);

      await StorageService.update(table, user.id, { password: hashedPassword });

      // Notify user on WhatsApp
      if (user.phone) {
        WhatsAppService.sendNotification(
          user.phone,
          `*BEHOLD.*\n\nYour account password has been successfully reset. If you did not do this, please contact our support team immediately.`
        ).catch(() => {});
      }

      res.status(200).json({
        success: true,
        message: 'Password has been reset successfully. You can now sign in.'
      });
    } catch (error) {
      next(error);
    }
  },

  // Change Password (Authenticated users)
  async changePassword(req, res, next) {
    try {
      const { currentPassword, newPassword } = req.body;
      const { id, role } = req.user;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ success: false, message: 'Current and new passwords are required' });
      }

      const table = getTableForRole(role);

      const user = await StorageService.findById(table, id);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({ success: false, message: 'Incorrect current password' });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);

      await StorageService.update(table, id, { password: hashedPassword });

      res.status(200).json({
        success: true,
        message: 'Password changed successfully'
      });
    } catch (error) {
      next(error);
    }
  },

  // --- WhatsApp OTP Flow ---

  // Send WhatsApp OTP
  async sendOtp(req, res, next) {
    try {
      const { phone } = req.body;
      if (!phone) {
        return res.status(400).json({ success: false, message: 'Phone number is required' });
      }

      // Canonicalise first so the number we throttle, store and send to is one shape.
      const formattedPhone = normalizePhoneWithCountryCode(phone);
      if (!formattedPhone) {
        return res.status(400).json({ success: false, message: 'Please enter a valid WhatsApp number' });
      }
      const normalizedPhone = formattedPhone.replace(/^\+/, '');
      const variants = phoneLookupVariants(normalizedPhone);

      // ── Throttle: every code costs money and provider reputation ──────────
      // Attempts that never reached the user are not counted, so a provider
      // outage cannot lock someone out of retrying.
      const sentThisHour = await StorageService.count('otps', {
        phone: { $in: variants },
        createdAt: { $gte: new Date(Date.now() - OTP_REQUEST_WINDOW_MS) },
        deliveryStatus: { $nin: ['failed', 'not_configured'] }
      });
      if (sentThisHour >= OTP_REQUEST_LIMIT) {
        return res.status(429).json({
          success: false,
          message: 'Too many verification codes requested for this number. Please try again in an hour.'
        });
      }

      const recent = await StorageService.findAll('otps', {
        phone: { $in: variants },
        createdAt: { $gte: new Date(Date.now() - OTP_RESEND_COOLDOWN_MS) }
      });
      if (recent.length) {
        const newest = recent.reduce((a, b) => (new Date(b.createdAt) > new Date(a.createdAt) ? b : a));
        const neverDelivered = newest.deliveryStatus === 'failed' || newest.deliveryStatus === 'not_configured';
        if (!neverDelivered) {
          const waitSeconds = Math.max(
            1,
            Math.ceil((new Date(newest.createdAt).getTime() + OTP_RESEND_COOLDOWN_MS - Date.now()) / 1000)
          );
          return res.status(429).json({
            success: false,
            message: `Please wait ${waitSeconds} second${waitSeconds === 1 ? '' : 's'} before requesting a new code.`,
            data: { retryAfterSeconds: waitSeconds }
          });
        }
      }

      // Retire any outstanding code before issuing a fresh one
      const existingOtps = await StorageService.findAll('otps', {
        phone: { $in: variants },
        used: false
      });
      for (const otp of existingOtps) {
        await StorageService.update('otps', otp.id || otp._id, { used: true });
      }

      // Generate 6 digit OTP
      const otpCode = generateOtpCode();
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);

      // Store in otps collection using the normalized phone number
      const otpRecord = await StorageService.create('otps', {
        phone: normalizedPhone,
        otpCode,
        expiresAt,
        used: false
      });

      // Securely log the OTP for development / testing
      console.log(`\n======================================`);
      console.log(`WHATSAPP OTP CODE GENERATED: ${otpCode}`);
      console.log(`TO: ${normalizedPhone}`);
      console.log(`======================================\n`);

      // Delivery is awaited deliberately. This handler used to answer the client
      // first and fire the send afterwards, but a serverless function is frozen
      // the moment the response leaves — the code was saved to the database and
      // never reached WhatsApp, while the UI said "OTP sent".
      let waResult;
      try {
        waResult = await WhatsAppService.sendOTP(formattedPhone, otpCode);
      } catch (sendErr) {
        console.error('[WhatsApp OTP dispatch error]:', sendErr?.message || sendErr);
        waResult = { success: false, error: { message: sendErr?.message || 'dispatch failed' } };
      }

      const delivered = Boolean(waResult?.success || waResult?.mock);
      const deliveryStatus = delivered
        ? (waResult?.mock ? 'mock' : 'sent')
        : (waResult?.notConfigured ? 'not_configured' : 'failed');

      await StorageService.update('otps', otpRecord.id || otpRecord._id, {
        deliveryStatus,
        deliveryError: delivered
          ? ''
          : String(waResult?.error?.message || waResult?.error || 'provider rejected send').slice(0, 300)
      });

      if (!delivered) {
        console.warn(`[WhatsApp OTP] Code for ${normalizedPhone} was NOT delivered:`, waResult?.error);
        if (waResult?.notOnWhatsApp) {
          return res.status(400).json({
            success: false,
            delivered: false,
            message: 'This number is not registered on WhatsApp. Please check the number or use a different sign-in option.'
          });
        }
        if (waResult?.sessionDisconnected || waResult?.notConfigured) {
          return res.status(503).json({
            success: false,
            delivered: false,
            code: waResult?.notConfigured ? 'WHATSAPP_NOT_CONFIGURED' : 'WHATSAPP_SESSION_DISCONNECTED',
            message: 'WhatsApp verification is temporarily unavailable. Please sign in with Google or Email, or try again shortly.'
          });
        }
        return res.status(502).json({
          success: false,
          delivered: false,
          message: 'We could not deliver the code to your WhatsApp just now. Please try again or sign in with Google/Email.'
        });
      }

      const maskedPhone = formattedPhone.replace(/\d(?=\d{4})/g, '•');

      return res.status(200).json({
        success: true,
        delivered: true,
        message: 'Verification code sent on WhatsApp',
        data: {
          maskedPhone,
          expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
          resendAfterSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000),
          ...(process.env.NODE_ENV !== 'production' || !process.env.WASENDER_TOKEN ? { devOtp: otpCode } : {})
        }
      });
    } catch (error) {
      next(error);
    }
  },

  // Verify WhatsApp OTP
  async verifyOtp(req, res, next) {
    try {
      const { phone, otpCode, isLogin, portal = 'user' } = req.body;

      if (!phone || !otpCode) {
        return res.status(400).json({ success: false, message: 'Phone and OTP code are required' });
      }

      // Normalize phone to match how it was stored during sendOtp
      const phoneClean = String(phone).replace(/\D/g, '');
      const normalizedPhone = phoneClean.length === 10 ? '91' + phoneClean : phoneClean;
      const last10 = normalizedPhone.slice(-10);
      const formattedPhone = normalizePhoneWithCountryCode(phone) || `+${normalizedPhone}`;
      const cleanOtpInput = String(otpCode).trim();

      // Find OTP records using normalized phone and fallback formats
      const otps = await StorageService.findAll('otps', {
        phone: { $in: [...phoneLookupVariants(normalizedPhone), phoneClean] }
      });
      // Get the latest unused, non-expired OTP
      const validOtps = otps.filter((o) => !o.used && new Date(o.expiresAt) > new Date());
      const latestOtp = validOtps.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

      if (!latestOtp) {
        const hasExpiredCode = otps.some((o) => !o.used && new Date(o.expiresAt) <= new Date());
        return res.status(400).json({
          success: false,
          message: hasExpiredCode
            ? 'That code has expired. Request a new one and try again.'
            : 'Invalid or expired OTP'
        });
      }

      if (String(latestOtp.otpCode).trim() !== cleanOtpInput) {
        // Count wrong entries so a 6-digit code cannot be guessed repeatedly.
        const attempts = Number(latestOtp.attempts || 0) + 1;
        const burned = attempts >= OTP_MAX_ATTEMPTS;
        await StorageService.update(
          'otps',
          latestOtp.id || latestOtp._id,
          burned ? { attempts, used: true } : { attempts }
        );
        console.warn(`[OTP] Incorrect code attempt ${attempts} for ${normalizedPhone}`);
        const left = OTP_MAX_ATTEMPTS - attempts;
        return res.status(400).json({
          success: false,
          message: burned
            ? 'Too many incorrect attempts. Please request a new code.'
            : `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.`
        });
      }

      // Mark as used
      await StorageService.update('otps', latestOtp.id || latestOtp._id, { used: true });

      // If this is an OTP login flow, find the user and log them in
      if (isLogin) {
        const { name: directName, email: directEmail, utmSource, utmCampaign, utmMedium, fbclid } = req.body;
        const cleanInputName = cleanUserName(directName);
        const cleanInputEmail = (directEmail && typeof directEmail === 'string' && !directEmail.includes('@temp.behold') && directEmail.includes('@'))
          ? directEmail.trim().toLowerCase()
          : '';

        let match = await findAnyUserByPhone(phone, portal);

        if (!match && portal === 'user') {
          // Auto-register or recover the user if they are using WhatsApp login
          const tempEmail = cleanInputEmail || `whatsapp_${normalizedPhone}@temp.behold.co.in`;

          // Check if an existing account with this temp email or phone already exists
          let existingUser = await StorageService.findOne('users', {
            $or: [
              ...(cleanInputEmail ? [{ email: cleanInputEmail }] : []),
              { email: tempEmail.toLowerCase() },
              { email: `whatsapp_${last10}@temp.behold.co.in` },
              { email: `whatsapp_91${last10}@temp.behold.co.in` },
              { email: new RegExp(`whatsapp_.*${last10}`, 'i') },
              { phone: formattedPhone },
              { phone: normalizedPhone },
              { phone: last10 },
              { phone: `+${last10}` }
            ]
          });

          if (existingUser) {
            try {
              const profileUpdates = { phone: formattedPhone };
              if (cleanInputName && (!existingUser.name || existingUser.name === 'New User' || existingUser.name.includes('Behold User'))) {
                profileUpdates.name = cleanInputName;
              }
              if (cleanInputEmail && (!existingUser.email || existingUser.email.includes('@temp.behold'))) {
                profileUpdates.email = cleanInputEmail;
              }
              if (utmSource && !existingUser.utmSource) {
                profileUpdates.utmSource = utmSource;
                profileUpdates.utmCampaign = utmCampaign || '';
                profileUpdates.utmMedium = utmMedium || '';
                profileUpdates.fbclid = fbclid || '';
              }
              const updated = await StorageService.update('users', existingUser.id || existingUser._id, profileUpdates);
              match = { user: updated || existingUser, table: 'users' };
            } catch (uErr) {
              match = { user: existingUser, table: 'users' };
            }
          } else {
            // Attempt creation with duplicate key resilience
            try {
              const salt = await bcrypt.genSalt(10);
              const hashedPassword = await bcrypt.hash(Math.random().toString(36), salt);

              const newUser = await StorageService.create('users', {
                name: cleanInputName || '',
                email: tempEmail,
                password: hashedPassword,
                phone: formattedPhone,
                role: 'user',
                schoolName: '',
                grade: '',
                guardianName: '',
                guardianPhone: '',
                groupCode: '',
                utmSource: utmSource || '',
                utmCampaign: utmCampaign || '',
                utmMedium: utmMedium || '',
                fbclid: fbclid || ''
              });

              match = { user: newUser, table: 'users' };
            } catch (createErr) {
              console.warn('[verifyOtp] Duplicate key error caught during auto-registration:', createErr.message);
              // Recover user from DB instead of failing
              const fallback = await StorageService.findOne('users', {
                $or: [
                  ...(cleanInputEmail ? [{ email: cleanInputEmail }] : []),
                  { email: tempEmail.toLowerCase() },
                  { email: new RegExp(last10, 'i') },
                  { phone: formattedPhone },
                  { phone: normalizedPhone }
                ]
              });

              if (fallback) {
                match = { user: fallback, table: 'users' };
              } else {
                const uniqueTempEmail = cleanInputEmail || `whatsapp_${normalizedPhone}_${Date.now()}@temp.behold.co.in`;
                const salt = await bcrypt.genSalt(10);
                const hashedPassword = await bcrypt.hash(Math.random().toString(36), salt);
                const retryUser = await StorageService.create('users', {
                  name: cleanInputName || '',
                  email: uniqueTempEmail,
                  password: hashedPassword,
                  phone: formattedPhone,
                  role: 'user',
                  utmSource: utmSource || '',
                  utmCampaign: utmCampaign || '',
                  utmMedium: utmMedium || '',
                  fbclid: fbclid || ''
                });
                match = { user: retryUser, table: 'users' };
              }
            }
          }
        } else if (match && match.table === 'users') {
          // If existing user has placeholder name/email and user provided real info
          const userUpdates = {};
          if (cleanInputName && !cleanUserName(match.user.name)) {
            userUpdates.name = cleanInputName;
          }
          if (cleanInputEmail && (!match.user.email || match.user.email.includes('@temp.behold') || match.user.email.includes('@example.com'))) {
            userUpdates.email = cleanInputEmail;
          }
          if (!match.user.utmSource && (utmSource || fbclid)) {
            userUpdates.utmSource = utmSource || '';
            userUpdates.utmCampaign = utmCampaign || '';
            userUpdates.utmMedium = utmMedium || '';
            userUpdates.fbclid = fbclid || '';
          }
          if (Object.keys(userUpdates).length > 0) {
            try {
              const updated = await StorageService.update('users', match.user.id || match.user._id, userUpdates);
              if (updated) match.user = updated;
            } catch {}
          }
        } else if (!match) {
          return res.status(404).json({
            success: false,
            message: 'No account found with this phone number. Please register.'
          });
        }

        const { user, table } = match;
        const roleUpper = (user.role || '').toUpperCase();

        // Enforce strict portal & role separation
        if (portal === 'user') {
          if (table === 'counsellors' || roleUpper === 'PSYCHOLOGIST' || roleUpper === 'COUNSELLOR') {
            return res.status(403).json({
              success: false,
              message: 'This phone number belongs to a Psychologist account. Please sign in at behold.co.in/counsellor'
            });
          }
          if (table === 'admins' || roleUpper === 'ADMIN' || roleUpper === 'SUPER_ADMIN' || roleUpper === 'SUB_ADMIN') {
            return res.status(403).json({
              success: false,
              message: 'This phone number belongs to an Admin account. Please sign in at behold.co.in/admin'
            });
          }
        } else if (portal === 'counsellor') {
          if (table !== 'counsellors' && roleUpper !== 'PSYCHOLOGIST' && roleUpper !== 'COUNSELLOR') {
            return res.status(403).json({
              success: false,
              message: 'Access Denied: This portal is exclusively for Psychologists/Counsellors.'
            });
          }
        } else if (portal === 'admin') {
          if (table !== 'admins' && roleUpper !== 'ADMIN' && roleUpper !== 'SUPER_ADMIN' && roleUpper !== 'SUB_ADMIN') {
            return res.status(403).json({
              success: false,
              message: 'Access Denied: This portal is exclusively for System Administrators.'
            });
          }
        }

        const sessionToken = await issueNewSession(user, table);
        const { password: _, ...userData } = user;
        const tokens = generateTokens(user, sessionToken);

        const cleanedName = cleanUserName(userData.name);
        const hasRealName = Boolean(cleanedName);
        userData.name = hasRealName ? cleanedName : '';

        const hasRealEmail = Boolean(
          userData.email &&
          !userData.email.includes('@temp.behold') &&
          !userData.email.includes('temp.behold.co.in') &&
          !userData.email.includes('@example.com') &&
          userData.email.includes('@')
        );
        if (!hasRealEmail && userData.email && (userData.email.includes('@temp.behold') || userData.email.includes('@example.com'))) {
          userData.email = '';
        }

        const isDetailsNeeded = !hasRealName || !hasRealEmail;

        return res.status(200).json({
          success: true,
          message: 'OTP verified successfully. Logged in.',
          data: {
            user: userData,
            isDetailsNeeded,
            isNewUser: isDetailsNeeded,
            ...tokens
          }
        });
      }

      // If it's just verification (e.g. during registration)
      res.status(200).json({
        success: true,
        message: 'OTP verified successfully'
      });

    } catch (error) {
      next(error);
    }
  },

  // Logout
  async logout(req, res, next) {
    if (req.user && req.user.id) {
      try {
        const table = getTableForRole(req.user.role);
        await StorageService.update(table, req.user.id, { sessionToken: '' });
        invalidateSessionCache(req.user.id, req.user.role);
      } catch (e) {}
    }
    res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  }
};

module.exports = AuthController;
