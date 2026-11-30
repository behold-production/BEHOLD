const StorageService = require('../services/storageService');
const User = require('../models/User');
const Feedback = require('../models/Feedback');
const cloudinary = require('../config/cloudinary');
const { uploadToCloudinary, uploadProfilePicToCloudinary } = require('../utils/cloudinaryHelper');
const { autoExpireSessions } = require('../utils/sessionHelper');
const { normalizePhoneWithCountryCode } = require('../utils/phoneUtils');
const { checkIntroductoryUsed } = require('../utils/introductoryHelper');
const cacheHelper = require('../utils/cacheHelper');

const UserController = {
  // Get User Profile
  async getProfile(req, res, next) {
    try {
      const user = await StorageService.findById('users', req.user.id);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const { password, ...userData } = user;

      // If user already has real name and real email stored in database, guarantee isProfileCompleted is true
      const hasRealName = userData.name && userData.name !== 'New User' && !userData.name.includes('Behold User');
      const hasRealEmail = userData.email && !userData.email.includes('@temp.behold') && !userData.email.includes('temp.behold.co.in');

      if (hasRealName && hasRealEmail && !userData.isProfileCompleted) {
        userData.isProfileCompleted = true;
        StorageService.update('users', req.user.id, { isProfileCompleted: true }).catch(() => {});
      }

      // Check if user has already used their one-time introductory session
      if (!userData.hasUsedIntroductory) {
        const used = await checkIntroductoryUsed({
          userId: req.user.id,
          email: userData.email,
          phone: userData.phone
        });
        if (used) {
          userData.hasUsedIntroductory = true;
        }
      }

      res.status(200).json({
        success: true,
        message: 'Profile retrieved successfully',
        data: userData
      });
    } catch (error) {
      next(error);
    }
  },

  // Update User Profile
  async updateProfile(req, res, next) {
    try {
      const { name, email, phone, age, city, feelingLately, hadPriorTherapy, priorTherapyDetails, schoolName, grade, guardianName, guardianPhone, groupCode, locationName, latitude, longitude } = req.body;
      const updates = {};

      const existingUser = await StorageService.findById('users', req.user.id);
      if (!existingUser) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      if (name !== undefined) updates.name = name;
      if (email !== undefined) updates.email = email;
      if (phone !== undefined) updates.phone = normalizePhoneWithCountryCode(phone);
      if (age !== undefined) updates.age = String(age).trim();
      if (city !== undefined) updates.city = String(city).trim();
      if (feelingLately !== undefined) updates.feelingLately = String(feelingLately).trim();
      if (hadPriorTherapy !== undefined) updates.hadPriorTherapy = String(hadPriorTherapy).trim();
      if (priorTherapyDetails !== undefined) updates.priorTherapyDetails = String(priorTherapyDetails).trim();
      if (schoolName !== undefined) updates.schoolName = schoolName;
      if (grade !== undefined) updates.grade = grade;
      if (guardianName !== undefined) updates.guardianName = guardianName;
      if (guardianPhone !== undefined) updates.guardianPhone = normalizePhoneWithCountryCode(guardianPhone);
      if (groupCode !== undefined) updates.groupCode = groupCode;
      if (locationName !== undefined) updates.locationName = locationName;
      if (latitude !== undefined) updates.latitude = Number(latitude) || 0;
      if (longitude !== undefined) updates.longitude = Number(longitude) || 0;
      if (req.body.isProfileCompleted !== undefined) updates.isProfileCompleted = req.body.isProfileCompleted;

      // Mark profile as completed if valid name and real email are present
      const finalName = (updates.name !== undefined ? updates.name : (existingUser.name || '')).trim();
      const finalEmail = (updates.email !== undefined ? updates.email : (existingUser.email || '')).trim();
      if (
        finalName &&
        finalName !== 'New User' &&
        !finalName.includes('Behold User') &&
        finalEmail &&
        !finalEmail.includes('@temp.behold')
      ) {
        updates.isProfileCompleted = true;
      }

      if (req.body.utmSource) updates.utmSource = req.body.utmSource;
      if (req.body.utmCampaign) updates.utmCampaign = req.body.utmCampaign;
      if (req.body.utmMedium) updates.utmMedium = req.body.utmMedium;
      if (req.body.fbclid) updates.fbclid = req.body.fbclid;

      // Check for email collision and handle account linking automatically
      if (finalEmail && existingUser.email !== finalEmail) {
        const emailExists = await StorageService.findOne('users', { email: finalEmail.toLowerCase() });
        if (emailExists && emailExists._id.toString() !== existingUser._id.toString()) {
          const userPhoneStr = String(existingUser.phone || '').replace(/\D/g, '');
          const existingPhoneStr = String(emailExists.phone || '').replace(/\D/g, '');

          // If the real account has no phone, or matches this phone
          if (!existingPhoneStr || existingPhoneStr === userPhoneStr || userPhoneStr.includes(existingPhoneStr.slice(-10))) {
            // Update the REAL account with this phone number and their profile completions
            const mergedUpdates = { ...updates, phone: existingUser.phone };
            await StorageService.update('users', emailExists._id, mergedUpdates);

            // Disable the TEMP account to avoid conflicts
            await StorageService.update('users', existingUser._id, {
              phone: '',
              email: `merged_${Date.now()}_${existingUser.email}`,
              status: 'DELETED'
            });

            return res.status(400).json({
              success: false,
              message: 'We found an existing account with your email and successfully linked your phone number! Please log out and log in again to access your account.',
              action: 'LOGOUT_REQUIRED'
            });
          } else {
            return res.status(400).json({
              success: false,
              message: 'This email is already linked to another phone number. Please login using that phone number, or use a different email address.'
            });
          }
        }
      }

      const updatedUser = await StorageService.update('users', req.user.id, updates);
      if (!updatedUser) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const { password, ...userData } = updatedUser;
      res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: userData
      });
    } catch (error) {
      next(error);
    }
  },

  // Search/Filter Counsellors
  async searchCounsellors(req, res, next) {
    try {
      const { specialty, mode, search } = req.query;
      const cacheKey = `counsellors_list_${specialty || ''}_${mode || ''}_${search || ''}`;
      const cachedResponse = cacheHelper.get(cacheKey);
      if (cachedResponse) {
        return res.status(200).json(cachedResponse);
      }

      let allCounsellors = [];
      try {
        const cList = await StorageService.findAll('counsellors', {
          isDeleted: { $ne: true }
        }) || [];
        if (Array.isArray(cList)) allCounsellors.push(...cList);
      } catch (err) {
        console.error('Error querying counsellors collection:', err);
      }

      try {
        const userCounsellors = await StorageService.findAll('users', {
          role: { $in: ['counsellor', 'psychologist', 'advisor', 'therapist'] },
          isDeleted: { $ne: true }
        }) || [];
        if (Array.isArray(userCounsellors)) {
          for (const u of userCounsellors) {
            const uId = u.id || u._id?.toString();
            if (!allCounsellors.some(existing => (existing.id || existing._id?.toString()) === uId || existing.email === u.email)) {
              allCounsellors.push(u);
            }
          }
        }
      } catch (err) {
        console.error('Error querying users collection for counsellors:', err);
      }

      // Filter out explicitly rejected, deleted, paused/inactive, or unverified counsellors
      let filtered = (allCounsellors || []).filter(c => {
        if (!c || c.isDeleted === true) return false;
        if (c.status === 'REJECTED' || c.status === 'DELETED') return false;
        if (c.isActive === false) return false;
        if (c.isVerified === false && c.status !== 'APPROVED' && c.status !== 'ACTIVE') return false;
        return true;
      });

      if (mode && mode !== 'ALL') {
        filtered = filtered.filter((c) => {
          if (!Array.isArray(c.modes) || c.modes.length === 0) return true;
          return c.modes.includes(mode.toUpperCase());
        });
      }

      if (specialty && specialty !== 'ALL') {
        filtered = filtered.filter(
          (c) => Array.isArray(c.specialties) && c.specialties.some((s) => s && typeof s === 'string' && s.toLowerCase() === specialty.toLowerCase())
        );
      }

      if (search) {
        const query = search.toLowerCase();
        filtered = filtered.filter(
          (c) =>
            (c.name && c.name.toLowerCase().includes(query)) ||
            (c.title && c.title.toLowerCase().includes(query)) ||
            (c.experience && c.experience.toLowerCase().includes(query)) ||
            (c.bio && c.bio.toLowerCase().includes(query))
        );
      }

      // Get all active appointments (optimized with projection)
      const allActiveAppointments = await StorageService.findAll('appointments', {
        status: { $in: ['APPROVED', 'PENDING', 'CONFIRMED'] }
      }, 'counsellorId date time');

      // Get settings for global session modes
      const settings = await StorageService.getGlobalSettings();
      const globalOnline = settings.enableOnline !== false;
      const globalOffline = settings.enableOffline !== false;
      const globalDoorstep = settings.enableDoorstep !== false;

      // Use MongoDB aggregation to compute per-counsellor reviewCount and rating
      const feedbackStats = (await Feedback.aggregate([
        { $match: { isModerated: false, counsellorId: { $exists: true, $ne: null } } },
        { $group: { _id: "$counsellorId", count: { $sum: 1 }, total: { $sum: { $toDouble: "$rating" } } } }
      ])) || [];

      // Build a map: counsellorId -> { count, totalRating }
      const feedbackMap = {};
      for (const stat of feedbackStats) {
        feedbackMap[stat._id.toString()] = { count: stat.count, total: stat.total };
      }

      // Format response to hide sensitive details
      const responseData = filtered.map(({ password, ...data }) => {
        const allowedModes = (data.modes || ['ONLINE', 'OFFLINE', 'DOOR_STEP']).filter(m => {
          if (m === 'ONLINE') return globalOnline;
          if (m === 'OFFLINE') return globalOffline;
          if (m === 'DOOR_STEP') return globalDoorstep;
          return true;
        });
        const booked = allActiveAppointments
          .filter((appt) => appt.counsellorId === data.id)
          .map((appt) => ({ date: appt.date, time: appt.time }));

        const fbStats = feedbackMap[data.id] || { count: 0, total: 0 };
        const computedReviewCount = fbStats.count;
        const computedRating = fbStats.count > 0
          ? parseFloat((fbStats.total / fbStats.count).toFixed(1))
          : parseFloat((Number(data.rating) || 5.0).toFixed(1));

        return {
          ...data,
          rating: computedRating,
          reviewCount: computedReviewCount > 0 ? computedReviewCount : (data.reviewCount || 0),
          modes: allowedModes,
          bookedSlots: booked,
        };
      });

      const responsePayload = {
        success: true,
        message: 'Counsellors retrieved successfully',
        data: responseData
      };
      cacheHelper.set(cacheKey, responsePayload, 60);
      res.status(200).json(responsePayload);
    } catch (error) {
      next(error);
    }
  },

  async getCounsellors(req, res, next) {
    return UserController.searchCounsellors(req, res, next);
  },

  // Get Counsellor Details with Reviews
  async getCounsellorDetails(req, res, next) {
    try {
      const { id } = req.params;
      let counsellor = await StorageService.findById('counsellors', id);
      if (!counsellor) {
        counsellor = await StorageService.findById('users', id);
      }
      if (
        !counsellor ||
        counsellor.isActive === false ||
        counsellor.isDeleted === true ||
        counsellor.status === 'REJECTED' ||
        counsellor.status === 'DELETED' ||
        (counsellor.isVerified === false && counsellor.status !== 'APPROVED' && counsellor.status !== 'ACTIVE')
      ) {
        return res.status(404).json({ success: false, message: 'Psychologist not found or temporarily unavailable' });
      }

      const { password, ...counsellorData } = counsellor;

      // Get settings for global session modes
      const settings = await StorageService.getGlobalSettings();
      const globalOnline = settings.enableOnline !== false;
      const globalOffline = settings.enableOffline !== false;
      const globalDoorstep = settings.enableDoorstep !== false;

      counsellorData.modes = (counsellorData.modes || ['ONLINE', 'OFFLINE', 'DOOR_STEP']).filter(m => {
        if (m === 'ONLINE') return globalOnline;
        if (m === 'OFFLINE') return globalOffline;
        if (m === 'DOOR_STEP') return globalDoorstep;
        return true;
      });

      // Load feedbacks for this counsellor
      const feedbacks = await Feedback.find({ counsellorId: id, isModerated: false }).lean();

      // Compute live rating and reviewCount from feedbacks
      const reviewCount = feedbacks.length;
      const computedRating = reviewCount > 0
        ? parseFloat((feedbacks.reduce((sum, f) => sum + (Number(f.rating) || 0), 0) / reviewCount).toFixed(1))
        : parseFloat((Number(counsellorData.rating) || 5.0).toFixed(1));

      // Load booked slots
      const activeAppointments = await StorageService.findAll('appointments', {
        counsellorId: id,
        status: { $in: ['APPROVED', 'PENDING', 'CONFIRMED'] }
      });
      const bookedSlots = activeAppointments.map((appt) => ({ date: appt.date, time: appt.time }));

      res.status(200).json({
        success: true,
        message: 'Counsellor details retrieved successfully',
        data: {
          ...counsellorData,
          feedbacks,
          bookedSlots,
          reviewCount,
          rating: computedRating
        }
      });
    } catch (error) {
      next(error);
    }
  },

  // User Dashboard APIs
  async getDashboard(req, res, next) {
    try {
      const userId = req.user.id;
      const cacheKey = `user_dashboard_${userId}`;
      const cached = cacheHelper.get(cacheKey);
      if (cached) return res.status(200).json(cached);

      await autoExpireSessions();

      // Get appointments
      const appointments = await StorageService.findAll('appointments', { userId });

      // Get sessions (upcoming & historical)
      const sessions = await StorageService.findAll('sessions', { userId });
      const now = new Date();

      const upcomingSessions = sessions
        .filter((s) => {
          try {
            const sessionDate = new Date(`${s.date} ${s.time.split(' ')[0]}`);
            return sessionDate >= now && s.status !== 'CANCELLED';
          } catch {
            return s.status === 'PENDING';
          }
        })
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

      const appointmentHistory = appointments.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

      // Get notifications
      const notifications = await StorageService.findAll('notifications', {
        recipientId: userId
      });

      const responsePayload = {
        success: true,
        message: 'User dashboard data retrieved successfully',
        data: {
          upcomingSessions,
          appointmentHistory,
          notifications: notifications.slice(0, 10), // Limit to top 10
          favouriteCounsellors: [] // Mock list
        }
      };
      cacheHelper.set(cacheKey, responsePayload, 60);
      res.status(200).json(responsePayload);
    } catch (error) {
      next(error);
    }
  },

  // Get student's own test results
  async getMyTestResults(req, res, next) {
    try {
      const userId = req.user.id;
      const user = await StorageService.findById('users', userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const results = await StorageService.findAll('testresults', {
        $or: [{ userId: userId }, { studentEmail: user.email.toLowerCase() }]
      });

      res.status(200).json({
        success: true,
        message: 'Test results retrieved successfully',
        data: results
      });
    } catch (error) {
      next(error);
    }
  },

  // Upload CIGI Aptitude Test Result
  async addCigiResult(req, res, next) {
    try {
      const userId = req.user.id;
      const { testDate, testTime, note } = req.body;

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No file provided. Please select an image or PDF.'
        });
      }

      const user = await StorageService.findById('users', userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      // Upload file to Cloudinary
      const uploadResult = await uploadToCloudinary(req.file.buffer);

      const fileType = req.file.mimetype.startsWith('image/') ? 'image' : 'pdf';
      const newResult = {
        id: 'cigi_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        fileUrl: uploadResult.secure_url,
        publicId: uploadResult.public_id,
        fileType,
        testDate: testDate || '',
        testTime: testTime || '',
        note: note || '',
        uploadedAt: new Date()
      };

      const cigiResults = Array.isArray(user.cigiResults) ? [...user.cigiResults, newResult] : [newResult];
      
      const updated = await StorageService.update('users', userId, { cigiResults });

      const { password, ...userData } = updated || user;

      res.status(200).json({
        success: true,
        message: 'CIGI Aptitude Test result uploaded successfully',
        data: userData
      });
    } catch (error) {
      next(error);
    }
  },

  // Delete CIGI Aptitude Test Result
  async deleteCigiResult(req, res, next) {
    try {
      const userId = req.user.id;
      const { resultId } = req.params;

      const user = await StorageService.findById('users', userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      if (!Array.isArray(user.cigiResults)) {
        return res.status(404).json({ success: false, message: 'Result record not found' });
      }

      const resultIndex = user.cigiResults.findIndex((r) => r.id === resultId);
      if (resultIndex === -1) {
        return res.status(404).json({ success: false, message: 'Result record not found' });
      }

      const targetResult = user.cigiResults[resultIndex];

      // Delete from Cloudinary if publicId exists
      if (targetResult.publicId) {
        try {
          await cloudinary.uploader.destroy(targetResult.publicId);
        } catch (cloudinaryError) {
          console.error('[Cloudinary Delete Error]:', cloudinaryError);
        }
      }

      const updatedCigiResults = [...user.cigiResults];
      updatedCigiResults.splice(resultIndex, 1);
      
      const updated = await StorageService.update('users', userId, { cigiResults: updatedCigiResults });

      const { password, ...userData } = updated || user;

      res.status(200).json({
        success: true,
        message: 'CIGI Aptitude Test result deleted successfully',
        data: userData
      });
    } catch (error) {
      next(error);
    }
  },

  // Update Profile Picture
  async updateProfilePic(req, res, next) {
    try {
      const userId = req.user.id;

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No file provided. Please select an image.'
        });
      }

      const user = await StorageService.findById('users', userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      // Delete existing profile pic if it exists
      if (user.profilePicPublicId) {
        try {
          await cloudinary.uploader.destroy(user.profilePicPublicId);
        } catch (err) {
          console.error('[Cloudinary Delete Avatar Error]:', err);
        }
      }

      // Upload and compress new profile pic
      const uploadResult = await uploadProfilePicToCloudinary(req.file.buffer);

      const updated = await StorageService.update('users', userId, {
        profilePic: uploadResult.secure_url,
        profilePicPublicId: uploadResult.public_id
      });

      const { password, ...userData } = updated || user;

      res.status(200).json({
        success: true,
        message: 'Profile picture updated successfully',
        data: userData
      });
    } catch (error) {
      next(error);
    }
  },

  // Delete own profile (soft delete)
  async deleteProfile(req, res, next) {
    try {
      const updated = await StorageService.update('users', req.user.id, { status: 'DELETED' });
      if (!updated) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      res.status(200).json({ success: true, message: 'Account deleted successfully' });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = UserController;
