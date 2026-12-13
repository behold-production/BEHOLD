import React, { useState, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { 
  requestNotificationPermission, 
  sendLocalNotification,
  getNotificationPermission
} from '../../../../services/notificationHelper';
import { useCustomDialog } from '../../../../context/CustomDialogContext';
import ApiService from '../../../../services/api';

import { useUserProfile } from '../../hooks/useUserProfile';
import { useUserSessions } from '../../hooks/useUserSessions';
import { downloadPDFReceiptForSession, downloadCertificatePDF as downloadCertPDF, downloadConsultationReportPDF } from '../../utils/utils';
import HeroHeader from './HeroHeader';
import SidebarNav from './SidebarNav';
import OverviewTab from './OverviewTab';
import ProfileDetailsTab from './ProfileDetailsTab';
import BookedSessionsTab from './BookedSessionsTab';
import MobilePatientShell from './mobile/MobilePatientShell';
import SEO from '../../../../components/common/SEO';

export default function UserProfile({ onOpenBooking }) {
  const { showAlert } = useCustomDialog();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentSection = useMemo(() => {
    const rawTab = (searchParams.get('tab') || 'overview').toLowerCase();
    if (rawTab === 'sessions' || rawTab === 'appointments' || rawTab === 'bookings') return 'booked';
    if (rawTab === 'records') return 'records';
    if (rawTab === 'profile' || rawTab === 'settings' || rawTab === 'account') return 'details';
    if (['overview', 'details', 'booked', 'records'].includes(rawTab)) return rawTab;
    return 'overview';
  }, [searchParams]);

  const [permissionState, setPermissionState] = useState(() => getNotificationPermission());

  const handleSectionChange = (sectionId) => {
    setSearchParams({ tab: sectionId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const {
    profile, formData, isSaved, isSaving, errors, isLoading,
    completion, greeting, displayName, handleChange, handleDiscard, handleSave, handleProfilePicUpload
  } = useUserProfile();

  const {
    bookedSessions, completedSessions, sessionFilter, sessionSubTab,
    filteredBooked, filterChips, stats, setSessionFilter, setSessionSubTab, handleCancelSession
  } = useUserSessions();

  const authLoading = isLoading;
  const user = { name: displayName, role: 'USER' };

  // Track which sessions have already been reviewed (persist in localStorage)
  const [submittedFeedbackIds, setSubmittedFeedbackIds] = useState(() => {
    try {
      const stored = localStorage.getItem('behold_submitted_feedbacks');
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch { return new Set(); }
  });

  const handleSubmitFeedback = useCallback(async (session, rating, comment) => {
    const sessionId = session._id || session.id || session.bookingId;
    try {
      await ApiService.submitFeedback(sessionId, parseInt(rating, 10), comment.trim());
      setSubmittedFeedbackIds(prev => {
        const next = new Set(prev);
        next.add(sessionId);
        try { localStorage.setItem('behold_submitted_feedbacks', JSON.stringify([...next])); } catch {}
        return next;
      });
      toast.success('Thank you for your review! ⭐');
    } catch {
      toast.error('Failed to submit review. Please try again.');
    }
  }, []);

  const handleEnableNotifications = async () => {
    const result = await requestNotificationPermission();
    setPermissionState(result);
    if (result === 'granted') {
      toast.success('Browser notifications enabled successfully!');
      sendLocalNotification('Notifications Active!', 'You will now receive desktop alerts from BEHOLD.');
    } else if (result === 'denied') {
      toast.error('Notification permission was denied. You may need to enable it in your browser settings.');
    }
  };

  const handleTestNotification = () => {
    const sent = sendLocalNotification('Test Notification', 'Hello! This is a test notification from BEHOLD.');
    if (sent) toast.success('Test notification sent successfully!');
    else toast.error('Failed to send test notification. Make sure permissions are granted.');
  };

  const downloadCertificatePDF = async (session) => {
    await downloadCertPDF(session, profile, user);
  };

  const nextSession = bookedSessions.find((s) => {
    const st = String(s?.status || '').toLowerCase();
    return st !== 'completed' && st !== 'cancelled' && st !== 'refunded';
  }) || null;

  return (
    <div className="pt-0 md:pt-24 lg:pt-32 pb-0 md:pb-24 lg:pb-12 min-h-screen bg-transparent text-[#0e1111] font-sans text-left relative overflow-x-clip md:overflow-visible">
      <SEO title="My Profile & Sessions | BEHOLD." noindex={true} />
      <div className="relative z-10 max-w-7xl mx-auto px-0 md:px-4 sm:px-6 space-y-0 md:space-y-5 sm:space-y-6">
        {(isLoading || authLoading) ? (
          <>
            {/* Mobile Native Loading Skeleton */}
            <div className="block md:hidden min-h-screen bg-[#F8FAFC] p-4 space-y-4 animate-pulse">
              <div className="flex items-center justify-between pt-2">
                <div className="space-y-1">
                  <div className="h-3 w-24 bg-slate-200 rounded" />
                  <div className="h-6 w-36 bg-slate-200 rounded-md" />
                </div>
                <div className="h-10 w-10 bg-slate-200 rounded-2xl" />
              </div>
              <div className="h-11 bg-white rounded-2xl border border-slate-200" />
              <div className="flex gap-3 overflow-x-hidden pt-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex flex-col items-center gap-1.5 shrink-0">
                    <div className="h-14 w-14 rounded-2xl bg-white border border-slate-200" />
                    <div className="h-2.5 w-10 bg-slate-200 rounded" />
                  </div>
                ))}
              </div>
              <div className="space-y-3 pt-2">
                {[1, 2].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-white border border-slate-200" />
                ))}
              </div>
            </div>

            {/* Desktop Skeleton */}
            <div className="hidden md:block animate-pulse space-y-5 sm:space-y-6 p-4 md:p-0">
              <div className="bg-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6 border border-[#e6dfd0]">
                <div className="w-20 h-20 rounded-2xl bg-[#e6dfd0] shrink-0"></div>
                <div className="flex-1 w-full space-y-3">
                  <div className="h-6 bg-[#e6dfd0] rounded-xl w-1/3"></div>
                  <div className="h-4 bg-[#e6dfd0] rounded-xl w-1/4"></div>
                  <div className="flex gap-4 mt-4">
                    <div className="h-4 bg-[#e6dfd0] rounded-xl w-24"></div>
                    <div className="h-4 bg-[#e6dfd0] rounded-xl w-24"></div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <aside className="lg:col-span-3">
                  <div className="bg-white border border-[#e6dfd0] rounded-2xl p-3 space-y-2">
                    <div className="h-10 bg-[#e6dfd0] rounded-xl w-full"></div>
                    <div className="h-10 bg-[#e6dfd0] rounded-xl w-full"></div>
                    <div className="h-10 bg-[#e6dfd0] rounded-xl w-full"></div>
                  </div>
                </aside>
                <main className="lg:col-span-9 space-y-5">
                  <div className="h-8 bg-[#e6dfd0] rounded-xl w-1/4 mb-4"></div>
                  <div className="h-32 bg-[#e6dfd0] rounded-xl w-full"></div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="h-24 bg-[#e6dfd0] rounded-xl w-full"></div>
                    <div className="h-24 bg-[#e6dfd0] rounded-xl w-full"></div>
                  </div>
                </main>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Native Mobile App Experience (Matching CarePro PatientShell) */}
            <MobilePatientShell
              initialTab={currentSection === 'booked' ? 1 : currentSection === 'records' ? 2 : currentSection === 'details' ? 3 : 0}
              profile={profile}
              user={user}
              formData={formData}
              displayName={displayName}
              completion={completion}
              bookedSessions={bookedSessions}
              completedSessions={completedSessions}
              nextSession={nextSession}
              onOpenBooking={onOpenBooking}
              handleCancelSession={handleCancelSession}
              downloadPDFReceiptForSession={(session) => downloadPDFReceiptForSession(session, profile, user, showAlert)}
              downloadConsultationReportPDF={(session) => downloadConsultationReportPDF(session, profile, user)}
              onSubmitFeedback={handleSubmitFeedback}
              submittedFeedbackIds={submittedFeedbackIds}
              handleChange={handleChange}
              handleSave={handleSave}
              isSaving={isSaving}
              handleProfilePicUpload={handleProfilePicUpload}
              permissionState={permissionState}
              handleEnableNotifications={handleEnableNotifications}
            />

            {/* Desktop Web Layout */}
            <div className="hidden md:block">
              <div className={currentSection === 'overview' ? 'block' : 'hidden lg:block'}>
                <HeroHeader
                  profile={profile}
                  user={user}
                  displayName={displayName}
                  greeting={greeting}
                  completion={completion}
                  stats={stats}
                  handleProfilePicUpload={handleProfilePicUpload}
                />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start mt-5 sm:mt-6">
                <aside className="lg:col-span-3 lg:sticky lg:top-24 lg:self-start">
                  <SidebarNav
                    currentSection={currentSection}
                    handleSectionChange={handleSectionChange}
                    bookedSessions={bookedSessions}
                  />
                </aside>

                <main className="lg:col-span-9 min-w-0 animate-fade-scale">
                  {currentSection === 'overview' && (
                    <OverviewTab
                      nextSession={nextSession}
                      navigate={navigate}
                      handleSectionChange={handleSectionChange}
                      setSessionSubTab={setSessionSubTab}
                      stats={stats}
                      bookedSessions={bookedSessions}
                      completedSessions={completedSessions}
                      profile={profile}
                      onOpenBooking={onOpenBooking}
                      downloadPDFReceiptForSession={(session) => downloadPDFReceiptForSession(session, profile, user, showAlert)}
                    />
                  )}
                  {currentSection === 'booked' && (
                    <BookedSessionsTab
                      sessionSubTab={sessionSubTab}
                      setSessionSubTab={setSessionSubTab}
                      bookedSessions={bookedSessions}
                      completedSessions={completedSessions}
                      navigate={navigate}
                      filterChips={filterChips}
                      setSessionFilter={setSessionFilter}
                      sessionFilter={sessionFilter}
                      filteredBooked={filteredBooked}
                      showAlert={showAlert}
                      handleCancelSession={handleCancelSession}
                      downloadPDFReceiptForSession={(session) => downloadPDFReceiptForSession(session, profile, user, showAlert)}
                      downloadCertificatePDF={downloadCertificatePDF}
                      downloadConsultationReportPDF={(session) => downloadConsultationReportPDF(session, profile, user)}
                      onOpenBooking={onOpenBooking}
                      submittedFeedbackIds={submittedFeedbackIds}
                      onSubmitFeedback={handleSubmitFeedback}
                    />
                  )}
                  {currentSection === 'details' && (
                    <ProfileDetailsTab
                      completion={completion}
                      handleSave={handleSave}
                      formData={formData}
                      handleChange={handleChange}
                      errors={errors}
                      permissionState={permissionState}
                      handleEnableNotifications={handleEnableNotifications}
                      handleTestNotification={handleTestNotification}
                      handleDiscard={handleDiscard}
                      isSaving={isSaving}
                      isSaved={isSaved}
                    />
                  )}
                </main>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export const StudentProfile = UserProfile;
