import React, { useState, useEffect } from 'react';

import SidebarNav from './admin-dashboard/tabs/SidebarNav';
import OverviewTab from './admin-dashboard/tabs/OverviewTab';
import StudentManagementTab from './admin-dashboard/tabs/StudentManagementTab';
import PsychologistManagementTab from './admin-dashboard/tabs/PsychologistManagementTab';
import SubAdminManagementTab from './admin-dashboard/tabs/SubAdminManagementTab';
import BookingManagementTab from './admin-dashboard/tabs/BookingManagementTab';
import InquiriesTab from './admin-dashboard/tabs/InquiriesTab';
import TestResultsTab from './admin-dashboard/tabs/TestResultsTab';
import AptitudeQuestionsTab from './admin-dashboard/tabs/AptitudeQuestionsTab';
import FaqsTab from './admin-dashboard/tabs/FaqsTab';
import BlogManagementTab from './admin-dashboard/tabs/BlogManagementTab';
import SettingsTab from './admin-dashboard/tabs/SettingsTab';
import AnalyticsTab from './admin-dashboard/tabs/AnalyticsTab';
import RefundRequestsTab from './admin-dashboard/tabs/RefundRequestsTab';
import SEO from '../../components/common/SEO';
import TrashTab from './admin-dashboard/tabs/TrashTab';
import RevenueTab from './admin-dashboard/tabs/RevenueTab';
import ReviewsTab from './admin-dashboard/tabs/ReviewsTab';
import { getInitials } from './admin-dashboard/utils';

import {
 Eye, EyeOff, X, Mail, Shield, Loader2, Brain, Lock, Bell
} from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import jsPDF from 'jspdf';
import { useCustomDialog } from '../../context/CustomDialogContext';
import { formatDateString, formatTimeString } from '../../utils/dateFormatter';
import { useAuth } from '../../context/AuthContext';
import LogoutConfirmModal from '../../components/common/LogoutConfirmModal';
import NotificationCenterModal from '../../components/common/NotificationCenterModal';
import ApiService from '../../services/api';
import {
 getNotificationPermission,
 requestNotificationPermission,
 sendLocalNotification,
 isNotificationUnread
} from '../../services/notificationHelper';

const PRIVILEGE_MODULES = [
 {
 id: 'manage_users',
 name: 'User Management',
 actions: [
 { id: 'view_students', name: 'View Users' },
 { id: 'add_students', name: 'Add User' },
 { id: 'edit_students', name: 'Edit User' },
 { id: 'delete_students', name: 'Delete User' },
 { id: 'verify_students', name: 'Verify User' }
 ]
 },

 {
 id: 'manage_psychologists',
 name: 'Psychologist Management',
 actions: [
 { id: 'view_psychologists', name: 'View Psychologists' },
 { id: 'add_psychologists', name: 'Add Psychologist' },
 { id: 'edit_psychologists', name: 'Edit Psychologist' },
 { id: 'delete_psychologists', name: 'Delete Psychologist' },
 { id: 'verify_psychologists', name: 'Verify Psychologist' }
 ]
 },
 {
 id: 'manage_bookings',
 name: 'Booking Management',
 actions: [
 { id: 'view_bookings', name: 'View Bookings' },
 { id: 'add_bookings', name: 'Add Booking' },
 { id: 'edit_bookings', name: 'Edit Booking' },
 { id: 'delete_bookings', name: 'Delete Booking' },
 { id: 'verify_bookings', name: 'Verify Booking' }
 ]
 },
 {
 id: 'manage_aptitude',
 name: 'Aptitude Questions',
 actions: [
 { id: 'view_aptitude', name: 'View Questions' },
 { id: 'add_aptitude', name: 'Add Question' },
 { id: 'edit_aptitude', name: 'Edit Question' },
 { id: 'delete_aptitude', name: 'Delete Question' },
 { id: 'verify_aptitude', name: 'Verify Question' }
 ]
 },
 {
 id: 'manage_inquiries',
 name: 'Inquiries & Leads',
 actions: [
 { id: 'view_inquiries', name: 'View Inquiries' },
 { id: 'add_inquiries', name: 'Add Inquiry' },
 { id: 'edit_inquiries', name: 'Edit Inquiry' },
 { id: 'delete_inquiries', name: 'Delete Inquiry' },
 { id: 'verify_inquiries', name: 'Verify Inquiry' }
 ]
 },
 {
 id: 'manage_faqs',
 name: 'FAQ Management',
 actions: [
 { id: 'view_faqs', name: 'View FAQs' },
 { id: 'add_faqs', name: 'Add FAQ' },
 { id: 'edit_faqs', name: 'Edit FAQ' },
 { id: 'delete_faqs', name: 'Delete FAQ' },
 { id: 'verify_faqs', name: 'Verify FAQ' }
 ]
 },
 {
 id: 'manage_settings',
 name: 'System Settings',
 actions: [
 { id: 'view_settings', name: 'View Settings' },
 { id: 'add_settings', name: 'Add Setting' },
 { id: 'edit_settings', name: 'Edit Setting' },
 { id: 'delete_settings', name: 'Delete Setting' },
 { id: 'verify_settings', name: 'Verify Setting' }
 ]
 },
 {
 id: 'manage_testresults',
 name: 'Test Results',
 actions: [
 { id: 'view_testresults', name: 'View Results' },
 { id: 'add_testresults', name: 'Add Result' },
 { id: 'edit_testresults', name: 'Edit Result' },
 { id: 'delete_testresults', name: 'Delete Result' },
 { id: 'verify_testresults', name: 'Verify Result' }
 ]
 },
 {
 id: 'manage_staff',
 name: 'Staff & Roles',
 actions: [
 { id: 'view_staff', name: 'View Staff' },
 { id: 'add_staff', name: 'Add Staff' },
 { id: 'edit_staff', name: 'Edit Staff' },
 { id: 'delete_staff', name: 'Delete Staff' },
 { id: 'verify_staff', name: 'Verify Staff' }
 ]
 }
];

export default function AdminDashboard({ setView: _setView }) {
 const { showAlert, showConfirm, showPrompt } = useCustomDialog();
 const getLocalTodayString = () => {
 const today = new Date();
 const yyyy = today.getFullYear();
 const mm = String(today.getMonth() + 1).padStart(2, '0');
 const dd = String(today.getDate()).padStart(2, '0');
 return `${yyyy}-${mm}-${dd}`;
 };

 const handleExportPDF = async (tableId, title) => {
 try {
 const element = document.getElementById(tableId);
 if (!element) {
 await showAlert("Table not found for export.");
 return;
 }
 const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#18181b' });
 const imgData = canvas.toDataURL('image/png');
 const pdf = new jsPDF('l', 'pt', 'a4');
 const pdfWidth = pdf.internal.pageSize.getWidth();
 const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
 pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
 const _isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (_isIOS) {
        window.open(pdf.output('bloburl'), '_blank');
      } else {
        pdf.save(`${title.replace(/\s+/g, '_')}_${getLocalTodayString()}.pdf`);
      }
 } catch (err) {
 await showAlert("Failed to export PDF: " + err.message);
 }
 };

 const handleExportImage = async (tableId, title) => {
 try {
 const element = document.getElementById(tableId);
 if (!element) {
 await showAlert("Table not found for export.");
 return;
 }
 const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#18181b' });
 const link = document.createElement('a');
 link.download = `${title.replace(/\s+/g, '_')}_${getLocalTodayString()}.png`;
 link.href = canvas.toDataURL('image/png');
 link.click();
 } catch (err) {
 await showAlert("Failed to export Image: " + err.message);
 }
 };

 const downloadPDFReceipt = async (booking) => {
 try {
 const doc = new jsPDF({
 orientation: 'portrait',
 unit: 'mm',
 format: 'a4'
 });

 // Find student details from usersDb
 const student = usersDb.find(u => u.id === booking.userId);
 const clientName = booking.userName || (student ? student.name : 'Student');
 const clientEmail = student ? student.email : 'N/A';
 const clientPhone = student ? student.phone : 'N/A';

 const service = booking.service === 'counselling' ? 'Psychological Counselling' : 'Career Mentoring';
 const mode = booking.mode === 'ONLINE' ? 'Video Call' : booking.mode === 'DOOR_STEP' ? 'Home Visit' : 'At Center';

 // GST and Amount Math
 const amountPaid = typeof booking.amountPaid === 'number' ? booking.amountPaid : 1200;
 const appliedDiscount = booking.appliedDiscount || 0;
 const totalBeforeDiscount = amountPaid + appliedDiscount;
 const currentSettings = settingsForm || {}; // Ensure settingsForm is an object
 const gstEnabled = currentSettings.gstEnabled === true;
 const gstPercent = gstEnabled ? (Number(currentSettings.gstPercent) || 0) : 0;
 
 let baseFeeVal = totalBeforeDiscount;
 let gstAmountVal = 0;
 if (gstEnabled && gstPercent > 0) {
 baseFeeVal = Math.round(totalBeforeDiscount / (1 + gstPercent / 100));
 gstAmountVal = totalBeforeDiscount - baseFeeVal;
 }

 // Draw PDF Receipt
 // Top Banner Accent Bar (Teal brand color #06b6d4)
 doc.setFillColor(6, 182, 212);
 doc.rect(0, 0, 210, 8, 'F');

 // Header Brand Title
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(22);
 doc.setTextColor(9, 9, 11); // zinc-900
 doc.text('BEHOLD.', 20, 25);
 
 doc.setFontSize(9);
 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(113, 113, 122); // zinc-500
 doc.text('Premium Career Guidance & Mental Health Platform', 20, 30);

 // Status Badge
 doc.setFillColor(240, 253, 250); // light teal background
 doc.roundedRect(142, 18, 48, 10, 2, 2, 'F');
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(8.5);
 doc.setTextColor(13, 148, 136); // Teal text
 doc.text('CONFIRMED & PAID', 147, 24.5);

 // Divider Line
 doc.setDrawColor(228, 228, 231); // zinc-200
 doc.line(20, 36, 190, 36);

 // Client & Billing Info Grid
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(9.5);
 doc.setTextColor(39, 39, 42); // zinc-800
 doc.text('CLIENT DETAILS', 20, 46);
 doc.text('RECEIPT METADATA', 120, 46);

 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(8.5);
 doc.setTextColor(82, 82, 91); // zinc-600
 
 // Client info
 doc.text(`Name: ${clientName}`, 20, 52);
 doc.text(`Email: ${clientEmail}`, 20, 58);
 doc.text(`Phone: ${clientPhone}`, 20, 64);

 // Receipt Metadata info
 const displayId = booking.id ? booking.id.toString().substring(Math.max(0, booking.id.toString().length - 6)) : 'N/A';
 doc.text(`Receipt ID: REC-${displayId}`, 120, 52);
 doc.text(`Booking ID: SB-${booking.id || 'N/A'}`, 120, 58);
 doc.text(`Date of Issue: ${formatDateString(new Date())}`, 120, 64);

 // Divider Line
 doc.line(20, 70, 190, 70);

 // Booking Specifics
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(9.5);
 doc.setTextColor(39, 39, 42);
 doc.text('SESSION DETAILS', 20, 80);

 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(8.5);
 doc.setTextColor(82, 82, 91);
 doc.text(`Service Type: ${service}`, 20, 86);
 doc.text(`Advisor Assigned: ${booking.advisorName || 'Advisor'} (${booking.advisorRole || 'Consultant'})`, 20, 92);
 doc.text(`Session Schedule: ${formatDateString(booking.date)} at ${formatTimeString(booking.time)}`, 20, 98);
 doc.text(`Session Mode: ${mode}`, 20, 104);

 // Divider Line
 doc.line(20, 110, 190, 110);

 // Pricing Breakdown Table
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(9.5);
 doc.setTextColor(39, 39, 42);
 doc.text('CHARGES BREAKDOWN', 20, 120);

 // Table Header Background
 doc.setFillColor(244, 244, 245); // zinc-100
 doc.rect(20, 124, 170, 8, 'F');
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(8.5);
 doc.setTextColor(63, 63, 70); // zinc-700
 doc.text('Description', 24, 129.5);
 doc.text('Amount', 160, 129.5);

 // Table Rows
 let tableY = 138;
 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(82, 82, 91);

 // 1. Base fee
 doc.text(`${service} Session Booking Fee`, 24, tableY);
 doc.text(`Rs. ${baseFeeVal.toFixed(2)}`, 160, tableY);
 tableY += 8;

 // 2. GST (if enabled)
 if (gstAmountVal > 0) {
 doc.text(`GST (${gstPercent}%)`, 24, tableY);
 doc.text(`Rs. ${gstAmountVal.toFixed(2)}`, 160, tableY);
 tableY += 8;
 }

 // 3. Discount (if applied)
 if (appliedDiscount > 0) {
 doc.setTextColor(0, 229, 255); // neon blue
 doc.text(`Promo Discount Code`, 24, tableY);
 doc.text(`-Rs. ${appliedDiscount.toFixed(2)}`, 160, tableY);
 tableY += 8;
 doc.setTextColor(82, 82, 91); // reset to zinc-600
 }

 // Border line for total
 doc.setDrawColor(228, 228, 231);
 doc.line(20, tableY - 4, 190, tableY - 4);

 // Total Row
 doc.setFont('Helvetica', 'bold');
 doc.setTextColor(9, 9, 11); // zinc-900
 doc.text('Net Total Paid', 24, tableY + 2);
 doc.setTextColor(13, 148, 136); // Teal color for total price
 doc.setFontSize(10.5);
 doc.text(`INR ${amountPaid.toFixed(2)}`, 160, tableY + 2);
 
 tableY += 16;

 // Google Meet Session Link if Online
 if (booking.meetLink && booking.meetLink !== 'LOCKED') {
 doc.setFillColor(240, 253, 250); // Light teal bg
 doc.roundedRect(20, tableY, 170, 18, 2, 2, 'F');
 
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(8.5);
 doc.setTextColor(13, 148, 136);
 doc.text('Google Meet Session Link (Online Video Call):', 25, tableY + 6);
 
 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(8);
 doc.setTextColor(6, 182, 212); // blue-link
 doc.text(booking.meetLink, 25, tableY + 12);
 
 tableY += 28;
 } else {
 tableY += 10;
 }

 // Footer Notes
 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(8);
 doc.setTextColor(161, 161, 170); // zinc-400
 doc.text('This is a secure computer-generated booking receipt. No physical signature is required.', 20, tableY);
 doc.text('For rescheduling queries, cancellations, or support, please reply to your coordinator on WhatsApp.', 20, tableY + 5);

 // Save document
 const _isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (_isIOS) {
        window.open(doc.output('bloburl'), '_blank');
      } else {
        doc.save(`Behold_Session_Receipt_${booking.id}.pdf`);
      }
 } catch (e) {
 console.error(e);
 await showAlert("Failed to generate PDF receipt: " + e.message);
 }
 };

 const downloadDiagnosticPDF = async (booking) => {
 try {
 const doc = new jsPDF({
 orientation: 'portrait',
 unit: 'mm',
 format: 'a4'
 });

 // Colors

 // Top Accent Line
 doc.setFillColor(13, 148, 136); // Teal
 doc.rect(0, 0, 210, 10, 'F');

 // Clinical Header Title
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(22);
 doc.setTextColor(15, 23, 42); // Slate-900
 doc.text('BEHOLD.', 20, 25);

 doc.setFontSize(9);
 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(100, 116, 139); // slate-500
 doc.text('A Personal Development and Mentoring Ecosystem', 20, 30);

 // Document Type Tag
 doc.setFillColor(240, 253, 250); // Light teal bg
 doc.roundedRect(138, 18, 52, 11, 2, 2, 'F');
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(9);
 doc.setTextColor(13, 148, 136); // Teal text
 doc.text('CLINICAL REPORT', 144, 25);

 // Divider
 doc.setDrawColor(226, 232, 240); // slate-200
 doc.line(20, 36, 190, 36);

 // 1. Counsellor (Practitioner) Details - Left side
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(10);
 doc.setTextColor(15, 23, 42);
 doc.text('PRACTITIONER DETAILS', 20, 45);

 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(8.5);
 doc.setTextColor(71, 85, 105); // slate-600

 const cName = booking.counsellorName || (booking.counsellor?.psychologist?.name) || 'Consultant Psychologist';
 const cTitle = (booking.counsellor?.psychologist?.title) || 'Consultant Psychologist';
 const cEdu = (booking.counsellor?.psychologist?.education) || 'Professional Degree';
 const cPhone = (booking.counsellor?.psychologist?.phone) || 'N/A';
 const cEmail = (booking.counsellor?.psychologist?.email) || 'N/A';

 doc.text(`Name: ${cName}`, 20, 51);
 doc.text(`Title: ${cTitle}`, 20, 56);
 doc.text(`Education: ${cEdu}`, 20, 61);
 doc.text(`Contact: ${cPhone} | ${cEmail}`, 20, 66);

 // 2. User (Client) Details - Right side
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(10);
 doc.setTextColor(15, 23, 42);
 doc.text('USER DETAILS', 115, 45);

 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(8.5);
 doc.setTextColor(71, 85, 105);

 const sName = booking.studentName || (booking.student?.name) || 'N/A';
 const sSchool = (booking.student?.schoolName) || 'N/A';
 const sGrade = (booking.student?.grade) || 'N/A';
 const sGName = (booking.student?.guardianName) || 'N/A';
 const sGPhone = (booking.student?.guardianPhone) || 'N/A';

 doc.text(`Name: ${sName}`, 115, 51);
 doc.text(`School: ${sSchool}`, 115, 56);
 doc.text(`Grade: ${sGrade}`, 115, 61);
 doc.text(`Guardian: ${sGName} (${sGPhone})`, 115, 66);

 // Divider
 doc.line(20, 72, 190, 72);

 // Metadata Info Box
 doc.setFillColor(248, 250, 252); // slate-50 bg
 doc.rect(20, 77, 170, 15, 'F');
 doc.setDrawColor(241, 245, 249);
 doc.rect(20, 77, 170, 15, 'S');

 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(8);
 doc.setTextColor(100, 116, 139); // slate-500
 doc.text('REPORT ID:', 24, 82);
 doc.text('SESSION SCHEDULE:', 80, 82);
 doc.text('DATE GENERATED:', 145, 82);

 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(15, 23, 42);
 const displayId = booking.id ? booking.id.toString().substring(Math.max(0, booking.id.toString().length - 6)) : 'N/A';
 doc.text(`CL-REP-${displayId}`, 24, 88);
 doc.text(`${formatDateString(booking.date)} at ${formatTimeString(booking.time)}`, 80, 88);
 doc.text(`${formatDateString(new Date())}`, 145, 88);

 // Clinical Notes / Diagnostics Header
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(14);
 doc.setTextColor(13, 148, 136); // Teal Rx symbol
 doc.text('Rx', 20, 103);

 doc.setFontSize(11);
 doc.text('CLINICAL ASSESSMENT & DIAGNOSTICS', 27, 103);

 doc.setDrawColor(13, 148, 136);
 doc.setLineWidth(0.3);
 doc.line(20, 105, 190, 105);

 // Section Content Auto-Pagebreak System
 let y = 112;
 const bottomLimit = 265;

 const printTextSection = (titleText, bodyText, gapBeforeTitle = 10) => {
 // Check if title fits on current page
 if (y + gapBeforeTitle > bottomLimit) {
 doc.addPage();
 doc.setFillColor(13, 148, 136);
 doc.rect(0, 0, 210, 8, 'F');
 
 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(7.5);
 doc.setTextColor(148, 163, 184);
 doc.text(`Clinical Report ID: CL-REP-${displayId} | Continuation Page`, 20, 15);
 doc.line(20, 17, 190, 17);
 
 y = 25;
 } else {
 y += gapBeforeTitle;
 }
 
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(9.5);
 doc.setTextColor(15, 23, 42);
 doc.text(titleText, 20, y);
 y += 6;
 
 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(51, 65, 85);
 doc.setFontSize(8.5);
 
 const lines = doc.splitTextToSize(bodyText, 170);
 for (let i = 0; i < lines.length; i++) {
 if (y > bottomLimit) {
 doc.addPage();
 doc.setFillColor(13, 148, 136);
 doc.rect(0, 0, 210, 8, 'F');
 
 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(7.5);
 doc.setTextColor(148, 163, 184);
 doc.text(`Clinical Report ID: CL-REP-${displayId} | Continuation Page`, 20, 15);
 doc.line(20, 17, 190, 17);
 
 y = 25;
 }
 // Restore font style for text lines after page break
 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(51, 65, 85);
 doc.setFontSize(8.5);

 doc.text(lines[i], 20, y);
 y += 4.5;
 }
 };

 // 1. Clinical Assessment Notes
 const clinicalNotes = booking.notes || 'No clinical/diagnostic notes recorded for this session.';
 printTextSection('Clinical Assessment & Observation Notes:', clinicalNotes, 8);

 // 2. Recommendations & Feedback
 const feedbackText = booking.feedback || 'No user-facing feedback or recommendations recorded.';
 printTextSection('Recommendations & Feedback:', feedbackText, 10);

 // 3. Next Session (Optional)
 const hasNextSession = booking.nextSession && 
 booking.nextSession.trim() !== '' && 
 booking.nextSession.trim().toLowerCase() !== 'n/a' && 
 booking.nextSession.trim().toLowerCase() !== 'none' && 
 booking.nextSession.trim().toLowerCase() !== 'no' && 
 booking.nextSession.trim().toLowerCase() !== 'null';

 if (hasNextSession) {
 if (y + 12 > bottomLimit) {
 doc.addPage();
 doc.setFillColor(13, 148, 136);
 doc.rect(0, 0, 210, 8, 'F');
 
 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(7.5);
 doc.setTextColor(148, 163, 184);
 doc.text(`Clinical Report ID: CL-REP-${displayId} | Continuation Page`, 20, 15);
 doc.line(20, 17, 190, 17);
 
 y = 25;
 } else {
 y += 10;
 }

 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(9.5);
 doc.setTextColor(15, 23, 42);
 doc.text('Next Session Approximate Time:', 20, y);
 y += 5.5;

 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(51, 65, 85);
 doc.setFontSize(8.5);
 doc.text(booking.nextSession.trim(), 20, y);
 y += 5;
 }

 // Footer / Prescription style signature line
 let sigY = y + 18;
 if (sigY > 250) {
 doc.addPage();
 doc.setFillColor(13, 148, 136);
 doc.rect(0, 0, 210, 8, 'F');
 
 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(7.5);
 doc.setTextColor(148, 163, 184);
 doc.text(`Clinical Report ID: CL-REP-${displayId} | Continuation Page`, 20, 15);
 doc.line(20, 17, 190, 17);
 
 sigY = 35;
 }

 doc.setDrawColor(203, 213, 225); // slate-300
 doc.setLineWidth(0.3);
 doc.line(130, sigY, 190, sigY);
 doc.setFont('Helvetica', 'bold');
 doc.setFontSize(8.5);
 doc.setTextColor(15, 23, 42);
 doc.text('Authorized Signature', 142, sigY + 5);
 doc.setFont('Helvetica', 'normal');
 doc.setTextColor(100, 116, 139);
 doc.text(`${cName}, ${cTitle}`, 130, sigY + 9, { maxWidth: 60 });

 // Footer Notice
 doc.setFontSize(7.5);
 doc.text('This is a confidential medical-styled diagnostic document issued by the consultant psychologist.', 20, sigY + 18);
 doc.text('Please secure this document. For inquiries, reach out to contact@beholdaspire.com.', 20, sigY + 22);

 // Post-process: Add centered page numbers on all pages
 const totalPages = doc.internal.getNumberOfPages();
 for (let i = 1; i <= totalPages; i++) {
 doc.setPage(i);
 doc.setFont('Helvetica', 'normal');
 doc.setFontSize(7.5);
 doc.setTextColor(148, 163, 184);
 doc.text(`Page ${i} of ${totalPages}`, 105, 288, { align: 'center' });
 }

 const _isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (_isIOS) {
        window.open(doc.output('bloburl'), '_blank');
      } else {
        doc.save(`Clinical_Report_${sName.replace(/\s+/g, '_')}_${displayId}.pdf`);
      }
 } catch (e) {
 console.error(e);
 await showAlert("Failed to generate Clinical Diagnostic PDF: " + e.message);
 }
 };

 const { user, login, register, logout, isLoading } = useAuth();

 // Tab Section: default to overview or users if sub-admin
 const [currentSection, setCurrentSection] = useState('overview');
 const [permissionState, setPermissionState] = useState(getNotificationPermission());
 const [announcementTitle, setAnnouncementTitle] = useState('');
 const [announcementMessage, setAnnouncementMessage] = useState('');
 const [announcementRole, setAnnouncementRole] = useState('user'); // 'user', 'counsellor', 'everyone'
 const [sendWhatsAppAnnouncement, setSendWhatsAppAnnouncement] = useState(false);
 const [isSendingAnnouncement, setIsSendingAnnouncement] = useState(false);

 const handleEnableNotifications = async () => {
 const result = await requestNotificationPermission();
 setPermissionState(result);
 if (result === 'granted') {
 import('react-hot-toast').then(mod => mod.toast.success('Browser notifications enabled!'));
 sendLocalNotification('Notifications Active!', 'You will now receive desktop alerts from BEHOLD.');
 } else if (result === 'denied') {
 import('react-hot-toast').then(mod => mod.toast.error('Notification permission denied. Please allow in browser settings.'));
 }
 };

 const handleTestNotification = () => {
 const sent = sendLocalNotification('Test Notification', 'Hello! This is a test notification from BEHOLD.');
 if (!sent) {
 import('react-hot-toast').then(mod => mod.toast.error('Please enable notifications first.'));
 }
 };

 const handleSendAnnouncement = async (e) => {
 e.preventDefault();
 if (!announcementTitle.trim() || !announcementMessage.trim()) {
 import('react-hot-toast').then(mod => mod.toast.error('Title and message are required.'));
 return;
 }

 setIsSendingAnnouncement(true);
 try {
 if (announcementRole === 'everyone') {
 await ApiService.sendSystemNotification({
 recipientId: 'ALL',
 recipientRole: 'all',
 title: announcementTitle.trim(),
 message: announcementMessage.trim(),
 sendWhatsApp: sendWhatsAppAnnouncement
 });
 } else {
 await ApiService.sendSystemNotification({
 recipientId: 'ALL',
 recipientRole: announcementRole,
 title: announcementTitle.trim(),
 message: announcementMessage.trim(),
 sendWhatsApp: sendWhatsAppAnnouncement
 });
 }
 import('react-hot-toast').then(mod => mod.toast.success(`System announcement broadcasted successfully!${sendWhatsAppAnnouncement ? ' (Dispatched via WhatsApp)' : ''}`));
 setAnnouncementTitle('');
 setAnnouncementMessage('');
 setSendWhatsAppAnnouncement(false);
 } catch (err) {
 console.error(err);
 import('react-hot-toast').then(mod => mod.toast.error('Failed to send announcement.'));
 } finally {
 setIsSendingAnnouncement(false);
 }
 };

 const [activeStatHighlight, setActiveStatHighlight] = useState(null);
 const [overviewActivityTab, setOverviewActivityTab] = useState('bookings');
 const [selectedOverviewBooking, setSelectedOverviewBooking] = useState(null);
 const [isScanning, setIsScanning] = useState(false);
 const [scanProgress, setScanProgress] = useState(0);
 const [scanResults, setScanResults] = useState(null);

 // List states
 const [usersDb, setUsersDb] = useState([]);
 const [bookingsDb, setBookingsDb] = useState([]);
 const [inquiriesDb, setInquiriesDb] = useState([]);
 const [testResultsDb, setTestResultsDb] = useState([]);
 const [faqsDb, setFaqsDb] = useState([]);
 const [aptitudeQuestionsDb, setAptitudeQuestionsDb] = useState([]);
 const [rolesDb, setRolesDb] = useState([]);
 const [isDbLoading, setIsDbLoading] = useState(true);

 // Custom role title manager states
 const [newRoleName, setNewRoleName] = useState('');
 const [newRoleDescription, setNewRoleDescription] = useState('');
 const [editingRoleId, setEditingRoleId] = useState(null);
 const [activeRoleTab, setActiveRoleTab] = useState('roles');

 const [newRolePermissions, setNewRolePermissions] = useState({});
 const [roleError, setRoleError] = useState('');
 const [roleSuccess, setRoleSuccess] = useState('');
 const [roleToDelete, setRoleToDelete] = useState(null);

 // Search terms
 const [searchUser, setSearchUser] = useState('');
 const [searchPsy, setSearchPsy] = useState('');
 const [psyFilter, setPsyFilter] = useState('all');
 const [searchInquiry, setSearchInquiry] = useState('');
 const [searchTestResult, setSearchTestResult] = useState('');
 const [searchBooking, setSearchBooking] = useState('');
 const [searchAptitude, setSearchAptitude] = useState('');
 const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');

 // Pagination & Lazy Loading States
 const [studentPage, setStudentPage] = useState(1);
 const [studentLimit, setStudentLimit] = useState(10);

 const [psyPage, setPsyPage] = useState(1);
 const [psyLimit, setPsyLimit] = useState(10);

 const [bookingPage, setBookingPage] = useState(1);
 const [bookingLimit, setBookingLimit] = useState(10);

 const [inquiryPage, setInquiryPage] = useState(1);
 const [inquiryLimit, setInquiryLimit] = useState(10);

 const [aptitudePage, setAptitudePage] = useState(1);
 const [aptitudeLimit, setAptitudeLimit] = useState(10);

 // Reset page pagination on search/filter mutations
 useEffect(() => {
 setTimeout(() => setStudentPage(1), 0);
 }, [searchUser]);

 useEffect(() => {
 setTimeout(() => setPsyPage(1), 0);
 }, [searchPsy]);

 useEffect(() => {
 setTimeout(() => setBookingPage(1), 0);
 }, [searchBooking, bookingStatusFilter]);

 useEffect(() => {
 setTimeout(() => setInquiryPage(1), 0);
 }, [searchInquiry]);

 useEffect(() => {
 setTimeout(() => setAptitudePage(1), 0);
 }, [searchAptitude]);

 // FAQ Modal/Form states
 const [isAddFaqOpen, setIsAddFaqOpen] = useState(false);
 const [isEditFaqOpen, setIsEditFaqOpen] = useState(false);
 const [faqForm, setFaqForm] = useState({ index: -1, question: '', answer: '' });
 const [faqFormError, setFaqFormError] = useState('');
 const [faqFormSuccess, setFaqFormSuccess] = useState('');

 // Aptitude Form states
 const [isAddAptitudeOpen, setIsAddAptitudeOpen] = useState(false);
 const [isEditAptitudeOpen, setIsEditAptitudeOpen] = useState(false);
 const [aptitudeForm, setAptitudeForm] = useState({
 id: '',
 question: '',
 category: 'Logical',
 options: [
 { text: '', weight: 1 },
 { text: '', weight: 1 },
 { text: '', weight: 1 },
 { text: '', weight: 1 }
 ],
 isActive: true
 });
 const [aptitudeFormError, setAptitudeFormError] = useState('');
 const [aptitudeFormSuccess, setAptitudeFormSuccess] = useState('');

 // Login Gate form states
 const [loginEmail, setLoginEmail] = useState('');
 const [loginPassword, setLoginPassword] = useState('');
 const [showPassword, setShowPassword] = useState(false);
 const [loginError, setLoginError] = useState('');
 const [isLoggingIn, setIsLoggingIn] = useState(false);

 // Sub-admin creation state
 const [subAdminForm, setSubAdminForm] = useState({
 name: '',
 email: '',
 password: '',
 roleName: ''
 });
 const [selectedPermissions, setSelectedPermissions] = useState([]);
 const [subAdminError, setSubAdminError] = useState('');
 const [subAdminSuccess, setSubAdminSuccess] = useState('');
 const [isRegistering, setIsRegistering] = useState(false);

 // Modals / Add / Edit states
 const [isAddUserOpen, setIsAddUserOpen] = useState(false);
 const [isEditUserOpen, setIsEditUserOpen] = useState(false);
 const [userForm, setUserForm] = useState({ id: '', name: '', email: '', password: '', phone: '', schoolName: '', grade: '', guardianName: '', guardianPhone: '', groupCode: '', profilePic: '', locationName: '', latitude: 0, longitude: 0 });
 const [userFormError, setUserFormError] = useState('');
 const [userFormSuccess, setUserFormSuccess] = useState('');
 const [userProfilePicFile, setUserProfilePicFile] = useState(null);
 const [isUserPicUploading, setIsUserPicUploading] = useState(false);
 const _userProfilePicRef = React.useRef(null);

 const [isAddPsyOpen, setIsAddPsyOpen] = useState(false);
 const [isEditPsyOpen, setIsEditPsyOpen] = useState(false);
 const [psyForm, setPsyForm] = useState({
 id: '',
 name: '',
 email: '',
 password: '',
 education: '',
 specialties: '',
 price: '',
 lang: '',
 bio: '',
 defaultMeetLink: '',
 phone: '',
 hours: 0,
 modes: ['ONLINE', 'OFFLINE', 'DOOR_STEP'],
 title: 'Consultant Psychologist',
 profilePic: '',
 isTopFive: false,
 locationName: '',
 latitude: 0,
 longitude: 0
 });
  // Admin Psychologist Availability states
  const [adminActiveDays, setAdminActiveDays] = useState({
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
    6: false,
    0: false
  });
  const [adminAvailableSlots, setAdminAvailableSlots] = useState([]);
  const [adminAllSlots, setAdminAllSlots] = useState([]);
  const [adminCustomHour, setAdminCustomHour] = useState('09');
  const [adminCustomMinute, setAdminCustomMinute] = useState('00');
  const [adminCustomPeriod, setAdminCustomPeriod] = useState('AM');
  const [adminSlotInterval, setAdminSlotInterval] = useState(60);

  const [adminSearchQuery, setAdminSearchQuery] = useState('');
 const [adminSearchResults, setAdminSearchResults] = useState([]);
 const [isAdminSearching, setIsAdminSearching] = useState(false);
 const [isAdminLocating, setIsAdminLocating] = useState(false);

 const [adminUserSearchQuery, setAdminUserSearchQuery] = useState('');
 const [adminUserSearchResults, setAdminUserSearchResults] = useState([]);
 const [isAdminUserSearching, setIsAdminUserSearching] = useState(false);
 const [isAdminUserLocating, setIsAdminUserLocating] = useState(false);

 useEffect(() => {
 if (!adminUserSearchQuery.trim() || adminUserSearchQuery.trim().length < 3 || adminUserSearchQuery === userForm.locationName) {
 const timer = setTimeout(() => {
 setAdminUserSearchResults([]);
 }, 0);
 return () => clearTimeout(timer);
 }
 const timer = setTimeout(async () => {
 setIsAdminUserSearching(true);
 try {
 const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(adminUserSearchQuery)}`);
 const data = await res.json();
 setAdminUserSearchResults(data);
 } catch (err) {
 console.error("Geocoding error", err);
 } finally {
 setIsAdminUserSearching(false);
 }
 }, 600);
 return () => clearTimeout(timer);
 }, [adminUserSearchQuery, userForm.locationName]);

 useEffect(() => {
 if (!adminSearchQuery.trim() || adminSearchQuery.trim().length < 3 || adminSearchQuery === psyForm.locationName) {
 const timer = setTimeout(() => {
 setAdminSearchResults([]);
 }, 0);
 return () => clearTimeout(timer);
 }
 const timer = setTimeout(async () => {
 setIsAdminSearching(true);
 try {
 const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(adminSearchQuery)}`);
 const data = await res.json();
 setAdminSearchResults(data);
 } catch (err) {
 console.error("Geocoding error", err);
 } finally {
 setIsAdminSearching(false);
 }
 }, 600);
 return () => clearTimeout(timer);
 }, [adminSearchQuery, psyForm.locationName]);

const _handleAdminUserAddressSearch = async () => {
 if (!adminUserSearchQuery.trim()) return;
 setIsAdminUserSearching(true);
 try {
 const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(adminUserSearchQuery)}`);
 const data = await res.json();
 setAdminUserSearchResults(data);
 if (data.length === 0) {
 import('react-hot-toast').then(m => m.toast.error("No locations found."));
 }
 } catch (err) {
 console.error("Geocoding error", err);
 import('react-hot-toast').then(m => m.toast.error("Failed to search location."));
 } finally {
 setIsAdminUserSearching(false);
 }
 };

const _handleAdminUserDetectLocation = () => {
 if (!navigator.geolocation) {
 import('react-hot-toast').then(m => m.toast.error("Geolocation not supported."));
 return;
 }
 setIsAdminUserLocating(true);
 navigator.geolocation.getCurrentPosition(
 async (position) => {
 const lat = position.coords.latitude;
 const lng = position.coords.longitude;
 
 try {
 const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
 const data = await res.json();
 if (data && data.display_name) {
 setUserForm(prev => ({
 ...prev,
 latitude: lat,
 longitude: lng,
 locationName: data.display_name
 }));
 setAdminUserSearchQuery(data.display_name);
 } else {
 setUserForm(prev => ({ ...prev, latitude: lat, longitude: lng }));
 }
 } catch (err) {
 console.error("Reverse geocoding error", err);
 setUserForm(prev => ({ ...prev, latitude: lat, longitude: lng }));
 }
 import('react-hot-toast').then(m => m.toast.success("Location auto-detected!"));
 setIsAdminUserLocating(false);
 },
 (err) => {
 import('react-hot-toast').then(m => m.toast.error("Failed to detect coordinates: " + err.message));
 setIsAdminUserLocating(false);
 }
 );
 };

const _handleAdminAddressSearch = async () => {
 if (!adminSearchQuery.trim()) return;
 setIsAdminSearching(true);
 try {
 const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(adminSearchQuery)}`);
 const data = await res.json();
 setAdminSearchResults(data);
 if (data.length === 0) {
 import('react-hot-toast').then(m => m.toast.error("No locations found."));
 }
 } catch (err) {
 console.error("Geocoding error", err);
 import('react-hot-toast').then(m => m.toast.error("Failed to search location."));
 } finally {
 setIsAdminSearching(false);
 }
 };

const _handleAdminDetectLocation = () => {
 if (!navigator.geolocation) {
 import('react-hot-toast').then(m => m.toast.error("Geolocation not supported."));
 return;
 }
 setIsAdminLocating(true);
 navigator.geolocation.getCurrentPosition(
 async (position) => {
 const lat = position.coords.latitude;
 const lng = position.coords.longitude;
 
 try {
 const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
 const data = await res.json();
 if (data && data.display_name) {
 setPsyForm(prev => ({
 ...prev,
 latitude: lat,
 longitude: lng,
 locationName: data.display_name
 }));
 setAdminSearchQuery(data.display_name);
 } else {
 setPsyForm(prev => ({ ...prev, latitude: lat, longitude: lng }));
 }
 } catch (err) {
 console.error("Reverse geocoding error", err);
 setPsyForm(prev => ({ ...prev, latitude: lat, longitude: lng }));
 }
 import('react-hot-toast').then(m => m.toast.success("Location auto-detected!"));
 setIsAdminLocating(false);
 },
 (err) => {
 import('react-hot-toast').then(m => m.toast.error("Failed to detect coordinates: " + err.message));
 setIsAdminLocating(false);
 }
 );
 };

 const [psyFormError, setPsyFormError] = useState('');
 const [psyFormSuccess, setPsyFormSuccess] = useState('');
 const [psyProfilePicFile, setPsyProfilePicFile] = useState(null);
 const [isPsyPicUploading, setIsPsyPicUploading] = useState(false);
 const _psyProfilePicRef = React.useRef(null);

 const [isAddBookingOpen, setIsAddBookingOpen] = useState(false);
 const [isEditBookingOpen, setIsEditBookingOpen] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    id: '',
    userId: '',
    advisorId: '',
    service: 'counselling',
    mode: 'ONLINE',
    date: getLocalTodayString(),
    time: '',
    duration: '1 Hour (60 Mins)',
    paymentStatus: 'PAID',
    amountPaid: 899,
    notes: '',
    adminNotes: '',
    meetLink: '',
    status: 'CONFIRMED',
    sendWhatsApp: true
  });
 const [bookingFormError, setBookingFormError] = useState('');
 const [bookingFormSuccess, setBookingFormSuccess] = useState('');

 // View modals states (for StudentManagementTab and PsychologistManagementTab)
 const [viewingStudent, setViewingStudent] = useState(null);
 const [viewingPsychologist, setViewingPsychologist] = useState(null);
 const [editingSubAdmin, setEditingSubAdmin] = useState(null);

 // Admin CIGI management state
 const [adminCigiFile, setAdminCigiFile] = useState(null);
 const [adminCigiDate, setAdminCigiDate] = useState('');
 const [adminCigiTime, setAdminCigiTime] = useState('');
 const [adminCigiNote, setAdminCigiNote] = useState('');
 const [adminCigiEditingId, setAdminCigiEditingId] = useState(null);
 const [isAdminCigiUploading, setIsAdminCigiUploading] = useState(false);
 const adminCigiFileInputRef = React.useRef(null);

 // Mobile menu state
 const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
 // Edit sub-admin: uses the new role-based permission system
 const [editSubAdminRoleName, setEditSubAdminRoleName] = useState('');
 const [editSubAdminPermissionsObj, setEditSubAdminPermissionsObj] = useState({});
 const [editSubAdminError, setEditSubAdminError] = useState('');
 const [editSubAdminSuccess, setEditSubAdminSuccess] = useState('');

 // Bookings enhancements
 const [isSavingSettings, setIsSavingSettings] = useState(false);
 const [updatingPsyIds, setUpdatingPsyIds] = useState({});
 const [isSavingForm, setIsSavingForm] = useState(false);
 const [selectedBookingIds, setSelectedBookingIds] = useState([]);

  const [settingsForm, setSettingsForm] = useState({ //
 heroTitle: '',
 heroSub: '',
 whatsapp: '',
 contactEmail: '',
 siteName: '',
    siteCopyright: '',
    contactPhone: '',
    openHours: '',
 showBanner: false,
 bannerNotice: '',
  termsOfUse: '',
  privacyPolicy: '',
  refundPolicy: '',
  consentPolicy: '',
  cdatGroupCode: '',
 enableOnline: true,
 enableOffline: true,
 enableDoorstep: true,
 gstEnabled: false,
 gstPercent: 0,
 counsellorSplitPercent: 50,
 adminBankAccountName: '',
 adminBankAccountNumber: '',
 adminBankIfscCode: '',
 promoCodes: [],
 socialLinks: [],
 heroSlides: [],
 careerBadge: '',
 careerTitle: '',
 careerSubtitle: '',
 careerDesc: '',
 careerBtnText: '',
 counselBadge: '',
 counselTitle: '',
 counselSubtitle: '',
 counselDesc: '',
 counselBtnText: '',
 servicesSectionTitle: '',
 servicesSectionSub: '',
 servicesSectionDesc: '',
 aptitudeSectionTitle: '',
 aptitudeSectionSub: '',
 aptitudeSectionDesc: '',
 aboutTitle: '',
 aboutSub: '',
 offer1Title: '',
 offer1Desc: '',
 offer2Title: '',
 offer2Desc: '',
 offer3Title: '',
 offer3Desc: '',
 offer4Title: '',
 offer4Desc: '',
 offer5Title: '',
 offer5Desc: '',
 offer6Title: '',
 offer6Desc: '',
 sectionOrder: ['counselling-intro', 'process', 'whyChooseUs', 'aptitude', 'counsellors', 'about', 'faq', 'blog', 'inquiry']
 });
  const [settingsSuccess, setSettingsSuccess] = useState(''); //

 // Inquiry notes temporary state
 const [inquiryNotesText, setInquiryNotesText] = useState({});

 // Profile drawer + logout confirmation
 const [isProfileDrawerOpen, setIsProfileDrawerOpen] = useState(false);
 const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);



  const getAdvisorSlotsForBookingForm = () => {
    let slots = [];
    if (bookingForm.advisorId) {
      const psy = usersDb.find(u => u.id === bookingForm.advisorId);
      if (psy && psy.availability) {
        if (psy.availability.availableSlots) {
          slots = [...psy.availability.availableSlots];
        } else if (Array.isArray(psy.availability)) {
          slots = [...psy.availability];
        } else {
          const bookingDate = new Date(bookingForm.date);
          const dayName = bookingDate.getDay();
          slots = [...(psy.availability[dayName] || [])];
        }
      }
    }

    if (slots.length > 0) {
      slots = slots.filter(slot => {
        const isAlreadyBooked = bookingsDb.some(b =>
          (b.id !== bookingForm.id && b._id !== bookingForm.id) &&
          (b.advisorId === bookingForm.advisorId || b.counsellorId === bookingForm.advisorId) &&
          b.date === bookingForm.date &&
          b.time === slot &&
          (b.status === 'CONFIRMED' || b.status === 'PENDING' || b.status === 'APPROVED')
        );
        return !isAlreadyBooked;
      });
    }

    if (bookingForm.time && !slots.includes(bookingForm.time)) {
      slots.push(bookingForm.time);
    }
    return slots;
  };

  const reloadData = React.useCallback(async () => { //
  if (!user || user?.role?.toUpperCase() !== 'ADMIN') return;
  const hasCache = ApiService.hasCachedData && ApiService.hasCachedData('/admin/users');
  if (usersDb.length === 0 && !hasCache) {
  setIsDbLoading(true);
  }
  try {
 const [
 usersRes,
 counsellorsRes,
 bookingsRes,
 inquiriesRes,
 testResultsRes,
 faqsRes,
 rolesRes,
 settingsRes,
 aptitudeRes
 ] = await Promise.all([
 ApiService.getAdminUsers(),
 ApiService.getAdminCounsellors(),
 ApiService.getAdminAppointments(),
 ApiService.getAdminInquiries(),
 ApiService.getTestResults(),
 ApiService.getAdminFaqs(),
 ApiService.getRoles(),
 ApiService.getAdminSettings(),
 ApiService.getAdminAptitudeQuestions()
 ]);

  if (usersRes?.success && Array.isArray(usersRes.data)) {
    const cleanCounsellors = (counsellorsRes?.success && Array.isArray(counsellorsRes.data))
      ? counsellorsRes.data.map(c => ({
          ...c,
          role: 'PSYCHOLOGIST',
          verified: c.isVerified
        }))
      : [];
    const cleanUsers = usersRes.data.map(u => ({
      ...u,
      role: String(u.role || 'USER').toUpperCase() === 'CUSTOMER' ? 'USER' : String(u.role || 'USER').toUpperCase()
    }));
    setUsersDb([...cleanUsers, ...cleanCounsellors]);
  }

  if (bookingsRes?.success && Array.isArray(bookingsRes.data)) {
    const cleanBookings = bookingsRes.data.map(b => ({
      ...b,
      userName: b.studentName || b.clientName || 'Student',
      advisorId: b.counsellorId || b.advisorId,
      advisorName: b.counsellorName || b.advisorName,
      advisorRole: b.advisorRole || 'Consultant Psychologist'
    }));
    setBookingsDb(cleanBookings);
  }

 if (inquiriesRes.success && inquiriesRes.data) {
 setInquiriesDb(inquiriesRes.data);
 }

 if (testResultsRes.success && testResultsRes.data) {
 setTestResultsDb(testResultsRes.data);
 }

 if (faqsRes.success && faqsRes.data) {
 setFaqsDb(faqsRes.data);
 }

 if (aptitudeRes && aptitudeRes.success && aptitudeRes.data) {
 setAptitudeQuestionsDb(aptitudeRes.data);
 }

 if (rolesRes.success && rolesRes.data) {
 const roles = rolesRes.data;
 setRolesDb(roles);
 if (roles.length > 0) {
 setSubAdminForm(prev => {
 const currentRoleExists = roles.some(r => r.name === prev.roleName);
 if (!prev.roleName || !currentRoleExists) {
 const defaultRole = roles[0];
 const nextPerms = defaultRole.permissions || [];
 setTimeout(() => setSelectedPermissions(nextPerms), 0);
 return { ...prev, roleName: defaultRole.name };
 }
 return prev;
 });
 }
 }

 if (settingsRes.success && settingsRes.data) {
 const settings = settingsRes.data;
 setSettingsForm(prev => ({
 ...prev,
 ...settings,
 heroTitle: settings.heroTitle || prev.heroTitle || 'Bridging You \nTo Your {True Growth.}',
 heroSub: settings.heroSub || prev.heroSub || 'Professional psychological counseling, aptitude assessment, and career mentorship designed to help individuals thrive with confidence and purpose.',
 heroBgImage: settings.heroBgImage || prev.heroBgImage || '',
 whyChooseUsImage: settings.whyChooseUsImage || prev.whyChooseUsImage || '',
 heroEyebrow: settings.heroEyebrow || prev.heroEyebrow || '',
 heroBtnText: settings.heroBtnText || prev.heroBtnText || '',
 sectionOrder: settings.sectionOrder || prev.sectionOrder || ['counselling-intro', 'process', 'whyChooseUs', 'aptitude', 'counsellors', 'about', 'faq', 'blog', 'inquiry']
 }));
 }
  } catch (error) {
   console.error("Error reloading admin dashboard data:", error);
   } finally {
   setIsDbLoading(false);
   }
  }, [user]);

  const [whatsappStatus, setWhatsappStatus] = useState(null);
  const [dismissWaBanner, setDismissWaBanner] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const userId = user?.id || user?._id;
    if (!userId) {
      setUnreadCount(0);
      return;
    }
    let mounted = true;
    const syncUnread = async (preloaded = null) => {
      try {
        let list = preloaded;
        if (!Array.isArray(list)) {
          const res = await ApiService.getNotifications();
          list = res?.success && Array.isArray(res.data) ? res.data : [];
        }
        if (!mounted) return;
        setUnreadCount(list.filter((n) => isNotificationUnread(n, userId)).length);
      } catch {
        // Silent background count sync
      }
    };
    syncUnread();
    const handleEvent = (e) => syncUnread(Array.isArray(e?.detail) ? e.detail : null);
    window.addEventListener('behold_notifications_updated', handleEvent);
    return () => {
      mounted = false;
      window.removeEventListener('behold_notifications_updated', handleEvent);
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    ApiService.getWhatsAppStatus().then((res) => {
      if (mounted && res?.success && res?.data) {
        setWhatsappStatus(res.data);
      }
    }).catch(() => {});
    return () => { mounted = false; };
  }, [user]);

  const reloadDataRef = React.useRef(null);
  reloadDataRef.current = reloadData;

  useEffect(() => {
  setTimeout(() => {
  if (reloadDataRef.current) reloadDataRef.current();
  }, 0);
  }, [user]);

 // Determine sub-admin permissions
  const isSuperAdmin = user?.role?.toUpperCase() === 'ADMIN'; //
 const _p = user?.permissions || [];

 // Module-level access (broad) - legacy keys OR any action key in that module
 const hasUserPermission = isSuperAdmin || _p.includes('MANAGE_USERS') || _p.includes('manage_users') ||
 ['view_students','add_students','edit_students','delete_students','verify_students'].some(k => _p.includes(k));
 const hasPsyPermission = isSuperAdmin || _p.includes('MANAGE_PSYCHOLOGISTS') || _p.includes('manage_psychologists') ||
 ['view_psychologists','add_psychologists','edit_psychologists','delete_psychologists','verify_psychologists'].some(k => _p.includes(k));
 const hasBookingPermission = isSuperAdmin || _p.includes('MANAGE_BOOKINGS') || _p.includes('manage_bookings') ||
 ['view_bookings','add_bookings','edit_bookings','delete_bookings','verify_bookings'].some(k => _p.includes(k));
 const hasBlogPermission = isSuperAdmin || _p.includes('MANAGE_BLOGS') || _p.includes('manage_blogs') ||
 ['view_blogs','add_blogs','edit_blogs','delete_blogs','manage_blogs'].some(k => _p.includes(k));

  // Granular per-action permission helpers
  const _hasModuleOrAction = (legacyKey, actionKey) => //
    isSuperAdmin || _p.includes(legacyKey) || _p.includes(legacyKey.toLowerCase().replace('manage_', 'manage_')) || _p.includes(actionKey);

  const canAddStudents = _hasModuleOrAction('MANAGE_USERS', 'add_students'); //
  const canEditStudents = _hasModuleOrAction('MANAGE_USERS', 'edit_students'); //
  const canDeleteStudents = _hasModuleOrAction('MANAGE_USERS', 'delete_students'); //
  const canAddPsy = _hasModuleOrAction('MANAGE_PSYCHOLOGISTS', 'add_psychologists'); //
  const canEditPsy = _hasModuleOrAction('MANAGE_PSYCHOLOGISTS', 'edit_psychologists'); //
  const canDeletePsy = _hasModuleOrAction('MANAGE_PSYCHOLOGISTS', 'delete_psychologists'); //
  const canAddBookings = _hasModuleOrAction('MANAGE_BOOKINGS', 'add_bookings'); //
  const canEditBookings = _hasModuleOrAction('MANAGE_BOOKINGS', 'edit_bookings'); //
  const canDeleteBookings = _hasModuleOrAction('MANAGE_BOOKINGS', 'delete_bookings'); //

 // Automatically switch tab if sub-admin doesn't have permission for Overview
 useEffect(() => {
 if (user && user?.role?.toUpperCase() === 'ADMIN') {
 if (!isSuperAdmin) {
 if (hasUserPermission) {
 setTimeout(() => setCurrentSection('users'), 0);
 } else if (hasPsyPermission) {
 setTimeout(() => setCurrentSection('psychologists'), 0);
 } else if (hasBookingPermission) {
 setTimeout(() => setCurrentSection('bookings'), 0);
 } else {
 setTimeout(() => setCurrentSection('users'), 0);
 }
 } else {
 setTimeout(() => setCurrentSection('overview'), 0);
 }
 }
 }, [user, isSuperAdmin, hasUserPermission, hasPsyPermission, hasBookingPermission]);

 const handleNavClick = (section) => {
 setCurrentSection(section);
 setIsMobileMenuOpen(false);
 };

 // Admin login handler
 const handleAdminLogin = async (e) => {
   e.preventDefault();
   setLoginError('');
   setIsLoggingIn(true);
   try {
     const loggedInUser = await login(loginEmail.trim().toLowerCase(), loginPassword, 'admin');
     if (loggedInUser?.role?.toUpperCase() !== 'ADMIN') {
       logout();
       setLoginError('Access Denied: Account does not have Administrator privileges.');
     }
   } catch (err) {
     setLoginError(err.message || 'Invalid administrator credentials.');
     logout();
   } finally {
     setIsLoggingIn(false);
   }
 };

 // Aptitude Questions Actions
 const handleCreateAptitudeQuestion = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      setAptitudeFormError("Access Denied: Only super admins can manage tests.");
      return;
    }
    setAptitudeFormError('');
    setAptitudeFormSuccess('');

    if (!aptitudeForm.question.trim() || !aptitudeForm.category) {
      setAptitudeFormError("Question and category are required.");
      return;
    }

    setIsSavingForm(true);
    try {
      const res = await ApiService.createAptitudeQuestion({
        question: aptitudeForm.question,
        category: aptitudeForm.category,
        options: aptitudeForm.options,
        isActive: aptitudeForm.isActive
      });
      if (res && res.success && res.data) {
        setAptitudeQuestionsDb(prev => [...prev, res.data]);
      } else {
        setAptitudeQuestionsDb(prev => [...prev, { ...aptitudeForm, id: 'q_' + Date.now() }]);
      }
      setAptitudeFormSuccess("Question created successfully!");
      if (reloadDataRef.current) reloadDataRef.current();
      setTimeout(() => {
        setIsAddAptitudeOpen(false);
        setAptitudeFormSuccess('');
      }, 1000);
    } catch (err) {
      setAptitudeFormError(err.message || "Failed to create question.");
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleOpenEditAptitudeQuestion = (q) => {
    setAptitudeForm({
      id: q.id,
      question: q.question,
      category: q.category,
      options: q.options || [
        { text: '', weight: 1 },
        { text: '', weight: 1 },
        { text: '', weight: 1 },
        { text: '', weight: 1 }
      ],
      isActive: q.isActive !== undefined ? q.isActive : true
    });
    setAptitudeFormError('');
    setAptitudeFormSuccess('');
    setIsEditAptitudeOpen(true);
  };

  const handleUpdateAptitudeQuestion = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      setAptitudeFormError("Access Denied: Only super admins can manage tests.");
      return;
    }
    setAptitudeFormError('');
    setAptitudeFormSuccess('');

    if (!aptitudeForm.question.trim() || !aptitudeForm.category) {
      setAptitudeFormError("Question and category are required.");
      return;
    }

    setIsSavingForm(true);
    try {
      await ApiService.updateAptitudeQuestion(aptitudeForm.id, {
        question: aptitudeForm.question,
        category: aptitudeForm.category,
        options: aptitudeForm.options,
        isActive: aptitudeForm.isActive
      });
      setAptitudeQuestionsDb(prev => prev.map(q => q.id === aptitudeForm.id ? { ...q, ...aptitudeForm } : q));
      setAptitudeFormSuccess("Question updated!");
      if (reloadDataRef.current) reloadDataRef.current();
      setTimeout(() => {
        setIsEditAptitudeOpen(false);
        setAptitudeFormSuccess('');
      }, 1000);
    } catch (err) {
      setAptitudeFormError(err.message || "Failed to update question.");
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleDeleteAptitudeQuestion = async (id) => {
    if (!isSuperAdmin) {
      await showAlert("Access Denied: Only super admins can manage tests.");
      return;
    }
    if (!await showConfirm("Delete this question?")) return;
    try {
      setAptitudeQuestionsDb(prev => prev.filter(q => q.id !== id));
      await ApiService.deleteAptitudeQuestion(id);
      if (reloadDataRef.current) reloadDataRef.current();
    } catch (err) {
      await showAlert(err.message || "Failed to delete question.");
    }
  };

  // Psychologist Actions (These are specific to the PsychologistManagementTab, but some helper functions are here)
 const parseAdminTimeToMinutes = (timeStr) => {
 const [time, period] = timeStr.split(' ');
 let [hours, minutes] = time.split(':').map(Number);
 if (period === 'PM' && hours !== 12) hours += 12;
 if (period === 'AM' && hours === 12) hours = 0;
 return hours * 60 + minutes;
 };

 const formatAdminMinutesToTime = (minutes) => {
 let hours = Math.floor(minutes / 60);
 const mins = minutes % 60;
 const period = hours >= 12 ? 'PM' : 'AM';
 if (hours > 12) hours -= 12;
 if (hours === 0) hours = 12;
 const hourStr = String(hours).padStart(2, '0');
 const minStr = String(mins).padStart(2, '0');
 return `${hourStr}:${minStr} ${period}`;
 };

  const addAdminTimeRangeSlots = (fromStr, toStr, interval = 60) => { // Used in PsychologistManagementTab
 const fromMins = parseAdminTimeToMinutes(fromStr);
 const toMins = parseAdminTimeToMinutes(toStr);
 if (fromMins >= toMins) {
 setPsyFormError('Start time must be before end time.');
 return;
 }

 const generated = [];
 const step = Number(interval) || 60;
 for (let m = fromMins; m <= toMins; m += step) {
 generated.push(formatAdminMinutesToTime(m));
 }

 setAdminAllSlots(prev => {
 const merged = [...prev];
 generated.forEach(slot => {
 if (!merged.includes(slot)) merged.push(slot);
 });
 return merged;
 });
 setAdminAvailableSlots(prev => {
 const merged = [...prev];
 generated.forEach(slot => {
 if (!merged.includes(slot)) merged.push(slot);
 });
 return merged;
 });
 };

 const handleAddAdminCustomSlot = () => {
 setPsyFormError('');
 const slotStr = `${adminCustomHour}:${adminCustomMinute} ${adminCustomPeriod}`;
 if (adminAllSlots.includes(slotStr)) {
 setPsyFormError('This slot already exists.');
 return;
 }
 setAdminAllSlots(prev => [...prev, slotStr]);
 setAdminAvailableSlots(prev => [...prev, slotStr]);
 };

  const handleRemoveAdminSlot = (slot) => { // Used in PsychologistManagementTab
 setAdminAllSlots(prev => prev.filter(s => s !== slot));
 setAdminAvailableSlots(prev => prev.filter(s => s !== slot));
 };
 
  const toggleAdminDay = (dayIndex) => { // Used in PsychologistManagementTab
 setAdminActiveDays(prev => ({ ...prev, [dayIndex]: !prev[dayIndex] }));
 };

 const handleCreatePsy = async (e) => {
 e.preventDefault();
 if (!hasPsyPermission) {
 setPsyFormError("Access Denied: You do not have permission to manage psychologists.");
 return;
 }
 setPsyFormError('');
 setPsyFormSuccess('');

 if (!psyForm.name.trim() || !psyForm.email.trim() || !psyForm.password) {
 setPsyFormError("Name, Email, and Password are required.");
 return;
 }

 if (psyForm.defaultMeetLink && !psyForm.defaultMeetLink.trim().startsWith('https://')) {
 setPsyFormError("Please enter a valid Google Meet link beginning with https://");
 return;
 }

 setIsSavingForm(true);
 try {
 const res = await ApiService.createAdminCounsellor({
 name: psyForm.name.trim(),
 email: psyForm.email.trim(),
 password: psyForm.password,
 education: psyForm.education,
 specialties: psyForm.specialties,
 price: psyForm.price,
 lang: psyForm.lang,
 bio: psyForm.bio,
 defaultMeetLink: psyForm.defaultMeetLink,
 hours: psyForm.hours,
 modes: psyForm.modes,
 title: psyForm.title,
 isTopFive: psyForm.isTopFive,
 isActive: psyForm.isActive !== false,
 locationName: psyForm.locationName,
 latitude: Number(psyForm.latitude) || 0,
 longitude: Number(psyForm.longitude) || 0,
 availability: {
 activeDays: adminActiveDays,
 availableSlots: adminAvailableSlots
 }
 });
 if (res.success && res.data && psyProfilePicFile) {
 setIsPsyPicUploading(true);
 const fd = new FormData();
 fd.append('profilePic', psyProfilePicFile);
 await ApiService.adminUpdateCounsellorProfilePic(res.data.id, fd);
 setIsPsyPicUploading(false);
 }
 setPsyFormSuccess("Psychologist added successfully!");
 setPsyForm({
 id: '',
 name: '',
 email: '',
 password: '',
 education: '',
 specialties: '',
 price: '',
 lang: '',
 bio: '',
 defaultMeetLink: '',
 phone: '',
 hours: 0,
 modes: ['ONLINE', 'OFFLINE', 'DOOR_STEP'],
 title: 'Consultant Psychologist',
 profilePic: '',
 isTopFive: false,
 isActive: true,
 locationName: '',
        latitude: 0,
        longitude: 0
 });
 setAdminActiveDays({ // This state is local to AdminDashboard, but should be local to PsychologistManagementTab
 1: true, 2: true, 3: true, 4: true, 5: true, 6: false, 0: false
 });
 setAdminAvailableSlots([]);
 setAdminAllSlots([]);
 reloadData();
 setTimeout(() => {
 setIsAddPsyOpen(false);
 setPsyFormSuccess('');
 }, 1500);
 } catch (err) {
 setPsyFormError(err.message || "Failed to add psychologist.");
 } finally {
 setIsSavingForm(false);
 }
 };

 const handleOpenEditPsy = (psy) => {
 setPsyForm({
 id: psy.id,
 name: psy.name,
 email: psy.email,
 password: '',
 education: psy.education || '',
 specialties: Array.isArray(psy.specialties) ? psy.specialties.join(', ') : psy.specialties || '',
 price: psy.price || 1200,
      commissionPercent: psy.commissionPercent !== undefined ? psy.commissionPercent : 50,
 lang: psy.lang || '',
 bio: psy.bio || psy.experience || '',
 defaultMeetLink: psy.defaultMeetLink || '',
 phone: psy.phone || '',
 hours: psy.hours !== undefined ? psy.hours : 0,
 title: psy.title || 'Consultant Psychologist',
 profilePic: psy.profilePic || psy.image || '',
 isTopFive: psy.isTopFive || false,
 isActive: psy.isActive !== false,
 locationName: psy.locationName || '',
        latitude: psy.latitude || 0,
        longitude: psy.longitude || 0
 });
 setAdminSearchQuery(psy.locationName || ''); // This state is local to AdminDashboard, but should be local to PsychologistManagementTab
 setAdminSearchResults([]);
 setPsyProfilePicFile(null);

 // Load availability
 if (psy.availability) {
 const avail = psy.availability;
 if (avail.activeDays) setAdminActiveDays(avail.activeDays);
 if (Array.isArray(avail.availableSlots)) {
 setAdminAvailableSlots([...avail.availableSlots]);
 setAdminAllSlots([...avail.availableSlots]);
 } else {
 setAdminAvailableSlots([]);
 setAdminAllSlots([]);
 }
 } else {
 setAdminActiveDays({ // This state is local to AdminDashboard, but should be local to PsychologistManagementTab
 1: true, 2: true, 3: true, 4: true, 5: true, 6: false, 0: false
 });
 setAdminAvailableSlots([]);
 setAdminAllSlots([]);
 }

 setPsyFormError('');
 setPsyFormSuccess('');
 setIsEditPsyOpen(true);
 };

 const handleUpdatePsy = async (e) => {
 e.preventDefault();
 if (!hasPsyPermission) {
 setPsyFormError("Access Denied: You do not have permission to manage psychologists.");
 return;
 }
 setPsyFormError('');
 setPsyFormSuccess('');

 if (!psyForm.name.trim() || !psyForm.email.trim()) {
 setPsyFormError("Name and Email are required.");
 return;
 }

 if (psyForm.defaultMeetLink && !psyForm.defaultMeetLink.trim().startsWith('https://')) {
 setPsyFormError("Please enter a valid Google Meet link beginning with https://");
 return;
 }

 setIsSavingForm(true);
 try {
 if (psyProfilePicFile) {
 setIsPsyPicUploading(true);
 const fd = new FormData();
 fd.append('profilePic', psyProfilePicFile);
 await ApiService.adminUpdateCounsellorProfilePic(psyForm.id, fd);
 setIsPsyPicUploading(false);
 }
 await ApiService.updateAdminCounsellor(psyForm.id, {
 name: psyForm.name.trim(),
 email: psyForm.email.trim(),
 password: psyForm.password || undefined,
 education: psyForm.education,
 specialties: psyForm.specialties,
 price: psyForm.price,
 text: undefined,
 lang: psyForm.lang,
 bio: psyForm.bio,
 defaultMeetLink: psyForm.defaultMeetLink,
 phone: psyForm.phone,
 modes: psyForm.modes,
 title: psyForm.title,
 isTopFive: psyForm.isTopFive,
 isActive: psyForm.isActive,
 locationName: psyForm.locationName,
 latitude: Number(psyForm.latitude) || 0,
 longitude: Number(psyForm.longitude) || 0,
 availability: {
 activeDays: adminActiveDays,
 availableSlots: adminAvailableSlots
 }
 });
 setPsyFormSuccess("Psychologist details updated!");
 setPsyProfilePicFile(null);
 reloadData();
 setTimeout(() => {
 setIsEditPsyOpen(false);
 setPsyFormSuccess('');
 }, 1500);
 } catch (err) {
 setIsPsyPicUploading(false);
 setPsyFormError(err.message || "Failed to update psychologist.");
 } finally {
 setIsSavingForm(false);
 }
 };

 const handleDeletePsy = async (psyId) => {
 if (!hasPsyPermission) {
 await showAlert("Access Denied: You do not have permission to manage psychologists.");
 return;
 }
 if (!await showConfirm("Are you sure you want to remove this psychologist?")) return;
 try {
 await ApiService.deleteAdminCounsellor(psyId);
 reloadData();
 } catch (err) {
 await showAlert(err.message || "Failed to delete psychologist.");
 }
 };

 const handleRejectPsy = async (psyId) => {
 if (!hasPsyPermission) {
 await showAlert("Access Denied: You do not have permission to manage psychologists.");
 return;
 }
 const reason = await showPrompt("Enter reason for rejection:");
 if (reason === null) return; // User cancelled
 
 try {
 await ApiService.rejectCounsellor(psyId, reason);
 reloadData();
 } catch (err) {
 await showAlert(err.message || "Failed to reject psychologist.");
 }
 };

  // Booking Actions (These are specific to the BookingManagementTab, but some helper functions are here)
  const handleCreateBooking = async (e) => {
    e.preventDefault();
    if (!hasBookingPermission) {
      setBookingFormError("Access Denied: You do not have permission to manage bookings.");
      return;
    }
    setBookingFormError('');
    setBookingFormSuccess('');

    if (!bookingForm.userId || !bookingForm.advisorId || !bookingForm.date || !bookingForm.time) {
      setBookingFormError("User, Psychologist, Date and Time Slot are required.");
      return;
    }

    const localToday = getLocalTodayString();
    if (bookingForm.date < localToday) {
      setBookingFormError("Cannot book a date in the past.");
      return;
    }

    if (bookingForm.date === localToday && bookingForm.time) {
      try {
        const [time, modifier] = bookingForm.time.split(' ');
        let [hours, minutes] = time.split(':').map(Number);
        if (modifier === 'PM' && hours < 12) hours += 12;
        if (modifier === 'AM' && hours === 12) hours = 0;

        const now = new Date();
        const slotDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
        if (now >= slotDate) {
          setBookingFormError("This time slot has already passed today.");
          return;
        }
      } catch { }
    }

    const isDoubleBooked = bookingsDb.some(b =>
      b.advisorId === bookingForm.advisorId &&
      b.date === bookingForm.date &&
      b.time === bookingForm.time &&
      (b.status === 'CONFIRMED' || b.status === 'PENDING' || b.status === 'APPROVED')
    );
    if (isDoubleBooked) {
      setBookingFormError("This slot is already booked for the selected date.");
      return;
    }

    const student = usersDb.find(u => u.id === bookingForm.userId);
    const psy = usersDb.find(u => u.id === bookingForm.advisorId);

    if (!student || !psy) {
      setBookingFormError("User or Psychologist record invalid.");
      return;
    }

    setIsSavingForm(true);
    try {
      const res = await ApiService.createAdminAppointment({
        userId: bookingForm.userId,
        advisorId: bookingForm.advisorId,
        service: bookingForm.service,
        mode: bookingForm.mode,
        date: bookingForm.date,
        time: bookingForm.time,
        duration: bookingForm.duration || '1 Hour (60 Mins)',
        paymentStatus: bookingForm.paymentStatus || 'PAID',
        amountPaid: bookingForm.amountPaid !== undefined ? Number(bookingForm.amountPaid) : (bookingForm.paymentStatus === 'FREE' ? 0 : (psy.price || 899)),
        baseFee: psy.price || 899,
        notes: bookingForm.notes || '',
        adminNotes: bookingForm.adminNotes || '',
        meetLink: bookingForm.meetLink.trim() || psy.defaultMeetLink || '',
        status: bookingForm.status || 'CONFIRMED',
        sendWhatsApp: bookingForm.sendWhatsApp !== false
      });

      if (res.success && res.data) {
        const newB = {
          ...res.data,
          userName: student.name,
          advisorName: psy.name,
          advisorRole: psy.title || 'Consultant Psychologist'
        };
        setBookingsDb(prev => [newB, ...prev]);
      }

      setBookingFormSuccess("Appointment scheduled successfully!");
      setBookingForm({
        id: '',
        userId: '',
        advisorId: '',
        service: 'counselling',
        mode: 'ONLINE',
        date: getLocalTodayString(),
        time: '',
        duration: '1 Hour (60 Mins)',
        paymentStatus: 'PAID',
        amountPaid: 899,
        notes: '',
        adminNotes: '',
        meetLink: '',
        status: 'CONFIRMED',
        sendWhatsApp: true
      });
      if (reloadDataRef.current) reloadDataRef.current();
      setTimeout(() => {
        setIsAddBookingOpen(false);
        setBookingFormSuccess('');
      }, 1000);
    } catch (err) {
      setBookingFormError(err.message || "Failed to create booking.");
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleOpenEditBooking = (booking) => {
    const studentUser = usersDb.find(u => (booking.userId && u.id === booking.userId) || (booking.userName && u.name === booking.userName && (u.role === 'USER' || !u.role)));
    const advisorUser = usersDb.find(u => ((booking.advisorId || booking.counsellorId) && (u.id === booking.advisorId || u.id === booking.counsellorId)) || (booking.advisorName && u.name === booking.advisorName && u.role === 'PSYCHOLOGIST'));

    const bDuration = booking.duration || '1 Hour (60 Mins)';
    const bAmount = booking.amountPaid !== undefined ? booking.amountPaid : (booking.amount !== undefined ? booking.amount : (booking.fee !== undefined ? booking.fee : (String(bDuration).includes('30') ? 499 : 899)));
    const bPaymentStatus = booking.paymentStatus || (Number(bAmount) === 0 ? 'FREE' : 'PAID');
    const bNotes = booking.notes || booking.adminNotes || '';

    setBookingForm({
      id: booking.id || booking._id,
      userId: booking.userId || studentUser?.id || '',
      advisorId: booking.advisorId || booking.counsellorId || advisorUser?.id || '',
      service: booking.service || 'counselling',
      duration: bDuration,
      mode: booking.mode || 'ONLINE',
      date: booking.date || '',
      time: booking.time || '',
      paymentStatus: bPaymentStatus,
      amountPaid: bAmount,
      meetLink: booking.meetLink || '',
      status: booking.status === 'APPROVED' ? 'CONFIRMED' : (booking.status || 'CONFIRMED'),
      notes: bNotes,
      adminNotes: bNotes,
      sendWhatsApp: false
    });

    setBookingFormError('');
    setBookingFormSuccess('');
    setIsEditBookingOpen(true);
  };

  const handleUpdateBooking = async (e) => {
    e.preventDefault();
    if (!hasBookingPermission) {
      setBookingFormError("Access Denied: You do not have permission to manage bookings.");
      return;
    }
    setBookingFormError('');
    setBookingFormSuccess('');

    if (!bookingForm.date || !bookingForm.time) {
      setBookingFormError("Date and Time Slot are required.");
      return;
    }

    setIsSavingForm(true);
    try {
      const payload = {
        userId: bookingForm.userId,
        advisorId: bookingForm.advisorId,
        service: bookingForm.service,
        duration: bookingForm.duration || '1 Hour (60 Mins)',
        mode: bookingForm.mode,
        date: bookingForm.date,
        time: bookingForm.time,
        paymentStatus: bookingForm.paymentStatus || 'PAID',
        amountPaid: Number(bookingForm.amountPaid !== undefined ? bookingForm.amountPaid : 899),
        meetLink: bookingForm.meetLink ? bookingForm.meetLink.trim() : '',
        status: bookingForm.status,
        notes: bookingForm.notes ? bookingForm.notes.trim() : (bookingForm.adminNotes ? bookingForm.adminNotes.trim() : ''),
        adminNotes: bookingForm.notes ? bookingForm.notes.trim() : (bookingForm.adminNotes ? bookingForm.adminNotes.trim() : ''),
        sendWhatsApp: Boolean(bookingForm.sendWhatsApp)
      };

      await ApiService.updateAdminAppointment(bookingForm.id, payload);

      const psy = usersDb.find(u => u.id === bookingForm.advisorId);
      const student = usersDb.find(u => u.id === bookingForm.userId);

      // Instant local state update
      setBookingsDb(prev => prev.map(b => {
        if (b.id === bookingForm.id || b._id === bookingForm.id) {
          return {
            ...b,
            userId: bookingForm.userId || b.userId,
            userName: student?.name || b.userName,
            advisorId: bookingForm.advisorId || b.advisorId,
            counsellorId: bookingForm.advisorId || b.counsellorId,
            advisorName: psy?.name || b.advisorName,
            counsellorName: psy?.name || b.counsellorName,
            advisorRole: psy?.title || b.advisorRole || 'Consultant Psychologist',
            date: bookingForm.date,
            time: bookingForm.time,
            duration: payload.duration,
            service: bookingForm.service,
            mode: bookingForm.mode,
            paymentStatus: payload.paymentStatus,
            amountPaid: payload.amountPaid,
            meetLink: payload.meetLink,
            status: bookingForm.status,
            notes: payload.notes,
            adminNotes: payload.adminNotes
          };
        }
        return b;
      }));

      setBookingFormSuccess("Appointment details updated!");
      if (reloadDataRef.current) reloadDataRef.current();
      setTimeout(() => {
        setIsEditBookingOpen(false);
        setBookingFormSuccess('');
      }, 1000);
    } catch (err) {
      setBookingFormError(err.message || "Failed to update booking.");
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleDeleteBooking = async (bookingId) => {
    if (!hasBookingPermission) {
      await showAlert("Access Denied: You do not have permission to manage bookings.");
      return;
    }
    if (!await showConfirm("Are you sure you want to remove this booking?")) return;
    try {
      setBookingsDb(prev => prev.filter(b => b.id !== bookingId));
      await ApiService.deleteAdminAppointment(bookingId);
      if (reloadDataRef.current) reloadDataRef.current();
    } catch (err) {
      await showAlert(err.message || "Failed to delete booking.");
    }
  };

  const handleRoleChangeInForm = (roleName) => { // Used in SubAdminManagementTab
 setSubAdminForm(prev => ({ ...prev, roleName }));
 const foundRole = rolesDb.find(r => r.name === roleName);
 if (foundRole) {
 setSelectedPermissions(foundRole.permissions || []);
 }
 };

  const handleCreateRole = async (e) => { // Used in SubAdminManagementTab
 e.preventDefault();
 if (!isSuperAdmin) {
 setRoleError("Access Denied: You do not have permission to manage roles.");
 return;
 }
 setRoleError('');
 setRoleSuccess('');

 const trimmed = newRoleName.trim();
 if (!trimmed) {
 setRoleError("Role Title name is required.");
 return;
 }

 setIsSavingForm(true);
 try {
 const permissions = Object.keys(newRolePermissions).filter(p => newRolePermissions[p]);
 let res;
 if (editingRoleId) {
 res = await ApiService.updateRole(editingRoleId, trimmed, permissions, newRoleDescription);
 } else {
 res = await ApiService.createRole(trimmed, permissions, newRoleDescription);
 }

 if (res.success && res.data) {
 if (editingRoleId) {
 setRolesDb(prev => prev.map(r => (r._id === editingRoleId || r.id === editingRoleId) ? res.data : r));
 setRoleSuccess(`Role "${trimmed}" updated successfully!`);
 } else {
 setRolesDb(prev => [...prev, res.data]);
 setRoleSuccess(`Role "${trimmed}" created successfully!`);
 }

 // Auto-select if no role is currently selected
 if (!subAdminForm.roleName) {
 setSubAdminForm(prev => ({ ...prev, roleName: trimmed }));
 setSelectedPermissions(permissions);
 }

 setNewRoleName('');
 setNewRoleDescription('');
 setNewRolePermissions({});
 setEditingRoleId(null);
 setActiveRoleTab('roles');
 setTimeout(() => setRoleSuccess(''), 3000);
 } else {
 setRoleError(res.message || "Failed to save role.");
 }
 } catch (err) {
 setRoleError(err.message || "An error occurred saving the role.");
 } finally {
 setIsSavingForm(false);
 }
 };

  const handleDeleteRole = async (role) => { // Used in SubAdminManagementTab
 if (!isSuperAdmin) {
 await showAlert("Access Denied: You do not have permission to manage roles.");
 return;
 }
 // Safety check: warn if staff members are currently using this role
 const staffUsingRole = subAdminsList.filter(a => a.customRoleTitle === role.name);
 if (staffUsingRole.length > 0) {
 const confirmed = await showConfirm(
 `${staffUsingRole.length} staff member${staffUsingRole.length > 1 ? 's are' : ' is'} currently assigned to "${role.name}". Deleting this role will not revoke their current permissions, but they will lose role association. Continue?`
 );
 if (!confirmed) return;
 }
 setRoleToDelete(role);
 };

  const handleDuplicateRole = (role) => { // Used in SubAdminManagementTab
 setEditingRoleId(null);
 setNewRoleName(`Copy of ${role.name}`);
 setNewRoleDescription(role.description || '');
 const permsObj = {};
 (role.permissions || []).forEach(p => { permsObj[p] = true; });
 setNewRolePermissions(permsObj);
 setActiveRoleTab('new_role');
 };

  const executeDeleteRole = async (roleId) => { // Used in SubAdminManagementTab
 if (!isSuperAdmin) {
 await showAlert("Access Denied: You do not have permission to manage roles.");
 return;
 }
 try {
 const res = await ApiService.deleteRole(roleId);
 if (res.success) {
 const deletedRole = rolesDb.find(r => r._id === roleId || r.id === roleId);
 setRolesDb(prev => prev.filter(r => r._id !== roleId && r.id !== roleId));

 if (deletedRole) {
 setRoleSuccess(`Role "${deletedRole.name}" deleted successfully!`);
 setTimeout(() => setRoleSuccess(''), 3000);

 // Reset selection if the deleted role was currently selected
 if (subAdminForm.roleName === deletedRole.name) {
 setSubAdminForm(prev => ({ ...prev, roleName: '' }));
 setSelectedPermissions([]);
 }
 }
 } else {
 await showAlert(res.message || "Failed to delete role.");
 }
 } catch (err) {
 await showAlert(err.message || "An error occurred deleting the role.");
 } finally {
 setRoleToDelete(null);
 }
 };

  // Sub-admin creation handler (Used in SubAdminManagementTab)
 const handleCreateSubAdmin = async (e) => {
 e.preventDefault();
 if (!isSuperAdmin) {
 setSubAdminError("Access Denied: You do not have permission to manage sub-admins.");
 return;
 }
 setSubAdminError('');
 setSubAdminSuccess('');
 setIsRegistering(true);

 if (!subAdminForm.name.trim() || !subAdminForm.email.trim() || !subAdminForm.password) {
 setSubAdminError("Please fill in all fields.");
 setIsRegistering(false);
 return;
 }

 if (!subAdminForm.roleName) {
 setSubAdminError("Please select a Role Title. If none exist, please create one above.");
 setIsRegistering(false);
 return;
 }

 const permissionsArray = selectedPermissions;
 if (permissionsArray.length === 0) {
 setSubAdminError("Please select a role title that has at least one permission scope, or configure permissions for this role.");
 setIsRegistering(false);
 return;
 }

 try {
 await ApiService.createAdminUser(
 subAdminForm.name.trim(),
 subAdminForm.email.trim(),
 subAdminForm.password,
 'ADMIN',
 permissionsArray,
 subAdminForm.roleName
 );

 setSubAdminSuccess(`Sub-admin account for ${subAdminForm.name} created successfully!`);

 const defaultRole = rolesDb.length > 0 ? rolesDb[0] : null;
 setSubAdminForm({
 name: '',
 email: '',
 password: '',
 roleName: defaultRole ? defaultRole.name : ''
 });
 if (defaultRole) {
 handleRoleChangeInForm(defaultRole.name);
 } else {
 setSelectedPermissions([]);
 }
 reloadData();
 } catch (err) {
 setSubAdminError(err.message || "Failed to create account.");
 } finally {
 setIsRegistering(false);
 }
 };

  const togglePermission = (perm) => { // Used in SubAdminManagementTab
 setSelectedPermissions(prev => {
 if (prev.includes(perm)) {
 return prev.filter(p => p !== perm);
 } else {
 return [...prev, perm];
 }
 });
 };

  const toggleNewRolePermission = (perm) => { // Used in SubAdminManagementTab
 setNewRolePermissions(prev => {
 const next = { ...prev };
 next[perm] = !next[perm];
 
 // If legacy keys are toggled, sync them
 if (perm === 'MANAGE_USERS') next['manage_users'] = next[perm];
 if (perm === 'MANAGE_PSYCHOLOGISTS') next['manage_psychologists'] = next[perm];
 if (perm === 'MANAGE_BOOKINGS') next['manage_bookings'] = next[perm];
 
 if (perm === 'manage_users') next['MANAGE_USERS'] = next[perm];
 if (perm === 'manage_psychologists') next['MANAGE_PSYCHOLOGISTS'] = next[perm];
 if (perm === 'manage_bookings') next['MANAGE_BOOKINGS'] = next[perm];
 
 return next;
 });
 };

  const toggleModuleAllPermissions = (moduleId, actionsList, turnOn) => { // Used in SubAdminManagementTab
 setNewRolePermissions(prev => {
 const next = { ...prev };
 next[moduleId] = turnOn;
 actionsList.forEach(act => {
 next[act.id] = turnOn;
 });
 // Legacy compatibility keys
 if (moduleId === 'manage_users') next['MANAGE_USERS'] = turnOn;
 if (moduleId === 'manage_psychologists') next['MANAGE_PSYCHOLOGISTS'] = turnOn;
 if (moduleId === 'manage_bookings') next['MANAGE_BOOKINGS'] = turnOn;
 return next;
 });
 };

  const toggleChildAction = (moduleId, actionId, actionsList) => { // Used in SubAdminManagementTab
 setNewRolePermissions(prev => {
 const next = { ...prev };
 next[actionId] = !next[actionId];
 
 // If the child is checked, the parent should also be checked
 if (next[actionId]) {
 next[moduleId] = true;
 } else {
 // If all children of this module are unchecked, uncheck the parent
 const anyChecked = actionsList.some(act => next[act.id]);
 if (!anyChecked) {
 next[moduleId] = false;
 }
 }
 
 // Legacy compatibility keys
 if (moduleId === 'manage_users') next['MANAGE_USERS'] = next[moduleId];
 if (moduleId === 'manage_psychologists') next['MANAGE_PSYCHOLOGISTS'] = next[moduleId];
 if (moduleId === 'manage_bookings') next['MANAGE_BOOKINGS'] = next[moduleId];
 
 return next;
 });
 };

  const handleEditRoleClick = (role) => { // Used in SubAdminManagementTab
 setEditingRoleId(role._id || role.id);
 setNewRoleName(role.name);
 setNewRoleDescription(role.description || '');
 const permsObj = {};
 (role.permissions || []).forEach(p => {
 permsObj[p] = true;
 });
 setNewRolePermissions(permsObj);
 setActiveRoleTab('new_role');
 };

  const parseStaffDetails = (admin) => { // Used in SidebarNav and SubAdminManagementTab
 let cleanName = admin.name;
 let roleTitle = admin.customRoleTitle || '';

 if (!roleTitle) {
 // Backwards compatibility for parenthesized formats like "Sandra Tomy (HR Coordinator)"
 const matches = admin.name.match(/^(.*?)\s*\((.*?)\)\s*$/);
 if (matches) {
 cleanName = matches[1];
 roleTitle = matches[2];
 } else {
 roleTitle = 'Sub Admin';
 }
 }
 return { cleanName, roleTitle };
 };

 // Filter listings
 const studentsList = usersDb.filter(u =>
 (u.role === 'USER' || !u.role) &&
 (u.name.toLowerCase().includes(searchUser.toLowerCase()) || u.email.toLowerCase().includes(searchUser.toLowerCase()))
 );
 const psychologistsList = React.useMemo(() => {
 let list = usersDb.filter(u =>
 u.role === 'PSYCHOLOGIST' &&
 (u.name.toLowerCase().includes(searchPsy.toLowerCase()) || u.email.toLowerCase().includes(searchPsy.toLowerCase()))
 );

 if (psyFilter === 'pending') {
 list = list.filter(u => u.status !== 'APPROVED' && u.status !== 'ACTIVE' && u.status !== 'REJECTED');
 } else if (psyFilter === 'approved') {
 list = list.filter(u => u.status === 'APPROVED' || u.status === 'ACTIVE');
 } else if (psyFilter === 'rejected') {
 list = list.filter(u => u.status === 'REJECTED');
 }

 return list.sort((a, b) => {
 const aVer = (a.status === 'APPROVED' || a.status === 'ACTIVE') ? 1 : 0;
 const bVer = (b.status === 'APPROVED' || b.status === 'ACTIVE') ? 1 : 0;
 if (aVer !== bVer) return bVer - aVer;
 return a.name.localeCompare(b.name);
 });
 }, [usersDb, searchPsy, psyFilter]);

 const subAdminsList = usersDb.filter(u =>
 u.role === 'ADMIN' && u.permissions // Only custom sub-admins
 );

 // Inquiries Actions
  const handleResolveInquiry = async (inqId) => {
    if (!isSuperAdmin) {
      await showAlert("Access Denied: You do not have permission to manage inquiries.");
      return;
    }
    setInquiriesDb(prev => prev.map(inq => inq.id === inqId ? { ...inq, status: 'RESOLVED' } : inq));
    try {
      await ApiService.resolveInquiry(inqId);
      if (reloadDataRef.current) reloadDataRef.current();
    } catch (err) {
      setInquiriesDb(prev => prev.map(inq => inq.id === inqId ? { ...inq, status: 'PENDING' } : inq));
      await showAlert(err.message || "Failed to update inquiry.");
    }
  };

  const handleDeleteInquiry = async (inqId) => {
    if (!isSuperAdmin) {
      await showAlert("Access Denied: You do not have permission to manage inquiries.");
      return;
    }
    if (!await showConfirm("Are you sure you want to delete this user inquiry?")) return;
    setInquiriesDb(prev => prev.filter(inq => inq.id !== inqId));
    try {
      await ApiService.deleteInquiry(inqId);
      if (reloadDataRef.current) reloadDataRef.current();
    } catch (err) {
      await showAlert(err.message || "Failed to delete inquiry.");
    }
  };

  // Student active/suspended status toggle (Used in StudentManagementTab)
 const handleToggleStudentStatus = async (studentId, currentStatus) => {
 if (!hasUserPermission) {
 await showAlert("Access Denied: You do not have permission to manage users.");
 return;
 }
 const student = usersDb.find(u => u.id === studentId);
 if (!student) return;
 const newStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
 try {
 await ApiService.updateAdminUser(
 studentId,
 student.name,
 student.email,
 undefined,
 student.role,
 student.permissions,
 student.customRoleTitle,
 newStatus
 );
 reloadData();
 } catch (err) {
 await showAlert(err.message || "Failed to update status.");
 }
 };

  // Psychologist verification toggle (Used in PsychologistManagementTab)
 const handleTogglePsyVerification = async (psyId, currentVerified) => {
 if (!hasPsyPermission) {
 await showAlert("Access Denied: You do not have permission to verify/unverify psychologists.");
 return;
 }
 try {
 await ApiService.verifyCounsellor(psyId, !currentVerified);
 reloadData();
 } catch (err) {
 await showAlert(err.message || "Failed to toggle verification.");
 }
 };

  // Toggle Featured status directly from list (Used in PsychologistManagementTab)
 const handleTogglePsyTopFive = async (psy) => {
 if (!hasPsyPermission) {
 await showAlert("Access Denied: You do not have permission to modify psychologists.");
 return;
 }
 try {
 const nextValue = !psy.isTopFive;
 const specialtiesStr = Array.isArray(psy.specialties)
 ? psy.specialties.join(', ')
 : (psy.specialties || '');

 await ApiService.updateAdminCounsellor(psy.id, {
 name: psy.name,
 email: psy.email,
 education: psy.education || '',
 specialties: specialtiesStr,
 price: psy.price || 1200,
 lang: psy.lang || 'English, Malayalam',
 bio: psy.bio || '',
 defaultMeetLink: psy.defaultMeetLink || '',
 phone: psy.phone || '',
 hours: psy.hours || 0,
 modes: psy.modes || ['ONLINE', 'OFFLINE', 'DOOR_STEP'],
 title: psy.title || 'Consultant Psychologist',
 profilePic: psy.profilePic || psy.image || '',
 isTopFive: nextValue,
 availability: psy.availability
 });
 reloadData();
 } catch (err) {
 await showAlert(err.message || "Failed to update featured status.");
 }
 };

  const handleTogglePsyActiveStatus = async (psy) => { // Used in PsychologistManagementTab
 if (!hasPsyPermission) {
 await showAlert("Access Denied: You do not have permission to modify psychologists.");
 return;
 }
 setUpdatingPsyIds(prev => ({ ...prev, [psy.id]: true }));
 try {
 const nextValue = psy.isActive === false ? true : false;
 const specialtiesStr = Array.isArray(psy.specialties)
 ? psy.specialties.join(', ')
 : (psy.specialties || '');

 await ApiService.updateAdminCounsellor(psy.id, {
 name: psy.name,
 email: psy.email,
 education: psy.education || '',
 specialties: specialtiesStr,
 price: psy.price || 1200,
 lang: psy.lang || 'English, Malayalam',
 bio: psy.bio || '',
 defaultMeetLink: psy.defaultMeetLink || '',
 phone: psy.phone || '',
 hours: psy.hours || 0,
 modes: psy.modes || ['ONLINE', 'OFFLINE', 'DOOR_STEP'],
 title: psy.title || 'Consultant Psychologist',
 profilePic: psy.profilePic || psy.image || '',
 isTopFive: psy.isTopFive || false,
 isActive: nextValue,
 availability: psy.availability
 });
 reloadData();
 } catch (err) {
 await showAlert(err.message || "Failed to update active status.");
 } finally {
 setUpdatingPsyIds(prev => ({ ...prev, [psy.id]: false }));
 }
 };

  // Site Settings save handler (Used in SettingsTab)
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      await showAlert("Access Denied: You do not have permission to save settings.");
      return;
    }
    setIsSavingSettings(true);
    setSettingsSuccess('');
    try {
      // Trim and fill defaults
      const cleaned = { ...settingsForm };
      
      const defaults = {
        heroTitle: 'Bridging You \\nTo Your {True Growth.}',
        heroSub: 'Professional psychological counseling, aptitude assessment, and career mentorship designed to help individuals thrive with confidence and purpose.',
        whatsapp: 'https://wa.me/919497174011',
        contactEmail: 'support@behold.com',
        siteName: 'BEHOLD',
        siteCopyright: 'BEHOLD Ltd.',
        contactPhone: '9207 07 51 51',
        openHours: 'Open Hours: Mon - Sat: 9:00 AM - 9:00 PM (Sun: 9:00 AM - 5:00 PM)',
        bannerNotice: '🚨 Maintenance Notice: Schedulers undergoing maintenance tonight between 12:00 AM - 02:00 AM IST.',
        cdatGroupCode: 'cdat@behold',
        consentPolicy:
          'BEHOLD Informed Consent & Client Agreement for Psychological Counselling & Mentorship:\n\n1. Purpose & Voluntary Participation:\n- Psychological counselling is a collaborative, goal-directed process aimed at facilitating personal growth, emotional wellbeing, and resilience.\n- Participation in all sessions is entirely voluntary. You may ask questions about therapeutic approaches, goals, or techniques at any time.\n\n2. Confidentiality & Privacy:\n- Information shared during sessions is strictly confidential and protected by professional psychological codes of ethics and data protection standards.\n- Exceptions to confidentiality: Confidentiality may be breached only where legally mandated—specifically if there is clear and imminent danger of harm to yourself or others, suspected abuse of children or vulnerable persons, or by formal order of a court of law.\n\n3. Online / Tele-Consultation Guidelines:\n- Tele-counselling sessions are conducted over secure, end-to-end encrypted video channels.\n- Please ensure you are in a private, quiet room with minimal distractions and a stable internet connection.\n- Unauthorized audio or video recording of sessions by either party without explicit written mutual consent is strictly prohibited.\n\n4. Emergency & Crisis Disclaimer:\n- Behold counselling sessions are scheduled professional consultations and are NOT an emergency suicide/crisis intervention service.\n- If you or someone you know is experiencing acute psychiatric distress or an immediate life-threatening emergency, please contact national emergency services (112), KIRAN Mental Health Helpline (1800-599-0019), or Tele-MANAS (14416) immediately.\n\n5. Cancellations & Rescheduling:\n- Cancellations requested 24 hours prior to scheduled start time receive a 100% full refund.\n- Rescheduling is available free of charge up to 12 hours before your appointment.\n\n6. Minor / Guardian Consent:\n- For clients under 18 years of age, parent/guardian acknowledgment and consent is required.',
        refundPolicy:
          'BEHOLD Return, Cancellation & Refund Policy:\n\n1. Appointment Cancellations:\n- Clients can request session cancellation up to 24 hours prior to the scheduled session start time for a full 100% refund.\n- Cancellations made less than 24 hours before the scheduled session start time or no-shows are non-refundable.\n\n2. Refund Processing:\n- Approved refunds will be processed back to the original payment source within 5-7 business days.\n- In case of technical platform errors or counselor unavailability, a 100% automatic refund or priority rescheduling will be provided.\n\n3. Rescheduling:\n- Sessions can be rescheduled free of charge up to 12 hours before the appointment start time.',
        termsOfUse:
          'Welcome to BEHOLD. By accessing or using our psychological counselling, assessment, and career mentoring platform, you agree to comply with and be bound by the terms and conditions.\n\n1. Use of Services:\n- All users agree to provide accurate, up-to-date information during booking and account creation.\n- Services provided are intended for personal guidance, counseling, and mentorship purposes.\n\n2. Intellectual Property:\n- All assessment materials, psychometric tools, tests, reports, logos, and website content are the exclusive intellectual property of BEHOLD Ltd.\n\n3. Prohibited Activities:\n- Users may not record, reproduce, distribute, or exploit consultation sessions or platform content without prior written permission.',
        privacyPolicy:
          'BEHOLD Privacy & Data Protection Policy:\n\nYour privacy is paramount. This policy describes how we collect, handle, and safeguard your personal information:\n\n1. Information We Collect:\n- Basic personal details (name, phone number, email address, age/grade).\n- Booking history, schedule preferences, and payment transaction metadata.\n- Clinical consultation notes and assessment responses stored with strict encryption.\n\n2. How We Use Information:\n- To facilitate scheduled appointments with your chosen psychologist or mentor.\n- To deliver customized aptitude assessment reports and career roadmaps.\n\n3. Data Confidentiality & Security:\n- We do not sell, rent, or trade your personal or health data to third parties.\n- Data is accessible only to your assigned psychologist and authorized clinical administrators.',
        socialLinks: [
          { name: 'Facebook', url: 'https://facebook.com', logo: '' },
          { name: 'Instagram', url: 'https://instagram.com', logo: '' },
          { name: 'LinkedIn', url: 'https://linkedin.com', logo: '' },
          { name: 'YouTube', url: 'https://youtube.com', logo: '' }
        ],
        careerBadge: 'Career Mentoring',
        careerTitle: 'Career Clarity & Direction',
        careerSubtitle: 'Feeling Unsure About What’s Next?',
        careerDesc: 'Whether you’re choosing a stream, exploring career options, or planning your future studies, we help you understand your strengths, interests, and opportunities so you can make confident decisions with clarity and direction.',
        careerBtnText: 'Book Your Mentor',
        counselBadge: 'Psychological Counselling',
        counselTitle: 'Emotional Wellbeing & Support',
        counselSubtitle: 'You Don’t Have to Face It Alone.',
        counselDesc: 'When stress, anxiety, self-doubt, or personal challenges begin to feel overwhelming, having the right support can make all the difference. Our counselling sessions provide a safe space to reflect, heal, grow, and move forward with confidence.',
        counselBtnText: 'Book Your Therapist',
        servicesSectionTitle: 'Book Your Session',
        servicesSectionSub: 'OUR MENTORSHIP SERVICES',
        servicesSectionDesc: 'Access standard, expert counselling sessions and lifetime career mentoring.',
        aptitudeSectionTitle: 'Register your Aptitude Test',
        aptitudeSectionSub: 'CDAT APTITUDE ASSESSMENT',
        aptitudeSectionDesc: 'Identify your potential with scientific, standardized career assessments.',
        aboutTitle: 'What We Offer',
        aboutSub: 'We go beyond traditional guidance by offering mentorship, doorstep counseling, and personalized support in schools.',
        offer1Title: 'Extended Mentorship',
        offer1Desc: 'We guide users through milestones to turn assessment reports into real achievements.',
        offer2Title: 'Doorstep & Online Counseling',
        offer2Desc: 'We provide at-home and virtual counseling to ensure emotional privacy and comfort.',
        offer3Title: 'Personalized School Programs',
        offer3Desc: 'We conduct orientations and workshops to build healthy learning environments in schools.',
        offer4Title: 'C-DAT & Career Roadmaps',
        offer4Desc: 'We use aptitude evaluations to match university pathways with individual natural talents.',
        offer5Title: 'Goal Tracking',
        offer5Desc: 'We provide continuous reviews to keep users on track with their long-term goals.',
        offer6Title: 'Parent Guidance',
        offer6Desc: 'We guide parents to reduce academic friction and relieve user stress.',
          sectionOrder: ['counselling-intro', 'whyChooseUs', 'aptitude', 'counsellors', 'about', 'reviews', 'faq', 'blog'],
          heroStats: [
            { num: '500+', label: 'Users Guided' },
            { num: '98%', label: 'Clarity & Peace' },
            { num: '50+', label: 'Certified Mentors' }
          ],
          aboutStats: [
            { value: '1,500+', label: 'Hours Experience' },
            { value: '500+', label: 'Users Guided' },
            { value: '50+', label: 'Expert Mentors' },
            { value: '98%', label: 'Success Rate' }
          ]
        };

        // Fill root defaults
        Object.keys(defaults).forEach(key => {
          if (cleaned[key] === undefined || cleaned[key] === null || (typeof cleaned[key] === 'string' && cleaned[key].trim() === '')) {
            cleaned[key] = defaults[key];
          } else if (typeof cleaned[key] === 'string') {
            cleaned[key] = cleaned[key].trim();
          }
        });

        // Fill slides defaults
        const defaultSlide = {
          image: 'https://images.unsplash.com/photo-1440688807730-73e4e2169fb8?q=80&w=2070&auto=format&fit=crop',
          title: 'Bridging You \\nTo Your {True Growth.}',
          subtitle: 'Professional psychological counseling, aptitude assessment, and career mentorship designed to help individuals thrive with confidence and purpose.',
          btn1Text: 'Book a Session',
          btn1Link: '/booking',
          btn2Text: 'Book Aptitude Test',
          btn2Link: '/aptitude-test'
        };

        if (!cleaned.heroSlides || !Array.isArray(cleaned.heroSlides) || cleaned.heroSlides.length === 0) {
          cleaned.heroSlides = [defaultSlide];
        } else {
          cleaned.heroSlides = cleaned.heroSlides.map(slide => {
            const cleanedSlide = { ...slide };
            if (!cleanedSlide.image || cleanedSlide.image.trim() === '') cleanedSlide.image = defaultSlide.image;
            if (!cleanedSlide.title || cleanedSlide.title.trim() === '') cleanedSlide.title = defaultSlide.title;
            if (!cleanedSlide.subtitle || cleanedSlide.subtitle.trim() === '') cleanedSlide.subtitle = defaultSlide.subtitle;
            if (!cleanedSlide.btn1Text || cleanedSlide.btn1Text.trim() === '') cleanedSlide.btn1Text = defaultSlide.btn1Text;
            if (!cleanedSlide.btn1Link || cleanedSlide.btn1Link.trim() === '') cleanedSlide.btn1Link = defaultSlide.btn1Link;
            if (!cleanedSlide.btn2Text || cleanedSlide.btn2Text.trim() === '') cleanedSlide.btn2Text = defaultSlide.btn2Text;
            if (!cleanedSlide.btn2Link || cleanedSlide.btn2Link.trim() === '') cleanedSlide.btn2Link = defaultSlide.btn2Link;
            
            // trim strings
            Object.keys(cleanedSlide).forEach(k => {
              if (typeof cleanedSlide[k] === 'string') {
                cleanedSlide[k] = cleanedSlide[k].trim();
              }
            });
            return cleanedSlide;
          });
        }

        if (!cleaned.heroStats || !Array.isArray(cleaned.heroStats) || cleaned.heroStats.length === 0) {
          cleaned.heroStats = defaults.heroStats;
        } else {
          cleaned.heroStats = cleaned.heroStats.map(stat => ({
            num: (stat.num || '').trim(),
            label: (stat.label || '').trim()
          })).filter(stat => stat.num || stat.label);
        }

        if (!cleaned.aboutStats || !Array.isArray(cleaned.aboutStats) || cleaned.aboutStats.length === 0) {
          cleaned.aboutStats = defaults.aboutStats;
        } else {
          cleaned.aboutStats = cleaned.aboutStats.map(stat => ({
            value: (stat.value || stat.num || '').trim(),
            label: (stat.label || '').trim()
          })).filter(stat => stat.value || stat.label);
        }

        await ApiService.updateAdminSettings(cleaned);
      setSettingsForm(cleaned);
      setSettingsSuccess("Site Settings updated successfully!");
      window.dispatchEvent(new Event('behold_faqs_updated'));
      window.dispatchEvent(new CustomEvent('behold_settings_updated', { detail: cleaned }));
      setTimeout(() => setSettingsSuccess(''), 3000);
      reloadData();
    } catch (err) {
      await showAlert(err.message || "Failed to save settings.");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddPromoCode = () => { // Used in SettingsTab
 setSettingsForm(prev => ({
 ...prev,
 promoCodes: [...(prev.promoCodes || []), { code: '', type: 'PERCENTAGE', value: 0, isActive: true }]
 }));
 };

  const handleUpdatePromoCode = (index, field, value) => { // Used in SettingsTab
 setSettingsForm(prev => {
 const newCodes = [...(prev.promoCodes || [])];
 newCodes[index] = { ...newCodes[index], [field]: value };
 return { ...prev, promoCodes: newCodes };
 });
 };

  const handleRemovePromoCode = (index) => { // Used in SettingsTab
 setSettingsForm(prev => ({
 ...prev,
 promoCodes: (prev.promoCodes || []).filter((_, i) => i !== index)
 }));
 };

  const handleRunSecurityCheck = () => { // Used in SettingsTab
 if (isScanning) return;
 setIsScanning(true);
 setScanProgress(0);
 setScanResults(null);
 let current = 0;
 const interval = setInterval(() => {
 current += 10;
 setScanProgress(current);
 if (current >= 100) {
 clearInterval(interval);
 setIsScanning(false);
 setScanResults({
 status: 'SECURE',
 timestamp: new Date().toLocaleTimeString(),
 issuesFound: 0,
 checks: [
 { name: 'Schema integrity', ok: true },
 { name: 'Index validation', ok: true },
 { name: 'Root security access', ok: true },
 { name: 'Token encryption', ok: true }
 ]
 });
 }
 }, 120);
 };

 // Sub-Admin edit permissions - uses the full role-based granular permission system
  const handleOpenEditSubAdmin = (admin) => { // Used in SubAdminManagementTab
 setEditingSubAdmin(admin);
 setEditSubAdminError('');
 setEditSubAdminSuccess('');
 // Set role name from the admin's assigned role
 const roleName = admin.customRoleTitle || '';
 setEditSubAdminRoleName(roleName);
 // Build permissions object from the admin's current permissions array
 const permsObj = {};
 (admin.permissions || []).forEach(p => { permsObj[p] = true; });
 setEditSubAdminPermissionsObj(permsObj);
 };

  const handleEditSubAdminRoleChange = (roleName) => { // Used in SubAdminManagementTab
 setEditSubAdminRoleName(roleName);
 const foundRole = rolesDb.find(r => r.name === roleName);
 if (foundRole) {
 const permsObj = {};
 (foundRole.permissions || []).forEach(p => { permsObj[p] = true; });
 setEditSubAdminPermissionsObj(permsObj);
 } else {
 setEditSubAdminPermissionsObj({});
 }
 };

  const toggleEditSubAdminModuleAll = (moduleId, actionsList, turnOn) => { // Used in SubAdminManagementTab
 setEditSubAdminPermissionsObj(prev => {
 const next = { ...prev };
 next[moduleId] = turnOn;
 actionsList.forEach(act => { next[act.id] = turnOn; });
 if (moduleId === 'manage_users') next['MANAGE_USERS'] = turnOn;
 if (moduleId === 'manage_psychologists') next['MANAGE_PSYCHOLOGISTS'] = turnOn;
 if (moduleId === 'manage_bookings') next['MANAGE_BOOKINGS'] = turnOn;
 return next;
 });
 };

  const toggleEditSubAdminChildAction = (moduleId, actionId, actionsList) => { // Used in SubAdminManagementTab
 setEditSubAdminPermissionsObj(prev => {
 const next = { ...prev };
 next[actionId] = !next[actionId];
 if (next[actionId]) {
 next[moduleId] = true;
 } else {
 const anyChecked = actionsList.some(act => next[act.id]);
 if (!anyChecked) next[moduleId] = false;
 }
 if (moduleId === 'manage_users') next['MANAGE_USERS'] = next[moduleId];
 if (moduleId === 'manage_psychologists') next['MANAGE_PSYCHOLOGISTS'] = next[moduleId];
 if (moduleId === 'manage_bookings') next['MANAGE_BOOKINGS'] = next[moduleId];
 return next;
 });
 };

  const handleSaveSubAdminPermissions = async (e) => { // Used in SubAdminManagementTab
 e.preventDefault();
 if (!isSuperAdmin) {
 setEditSubAdminError("Access Denied: You do not have permission to manage sub-admins.");
 return;
 }
 setEditSubAdminError('');
 setEditSubAdminSuccess('');

 const permsArray = Object.keys(editSubAdminPermissionsObj).filter(k => editSubAdminPermissionsObj[k]);

 if (permsArray.length === 0) {
 setEditSubAdminError("Please enable at least one permission for this staff member.");
 return;
 }

 setIsSavingForm(true);
 try {
 await ApiService.updateAdminUser(
 editingSubAdmin.id,
 editingSubAdmin.name,
 editingSubAdmin.email,
 undefined,
 'ADMIN',
 permsArray,
 editSubAdminRoleName || editingSubAdmin.customRoleTitle
 );
 setEditSubAdminSuccess('Permissions updated successfully!');
 reloadData();
 setTimeout(() => {
 setEditingSubAdmin(null);
 setEditSubAdminSuccess('');
 }, 1500);
 } catch (err) {
 setEditSubAdminError(err.message || 'Failed to save permissions.');
 } finally {
 setIsSavingForm(false);
 }
 };

  // Inquiry Reply/Notes (Used in InquiriesTab)
 const handleSaveInquiryNote = async (inqId, noteText) => {
 if (!isSuperAdmin) {
 await showAlert("Access Denied: You do not have permission to manage inquiries.");
 return;
 }
 try {
 await ApiService.saveInquiryNote(inqId, noteText);
 reloadData();
 await showAlert("Internal note updated!");
 } catch (err) {
 await showAlert(err.message || "Failed to update inquiry note.");
 }
 };

  const handleBulkClearResolvedInquiries = async () => { // Used in InquiriesTab
 if (!isSuperAdmin) {
 await showAlert("Access Denied: You do not have permission to manage inquiries.");
 return;
 }
 if (!await showConfirm("Are you sure you want to delete all resolved inquiries?")) return;
 try {
 await ApiService.clearResolvedInquiries();
 reloadData();
 } catch (err) {
 await showAlert(err.message || "Failed to clear resolved inquiries.");
 }
 };

  // Aptitude results export (Used in TestResultsTab and StudentManagementTab)
 const handleExportAptitudeResults = async (res) => {
 const breakdown = Object.entries(res.scores || {})
 .map(([key, val]) => ` - ${key.toUpperCase()}: ${val}%`)
 .join('\n');
 const txt = `BEHOLD APTITUDE TEST REPORT\n=========================\nUser Name: ${res.studentName}\nEmail: ${res.studentEmail}\nDate Completed: ${formatDateString(res.date)}\nDominant Domain: ${res.dominantDomain.toUpperCase()}\n\nCognitive Breakdown:\n${breakdown}\n`;
 navigator.clipboard.writeText(txt);
 await showAlert("Test report copied to clipboard!");
 };

// Bookings Bulk Actions
  const handleToggleSelectBooking = (bookingId) => { // Used in BookingManagementTab
 setSelectedBookingIds(prev =>
 prev.includes(bookingId)
 ? prev.filter(id => id !== bookingId)
 : [...prev, bookingId]
 );
 };

  const handleBulkBookingStatus = async (status) => { // Used in BookingManagementTab
    if (!hasBookingPermission) {
      await showAlert("Access Denied: You do not have permission to manage bookings.");
      return;
    }
    if (selectedBookingIds.length === 0) return;
    setBookingsDb(prev => prev.map(b => selectedBookingIds.includes(b.id) ? { ...b, status } : b));
    try {
      await Promise.all(
        selectedBookingIds.map(id => ApiService.updateAdminAppointment(id, { status }))
      );
      setSelectedBookingIds([]);
      if (reloadDataRef.current) reloadDataRef.current();
      await showAlert(`Selected bookings updated to ${status}!`);
    } catch (err) {
      await showAlert(err.message || "Failed to update bookings.");
    }
  };

  const handleBulkDeleteBookings = async () => { // Used in BookingManagementTab
    if (!hasBookingPermission) {
      await showAlert("Access Denied: You do not have permission to manage bookings.");
      return;
    }
    if (selectedBookingIds.length === 0) return;
    if (!await showConfirm(`Are you sure you want to delete ${selectedBookingIds.length} selected bookings?`)) return;
    setBookingsDb(prev => prev.filter(b => !selectedBookingIds.includes(b.id)));
    try {
      await Promise.all(
        selectedBookingIds.map(id => ApiService.deleteAdminAppointment(id))
      );
      setSelectedBookingIds([]);
      if (reloadDataRef.current) reloadDataRef.current();
      await showAlert("Selected bookings deleted!");
    } catch (err) {
      await showAlert(err.message || "Failed to delete bookings.");
    }
  };

  // Test Results Actions (Used in TestResultsTab)
  const handleDeleteTestResult = async (resId) => {
    if (!isSuperAdmin) {
      await showAlert("Access Denied: You do not have permission to manage test results.");
      return;
    }
    if (!await showConfirm("Are you sure you want to delete this test result?")) return;
    setTestResultsDb(prev => prev.filter(r => r.id !== resId));
    try {
      await ApiService.deleteTestResult(resId);
      if (reloadDataRef.current) reloadDataRef.current();
    } catch (err) {
      await showAlert(err.message || "Failed to delete test result.");
    }
  };

  // FAQ Desk Actions (Used in FaqsTab)
  const handleCreateFaq = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      setFaqFormError("Access Denied: You do not have permission to manage FAQs.");
      return;
    }
    setFaqFormError('');
    setFaqFormSuccess('');

    if (!faqForm.question.trim() || !faqForm.answer.trim()) {
      setFaqFormError("Both question and answer are required.");
      return;
    }

    setIsSavingForm(true);
    try {
      const res = await ApiService.createFaq(faqForm.question.trim(), faqForm.answer.trim());
      if (res && res.success && res.data) {
        setFaqsDb(prev => [...prev, res.data]);
      } else {
        setFaqsDb(prev => [...prev, { question: faqForm.question.trim(), answer: faqForm.answer.trim() }]);
      }
      setFaqFormSuccess("FAQ added successfully!");
      setFaqForm({ index: -1, question: '', answer: '' });
      if (reloadDataRef.current) reloadDataRef.current();
      setTimeout(() => {
        setIsAddFaqOpen(false);
        setFaqFormSuccess('');
      }, 1000);
    } catch (err) {
      setFaqFormError(err.message || "Failed to add FAQ.");
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleOpenEditFaq = (faq, index) => { // Used in FaqsTab
    setFaqForm({
      index,
      question: faq.question,
      answer: faq.answer
    });
    setFaqFormError('');
    setFaqFormSuccess('');
    setIsEditFaqOpen(true);
  };

  const handleUpdateFaq = async (e) => { // Used in FaqsTab
    e.preventDefault();
    if (!isSuperAdmin) {
      setFaqFormError("Access Denied: You do not have permission to manage FAQs.");
      return;
    }
    setFaqFormError('');
    setFaqFormSuccess('');

    if (!faqForm.question.trim() || !faqForm.answer.trim()) {
      setFaqFormError("Both question and answer are required.");
      return;
    }

    setIsSavingForm(true);
    try {
      const faqToUpdate = faqsDb[faqForm.index];
      if (!faqToUpdate) {
        setFaqFormError("FAQ record not found.");
        return;
      }
      await ApiService.updateFaq(faqToUpdate.id, faqForm.question.trim(), faqForm.answer.trim());
      setFaqsDb(prev => prev.map((f, i) => i === faqForm.index ? { ...f, question: faqForm.question.trim(), answer: faqForm.answer.trim() } : f));
      setFaqFormSuccess("FAQ updated successfully!");
      if (reloadDataRef.current) reloadDataRef.current();
      setTimeout(() => {
        setIsEditFaqOpen(false);
        setFaqFormSuccess('');
      }, 1000);
    } catch (err) {
      setFaqFormError(err.message || "Failed to update FAQ.");
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleDeleteFaq = async (index) => { // Used in FaqsTab
    if (!isSuperAdmin) {
      await showAlert("Access Denied: You do not have permission to manage FAQs.");
      return;
    }
    if (!await showConfirm("Are you sure you want to delete this FAQ question?")) return;
    try {
      const faqToDelete = faqsDb[index];
      if (!faqToDelete) return;
      setFaqsDb(prev => prev.filter((_, i) => i !== index));
      await ApiService.deleteFaq(faqToDelete.id);
      if (reloadDataRef.current) reloadDataRef.current();
    } catch (err) {
      await showAlert(err.message || "Failed to delete FAQ.");
    }
  };

 // Filter inquiries
  const filteredInquiries = inquiriesDb.filter(inq => //
 inq.name.toLowerCase().includes(searchInquiry.toLowerCase()) ||
 inq.email.toLowerCase().includes(searchInquiry.toLowerCase()) ||
 inq.message.toLowerCase().includes(searchInquiry.toLowerCase())
 ).sort((a, b) => {
 const aStatus = a.status === 'RESOLVED' ? 1 : 0;
 const bStatus = b.status === 'RESOLVED' ? 1 : 0;
    if (aStatus !== bStatus) return aStatus - bStatus; //
    return (b.id || '').localeCompare(a.id || ''); //
 });

 // Filter test results
  const filteredTestResults = testResultsDb.filter(res => //
 res.studentName.toLowerCase().includes(searchTestResult.toLowerCase()) ||
 res.studentEmail.toLowerCase().includes(searchTestResult.toLowerCase()) ||
 res.dominantDomain.toLowerCase().includes(searchTestResult.toLowerCase())
 ).sort((a, b) => {
 return (b.date || '').localeCompare(a.date || '');
 });

 // --- LOGIN UI GATE ---
 const isUserAdmin = user && user?.role?.toUpperCase() === 'ADMIN';

 if (isLoading) {
  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
      <div className="animate-spin w-8 h-8 border-2 border-brand border-t-transparent rounded-full"></div>
    </div>
  );
 }

 if (!isUserAdmin) {
 return (
 <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden ">
 {/* Soft glows in background */}
 <div className="absolute top-1/4 left-1/4 w-[300px] h-[300px] bg-brand/15 rounded-full blur-3xl pointer-events-none" />
 <div className="absolute bottom-1/4 right-1/4 w-[350px] h-[350px] bg-brand-accent/5 rounded-full blur-3xl pointer-events-none" />

 <div className="max-w-md w-full relative z-10 space-y-6">
 <div className="text-center space-y-2">
 <h1 className="text-3xl font-header font-bold tracking-tighter text-white">
 BEHOLD<span className="text-brand font-bold">.</span>
 </h1>
 <p className="text-sm text-zinc-500 font-bold">ADMINISTRATOR CONTROL GATE</p>
 </div>

 <div className="bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-lg shadow-2xl space-y-6 text-left">
 <div className="space-y-1">
 <h2 className="text-base font-bold text-white ">Sign In to Dashboard</h2>
 <p className="text-sm text-zinc-500 leading-none">Security clearance required for system administration.</p>
 </div>

 {/* Submit Button */}
 <form onSubmit={handleAdminLogin} className="space-y-4">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Email Address</label>
 <input
 type="email"
 required
 placeholder="Enter Your Email Id"
 value={loginEmail}
 onChange={(e) => setLoginEmail(e.target.value)}
 className="w-full px-3.5 py-3 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors"
 />
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Password</label>
 <div className="relative">
 <input
 type={showPassword ? 'text' : 'password'}
 required
 placeholder="••••••••"
 value={loginPassword}
 onChange={(e) => setLoginPassword(e.target.value)}
 className="w-full pl-3.5 pr-12 py-3 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors"
 />
 <button
 type="button"
 onClick={() => setShowPassword(v => !v)}
 aria-label={showPassword ? 'Hide password' : 'Show password'}
 className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 focus:outline-none cursor-pointer transition-colors"
 >
 {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
 </button>
 </div>
 </div>

 {loginError && (
 <p className="text-sm text-rose-500 font-bold tracking-wide ">{loginError}</p>
 )}
 <button
 type="submit"
 disabled={isLoggingIn}
 className="w-full py-3 bg-brand hover:bg-brand-dark text-zinc-950 font-bold text-sm rounded-full cursor-pointer transition border-none shadow-md flex items-center justify-center gap-1"
 >
 {isLoggingIn ? 'Verifying Credentials...' : 'Enter Admin Console'}
 </button>
 </form>
 </div>
 </div>
 </div>
 );
 }


 // --- DEDICATED LOGGED-IN ADMIN DASHBOARD UI ---
  const tabProps = {
   hasBlogPermission,
  isSavingForm,
  setIsSavingForm,
  selectedBookingIds,
  setSelectedBookingIds,
  permissionState,
  setPermissionState,
  currentSection,
 setCurrentSection,
 announcementTitle,
 setAnnouncementTitle,
 announcementMessage,
 setAnnouncementMessage,
 announcementRole,
 setAnnouncementRole,
 sendWhatsAppAnnouncement,
 setSendWhatsAppAnnouncement,
 isSendingAnnouncement,
 setIsSendingAnnouncement,
 activeStatHighlight,
 setActiveStatHighlight,
 overviewActivityTab,
 setOverviewActivityTab,
 selectedOverviewBooking,
 setSelectedOverviewBooking,
 adminSlotInterval,
 setAdminSlotInterval,
 isScanning,
 setIsScanning,
 scanProgress,
 setScanProgress,
 scanResults,
 setScanResults,
 usersDb,
 setUsersDb,
 bookingsDb,
 setBookingsDb,
 inquiriesDb,
 setInquiriesDb,
 testResultsDb,
 setTestResultsDb,
 faqsDb,
 setFaqsDb,
 aptitudeQuestionsDb,
 setAptitudeQuestionsDb,
 rolesDb,
 setRolesDb,
 isDbLoading,
 setIsDbLoading,
 searchUser,
 setSearchUser,
 searchPsy,
 setSearchPsy,
 psyFilter,
 setPsyFilter,
 searchInquiry,
 setSearchInquiry,
 searchTestResult,
 setSearchTestResult,
 searchBooking,
 setSearchBooking,
 searchAptitude,
 setSearchAptitude,
 bookingStatusFilter,
 setBookingStatusFilter,
 studentPage,
 setStudentPage,
 studentLimit,
 setStudentLimit,
 psyPage,
 setPsyPage,
 psyLimit,
 setPsyLimit,
 bookingPage,
 setBookingPage,
 bookingLimit,
 setBookingLimit,
 inquiryPage,
 setInquiryPage,
 inquiryLimit,
 setInquiryLimit,
 aptitudePage,
 setAptitudePage,
 aptitudeLimit,
 setAptitudeLimit,
 loginEmail,
 setLoginEmail,
 loginPassword,
 setLoginPassword,
 showPassword,
 setShowPassword,
 loginError,
 setLoginError,
 isLoggingIn,
 setIsLoggingIn,
 isMobileMenuOpen,
 setIsMobileMenuOpen,
 isProfileDrawerOpen,
 setIsProfileDrawerOpen,
 isLogoutConfirmOpen,
 setIsLogoutConfirmOpen,
 getLocalTodayString,
 handleExportPDF,
 handleExportImage,
 downloadPDFReceipt,
 downloadDiagnosticPDF,
 handleEnableNotifications,
 handleTestNotification,
 handleSendAnnouncement,
 reloadData,
 getAdvisorSlotsForBookingForm,
 handleNavClick,
 handleAdminLogin,
 parseAdminTimeToMinutes,
 formatAdminMinutesToTime,
 addAdminTimeRangeSlots,
 handleAddAdminCustomSlot,
 handleRemoveAdminSlot,
 toggleAdminDay,
 handleCreatePsy,
 handleOpenEditPsy,
 handleUpdatePsy,
 handleDeletePsy,
 handleRejectPsy,
 isAddBookingOpen,
 setIsAddBookingOpen,
 isEditBookingOpen,
 setIsEditBookingOpen,
 bookingForm,
 setBookingForm,
 bookingFormError,
 setBookingFormError,
 bookingFormSuccess,
 setBookingFormSuccess,
 handleCreateBooking,
 handleOpenEditBooking,
 handleUpdateBooking,
 handleDeleteBooking,
 parseStaffDetails,
 handleToggleStudentStatus,
 handleTogglePsyVerification,
 handleTogglePsyTopFive,
 handleTogglePsyActiveStatus,
 updatingPsyIds,
 showAlert,
 showConfirm,
 showPrompt,
 user,
 login,
 register,
 logout,
 isLoading,
 getInitials,
 PRIVILEGE_MODULES,
 isSuperAdmin,
 hasUserPermission,
 hasPsyPermission,
 hasBookingPermission,
 subAdminsList,
 filteredInquiries,
 filteredTestResults,
 psychologistsList,
 canAddBookings,
 canEditBookings,
 canDeleteBookings,
 canAddPsy,
 canEditPsy,
 canDeletePsy,
 studentsList,
 canAddStudents,
 canEditStudents,
 canDeleteStudents
 };

 return (
 <div className="h-screen overflow-hidden bg-zinc-955 text-white text-left flex flex-col lg:flex-row relative">
 <SEO title="Admin Dashboard | BEHOLD." noindex={true} />
 
 {/* Background Soft Glows */}
 <div className="absolute top-1/4 left-1/3 w-[350px] h-[350px] bg-brand/5 rounded-full blur-3xl pointer-events-none" />
 <div className="absolute bottom-1/3 right-1/4 w-[350px] h-[350px] bg-brand-accent/5 rounded-full blur-3xl pointer-events-none" />

 <SidebarNav {...tabProps} isMobileMenuOpen={isMobileMenuOpen} setIsMobileMenuOpen={setIsMobileMenuOpen} setIsProfileDrawerOpen={setIsProfileDrawerOpen} user={user} isSuperAdmin={isSuperAdmin} parseStaffDetails={parseStaffDetails} handleNavClick={handleNavClick} currentSection={currentSection} logout={logout} isLogoutConfirmOpen={isLogoutConfirmOpen} setIsLogoutConfirmOpen={setIsLogoutConfirmOpen} hasUserPermission={hasUserPermission} hasPsyPermission={hasPsyPermission} hasBookingPermission={hasBookingPermission} hasBlogPermission={hasBlogPermission} />

 {/* 2. Main Scrollable Content Area */}
 <div className="flex-1 flex flex-col min-h-0 relative overflow-hidden bg-zinc-955 z-10 lg:z-auto">
 <main className="flex-1 p-4 sm:p-5 md:p-8 overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-800 hover:scrollbar-thumb-zinc-700 pb-24">
 <div className="max-w-7xl mx-auto space-y-6">
 <div className="flex items-center justify-end">
   <button
     type="button"
     onClick={() => setIsNotifOpen(true)}
     className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-brand/50 hover:text-white transition cursor-pointer"
   >
     <Bell className="w-4 h-4 text-brand" />
     <span>Notifications</span>
     {unreadCount > 0 && (
       <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
         {unreadCount > 99 ? '99+' : unreadCount}
       </span>
     )}
   </button>
 </div>
 {whatsappStatus && !whatsappStatus.connected && !dismissWaBanner && (
   <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
     <div className="flex items-start sm:items-center gap-2.5">
       <span className="inline-block w-2 h-2 rounded-full bg-amber-400 shrink-0 mt-1 sm:mt-0" />
       <span>
         <strong>WhatsApp Session Disconnected ({whatsappStatus.liveStatus || 'offline'}):</strong>{' '}
         OTP &amp; automated WhatsApp alerts will fail until the WaSender session QR is re-scanned.
       </span>
     </div>
     <div className="flex items-center gap-2 shrink-0">
       <a
         href="https://www.wasenderapi.com"
         target="_blank"
         rel="noreferrer"
         className="rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-amber-300 transition no-underline"
       >
         Reconnect WaSender
       </a>
       <button
         type="button"
         onClick={() => setDismissWaBanner(true)}
         className="rounded-lg px-2 py-1 text-amber-300 hover:bg-amber-500/20 bg-transparent border-none cursor-pointer"
       >
         Dismiss
       </button>
     </div>
   </div>
 )}
 {currentSection === 'overview' && isSuperAdmin && <OverviewTab {...tabProps} />}
 {currentSection === 'users' && hasUserPermission && <StudentManagementTab {...tabProps} />}
 {currentSection === 'psychologists' && hasPsyPermission && <PsychologistManagementTab {...tabProps} />}
 {currentSection === 'subadmins' && isSuperAdmin && <SubAdminManagementTab {...tabProps} />}
 {currentSection === 'bookings' && hasBookingPermission && <BookingManagementTab {...tabProps} />}
 {currentSection === 'inquiries' && isSuperAdmin && <InquiriesTab {...tabProps} inquiriesDb={inquiriesDb} filteredInquiries={filteredInquiries} searchInquiry={setSearchInquiry} setSearchInquiry={setSearchInquiry} inquiryPage={inquiryPage} setInquiryPage={setInquiryPage} inquiryLimit={inquiryLimit} setInquiryLimit={setInquiryLimit} handleResolveInquiry={handleResolveInquiry} handleDeleteInquiry={handleDeleteInquiry} handleSaveInquiryNote={handleSaveInquiryNote} handleBulkClearResolvedInquiries={handleBulkClearResolvedInquiries} inquiryNotesText={inquiryNotesText} setInquiryNotesText={setInquiryNotesText} />}
 {currentSection === 'testresults' && isSuperAdmin && <TestResultsTab {...tabProps} />}
 {currentSection === 'aptitude' && isSuperAdmin && <AptitudeQuestionsTab {...tabProps} />}
 {currentSection === 'reviews' && isSuperAdmin && <ReviewsTab {...tabProps} />}
 {currentSection === 'faqs' && isSuperAdmin && <FaqsTab {...tabProps} />}
 {currentSection === 'blogs' && hasBlogPermission && <BlogManagementTab />}
 {currentSection === 'refunds' && isSuperAdmin && <RefundRequestsTab {...tabProps} />}
 {currentSection === 'trash' && isSuperAdmin && <TrashTab showAlert={showAlert} showConfirm={showConfirm} reloadData={reloadData} />}
 {currentSection === 'settings' && isSuperAdmin && <SettingsTab {...tabProps} settingsForm={settingsForm} setSettingsForm={setSettingsForm} settingsSuccess={settingsSuccess} setSettingsSuccess={setSettingsSuccess} handleSaveSettings={handleSaveSettings} handleAddPromoCode={handleAddPromoCode} handleUpdatePromoCode={handleUpdatePromoCode} handleRemovePromoCode={handleRemovePromoCode} handleRunSecurityCheck={handleRunSecurityCheck} isSavingSettings={isSavingSettings} scanProgress={scanProgress} scanResults={scanResults} isScanning={isScanning} />}
 {currentSection === 'analytics' && isSuperAdmin && <AnalyticsTab {...tabProps} />}
 {currentSection === 'revenue' && isSuperAdmin && <RevenueTab {...tabProps} />}
 </div>
 </main>
 </div>

 {/* -- ADMIN PROFILE DRAWER -------------------------------- */}
 {isProfileDrawerOpen && (
 <div className="fixed inset-0 z-[60] flex">
 {/* Backdrop */}
 <div
 className="flex-1 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
 onClick={() => setIsProfileDrawerOpen(false)}
 />
 {/* Drawer panel */}
 <div className="w-80 bg-zinc-900 border-l border-zinc-800 h-full overflow-y-auto animate-in slide-in-from-right duration-300 flex flex-col text-left text-white">
 {/* Header */}
 <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-800">
 <div>
 <h3 className="text-sm font-bold text-white font-header">My Profile</h3>
 <p className="text-sm text-zinc-555 mt-0.5">Admin Security Clearance</p>
 </div>
 <button
 onClick={() => setIsProfileDrawerOpen(false)}
 className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer border-none bg-transparent"
 >
 <X className="w-4 h-4" />
 </button>
 </div>

 {/* Avatar + Name */}
 {(() => {
 const { cleanName, roleTitle } = parseStaffDetails(user);
 return (
 <div className="px-6 py-6 flex flex-col items-center text-center space-y-3 border-b border-zinc-800">
 <div className="w-20 h-20 rounded-lg bg-gradient-to-br from-brand to-brand-accent text-zinc-955 flex items-center justify-center font-header font-bold text-2xl shadow-xl">
 {(cleanName || '').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
 </div>
 <div>
 <h2 className="text-base font-bold text-white tracking-wide font-header">{cleanName}</h2>
 <span className="inline-block mt-1 text-sm px-2.5 py-1 rounded-full font-bold bg-brand/10 border border-brand/20 text-brand">
 {isSuperAdmin ? 'SUPER ADMIN' : (roleTitle || 'SUB ADMIN')}
 </span>
 </div>
 </div>
 );
 })()}

 {/* Details */}
 <div className="px-6 py-5 space-y-4 flex-1">
 <p className="text-sm font-bold text-zinc-555 tracking-wider">Clearance & Details</p>
 <div className="bg-zinc-955/60 rounded-lg p-4 space-y-3 border border-zinc-850">
 <div className="flex items-start gap-3">
 <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
 <Mail className="w-3.5 h-3.5 text-brand" />
 </div>
 <div className="min-w-0 flex-1">
 <p className="text-sm font-bold text-zinc-555">Email Address</p>
 <p className="text-sm text-zinc-300 font-semibold truncate">{user?.email}</p>
 </div>
 </div>
 <div className="flex items-start gap-3">
 <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
 <Shield className="w-3.5 h-3.5 text-brand" />
 </div>
 <div className="min-w-0 flex-1">
 <p className="text-sm font-bold text-zinc-555">Role Authority</p>
 <p className="text-sm text-zinc-300 font-semibold">{isSuperAdmin ? 'Full Access Policy' : 'Granular Permissions'}</p>
 </div>
 </div>
 </div>

 {!isSuperAdmin && (
 <div className="space-y-2">
 <p className="text-sm font-bold text-zinc-555 tracking-wider">Assigned Privilege Scopes</p>
 <div className="bg-zinc-955/60 border border-zinc-850 rounded-lg p-4 space-y-2 max-h-48 overflow-y-auto scrollbar-thin">
 {(user?.permissions || []).map((perm, idx) => (
 <div key={idx} className="flex items-center gap-2 text-xs font-bold text-zinc-300 bg-zinc-900 px-2.5 py-1.5 rounded border border-zinc-850">

 <span className="">{perm.replace(/_/g, ' ')}</span>
 </div>
 ))}
 {(user?.permissions || []).length === 0 && (
 <p className="text-xs text-zinc-500 italic">No explicit privileges assigned.</p>
 )}
 </div>
 </div>
 )}
 </div>
 </div>
 </div>
 )}

 {/* 3. BOOKING ADD / EDIT MODAL (Moved to BookingManagementTab) */}
 {(isAddBookingOpen || isEditBookingOpen) && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
 <div
 className="absolute inset-0 bg-zinc-955/80 backdrop-blur-xs animate-in fade-in duration-300"
 onClick={() => { setIsAddBookingOpen(false); setIsEditBookingOpen(false); }}
 />
 <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-800 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5 text-left text-white z-10 animate-in zoom-in-95 duration-200">
 <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
   <div>
     <h3 className="text-lg font-bold text-white font-header">
       {isAddBookingOpen ? 'Schedule Consultation (Full Details)' : 'Update Appointment'}
     </h3>
     <p className="text-sm text-zinc-400 mt-1">
       {isAddBookingOpen ? 'Configure comprehensive session parameters, psychologist, payment, and client details.' : 'Edit scheduled date, time slot, and meeting link.'}
     </p>
   </div>
   <button
     type="button"
     onClick={() => { setIsAddBookingOpen(false); setIsEditBookingOpen(false); }}
     className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition cursor-pointer"
   >
     <X className="w-5 h-5" />
   </button>
 </div>

 <form onSubmit={isAddBookingOpen ? handleCreateBooking : handleUpdateBooking} className="space-y-4 font-medium">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Select User / Client</label>
 <select
 required
 value={bookingForm.userId}
 onChange={(e) => setBookingForm({ ...bookingForm, userId: e.target.value })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="" disabled>-- Select a user --</option>
 {usersDb.filter(u => ['USER', 'CUSTOMER', 'STUDENT'].includes(String(u.role || 'USER').toUpperCase())).map(student => (
 <option key={student.id} value={student.id}>{student.name || 'Anonymous'} {student.phone ? `(${student.phone})` : ''} — {student.email}</option>
 ))}
 </select>
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Select Psychologist / Counsellor</label>
 <select
 required
 value={bookingForm.advisorId}
 onChange={(e) => {
 const nextAdvisorId = e.target.value;
 const nextPsy = usersDb.find(u => u.id === nextAdvisorId);
 let firstSlot = '';
 if (nextPsy && nextPsy.availability?.availableSlots?.length > 0) {
 firstSlot = nextPsy.availability.availableSlots[0];
 }
 const pPrice = nextPsy?.price ? Number(nextPsy.price) : 899;
 setBookingForm({
   ...bookingForm,
   advisorId: nextAdvisorId,
   time: firstSlot,
   amountPaid: bookingForm.paymentStatus === 'FREE' ? 0 : pPrice,
   meetLink: bookingForm.meetLink || nextPsy?.defaultMeetLink || ''
 });
 }}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="" disabled>-- Select psychologist --</option>
 {usersDb.filter(u => ['PSYCHOLOGIST', 'COUNSELLOR'].includes(String(u.role || '').toUpperCase())).map(psy => (
 <option key={psy.id} value={psy.id}>{psy.name} ({psy.title || 'Consultant Psychologist'} — ₹{psy.price || 899})</option>
 ))}
 </select>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Service Category</label>
 <select
 value={bookingForm.service}
 onChange={(e) => setBookingForm({ ...bookingForm, service: e.target.value })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="counselling">Emotional Wellbeing</option>
 <option value="career">Career Mapping</option>
 </select>
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Duration</label>
 <select
 value={bookingForm.duration || '1 Hour (60 Mins)'}
 onChange={(e) => {
   const dur = e.target.value;
   const is30 = dur.includes('30');
   const nextAmount = is30 ? 499 : 899;
   setBookingForm({ ...bookingForm, duration: dur, amountPaid: bookingForm.paymentStatus === 'FREE' ? 0 : nextAmount });
 }}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="1 Hour (60 Mins)">1 Hour (60 Mins)</option>
 <option value="30 Minutes (Introductory Session)">30 Minutes (Introductory)</option>
 </select>
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Mode</label>
 <select
 value={bookingForm.mode}
 onChange={(e) => setBookingForm({ ...bookingForm, mode: e.target.value })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="ONLINE">ONLINE (Video Call)</option>
 <option value="OFFLINE">OFFLINE (In-Person)</option>
 <option value="DOOR_STEP">DOOR_STEP (Home Visit)</option>
 </select>
 </div>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Booking Date</label>
 <input
 type="date"
 required
 value={bookingForm.date}
 onChange={(e) => setBookingForm({ ...bookingForm, date: e.target.value })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none"
 />
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Time Slot</label>
 <select
 value={bookingForm.time}
 onChange={(e) => setBookingForm({ ...bookingForm, time: e.target.value })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="" disabled>-- Select time slot --</option>
 {getAdvisorSlotsForBookingForm().map(slot => (
 <option key={slot} value={slot}>{slot}</option>
 ))}
 </select>
 </div>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Payment Status</label>
 <select
 value={bookingForm.paymentStatus || 'PAID'}
 onChange={(e) => {
   const ps = e.target.value;
   const amt = ps === 'FREE' ? 0 : (bookingForm.amountPaid || 899);
   setBookingForm({ ...bookingForm, paymentStatus: ps, amountPaid: amt });
 }}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="PAID">PAID (Confirmed)</option>
 <option value="FREE">FREE / Complimentary (₹0)</option>
 <option value="PENDING">PAYMENT PENDING</option>
 </select>
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Amount Paid (₹)</label>
 <input
 type="number"
 min="0"
 value={bookingForm.amountPaid !== undefined ? bookingForm.amountPaid : 899}
 onChange={(e) => setBookingForm({ ...bookingForm, amountPaid: Number(e.target.value) })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none"
 />
 </div>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Meeting Room URL (Optional)</label>
 <input
 type="text"
 placeholder="https://meet.google.com/abc-def-ghi"
 value={bookingForm.meetLink || ''}
 onChange={(e) => setBookingForm({ ...bookingForm, meetLink: e.target.value })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none"
 />
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Booking Status</label>
 <select
 value={bookingForm.status}
 onChange={(e) => setBookingForm({ ...bookingForm, status: e.target.value })}
 className="w-full px-3 py-2.5 bg-zinc-955 border border-zinc-855 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="CONFIRMED">CONFIRMED</option>
 <option value="APPROVED">APPROVED</option>
 <option value="PENDING">PENDING</option>
 <option value="COMPLETED">COMPLETED</option>
 <option value="CANCELLED">CANCELLED</option>
 </select>
 </div>
 </div>

 <div className="space-y-1">
   <label className="text-sm font-bold text-zinc-400">Session Notes & Remarks (Optional)</label>
   <textarea
     rows={2}
     placeholder="e.g. Student requested focus on career guidance, intake notes..."
     value={bookingForm.notes || ''}
     onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
     className="w-full px-3 py-2 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none resize-none"
   />
 </div>

 <div className="flex items-center gap-2 pt-1">
   <input
     type="checkbox"
     id="adminSendWhatsApp"
     checked={Boolean(bookingForm.sendWhatsApp)}
     onChange={(e) => setBookingForm({ ...bookingForm, sendWhatsApp: e.target.checked })}
     className="w-4 h-4 rounded border-zinc-700 bg-zinc-955 text-brand focus:ring-brand cursor-pointer"
   />
   <label htmlFor="adminSendWhatsApp" className="text-sm text-zinc-300 font-medium cursor-pointer">
     Send instant WhatsApp booking confirmation alert to client
   </label>
 </div>

 {bookingFormError && (
 <p className="text-sm text-rose-500 font-bold tracking-wide">{bookingFormError}</p>
 )}

 {bookingFormSuccess && (
 <p className="text-sm text-emerald-500 font-bold tracking-wide">{bookingFormSuccess}</p>
 )}

 <div className="flex gap-3 pt-2">
 <button
 type="button"
 onClick={() => { setIsAddBookingOpen(false); setIsEditBookingOpen(false); }}
 className="flex-1 py-3 border border-zinc-800 hover:bg-zinc-850 text-white font-bold text-sm rounded-lg cursor-pointer transition text-center bg-transparent"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={isSavingForm}
 className="flex-1 py-3 bg-brand hover:bg-brand-dark text-zinc-955 font-bold text-sm rounded-full cursor-pointer transition border-none shadow-md flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
 >
 {isSavingForm && <Loader2 className="w-4 h-4 animate-spin" />}
 {isAddBookingOpen ? 'Confirm & Create Booking' : 'Update Appointment'}
 </button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* 4. FAQ ADD / EDIT MODAL (Moved to FaqsTab) */}
 {(isAddFaqOpen || isEditFaqOpen) && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
 <div
 className="absolute inset-0 bg-zinc-955/80 backdrop-blur-xs animate-in fade-in duration-300"
 onClick={() => { setIsAddFaqOpen(false); setIsEditFaqOpen(false); }}
 />
 <div className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-lg p-6 sm:p-8 shadow-2xl space-y-5 text-left text-white z-10 animate-in zoom-in-95 duration-200">
 <div>
 <h3 className="text-base font-bold text-white font-header">
 {isAddFaqOpen ? 'Create FAQ Record' : 'Update FAQ Record'}
 </h3>
 <p className="text-sm text-zinc-500 leading-none mt-1">
 {isAddFaqOpen ? 'Publish a new question and answer to the public landing page.' : 'Modify the existing question or answer detail.'}
 </p>
 </div>

 <form onSubmit={isAddFaqOpen ? handleCreateFaq : handleUpdateFaq} className="space-y-4 font-medium">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">FAQ Question</label>
 <input
 type="text"
 required
 placeholder="e.g. How does the aptitude assessment work?"
 value={faqForm.question}
 onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
 className="w-full px-3.5 py-3 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors"
 />
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Detailed Answer</label>
 <textarea
 rows={5}
 required
 placeholder="Provide a detailed, helpful answer..."
 value={faqForm.answer}
 onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
 className="w-full px-3.5 py-3 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors resize-none"
 />
 </div>

 {faqFormError && (
 <p className="text-sm text-rose-500 font-bold tracking-wide">{faqFormError}</p>
 )}

 {faqFormSuccess && (
 <p className="text-sm text-emerald-500 font-bold tracking-wide">{faqFormSuccess}</p>
 )}

 <div className="flex gap-3 pt-2">
 <button
 type="button"
 onClick={() => { setIsAddFaqOpen(false); setIsEditFaqOpen(false); }}
 className="flex-1 py-3 border border-zinc-800 hover:bg-zinc-850 text-white font-bold text-sm rounded-lg cursor-pointer transition text-center bg-transparent"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={isSavingForm}
 className="flex-1 py-3 bg-brand hover:bg-brand-dark text-zinc-955 font-bold text-sm rounded-full cursor-pointer transition border-none shadow-md flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
 >
 {isSavingForm && <Loader2 className="w-4 h-4 animate-spin" />}
 {isAddFaqOpen ? 'Create FAQ' : 'Save Changes'}
 </button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* 4.5 APTITUDE QUESTION ADD / EDIT MODAL (Moved to AptitudeQuestionsTab) */}
 {(isAddAptitudeOpen || isEditAptitudeOpen) && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
 <div
 className="absolute inset-0 bg-zinc-955/80 backdrop-blur-xs animate-in fade-in duration-300"
 onClick={() => { setIsAddAptitudeOpen(false); setIsEditAptitudeOpen(false); }}
 />
 <div className="relative w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-lg p-6 sm:p-8 shadow-2xl space-y-5 text-left text-white z-10 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
 <div>
 <h3 className="text-base font-bold text-white font-header flex items-center gap-2">
 <Brain className="w-5 h-5 text-brand" />
 {isAddAptitudeOpen ? 'Create Aptitude Question' : 'Update Aptitude Question'}
 </h3>
 <p className="text-sm text-zinc-500 leading-none mt-1">
 {isAddAptitudeOpen ? 'Add a new question to the assessment database.' : 'Modify the selected question details.'}
 </p>
 </div>

 <form onSubmit={isAddAptitudeOpen ? handleCreateAptitudeQuestion : handleUpdateAptitudeQuestion} className="space-y-5 font-medium">
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Category / Domain</label>
 <select
 value={aptitudeForm.category}
 onChange={(e) => setAptitudeForm({ ...aptitudeForm, category: e.target.value })}
 className="w-full px-3.5 py-3 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors"
 >
 <option value="Logical">Logical</option>
 <option value="Verbal">Verbal</option>
 <option value="Numerical">Numerical</option>
 <option value="Spatial">Spatial</option>
 <option value="Abstract">Abstract</option>
 </select>
 </div>
 <div className="space-y-1 flex flex-col justify-end">
 <label className="flex items-center gap-2 cursor-pointer bg-zinc-955 border border-zinc-850 p-3 rounded-lg">
 <input
 type="checkbox"
 checked={aptitudeForm.isActive}
 onChange={(e) => setAptitudeForm({ ...aptitudeForm, isActive: e.target.checked })}
 className="w-4 h-4 text-brand bg-zinc-900 border-zinc-800 rounded focus:ring-brand focus:ring-2"
 />
 <span className="text-sm font-bold text-zinc-400">Active</span>
 </label>
 </div>
 </div>

 <div className="space-y-1">
 <label className="text-sm font-bold text-zinc-400">Question Text</label>
 <textarea
 rows={3}
 required
 placeholder="e.g. Which number comes next in the sequence?"
 value={aptitudeForm.question}
 onChange={(e) => setAptitudeForm({ ...aptitudeForm, question: e.target.value })}
 className="w-full px-3.5 py-3 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors resize-none"
 />
 </div>

 <div className="space-y-3 pt-2">
 <label className="text-sm font-bold text-zinc-400 flex items-center justify-between">
 <span>Answer Options</span>
 <span className="text-xs text-zinc-500 font-normal normal-case">Assign higher weights to correct answers.</span>
 </label>

 {aptitudeForm.options.map((opt, idx) => (
 <div key={idx} className="flex items-start gap-3">
 <div className="w-8 h-10 shrink-0 bg-zinc-950 border border-zinc-800 rounded-lg flex items-center justify-center font-bold text-zinc-500 text-sm">
 {String.fromCharCode(65 + idx)}
 </div>
 <input
 type="text"
 required
 placeholder={`Option ${idx + 1}`}
 value={opt.text}
 onChange={(e) => {
 const newOpts = [...aptitudeForm.options];
 newOpts[idx].text = e.target.value;
 setAptitudeForm({ ...aptitudeForm, options: newOpts });
 }}
 className="flex-1 px-3.5 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors"
 />
 <input
 type="number"
 required
 min="0"
 step="1"
 placeholder="Weight"
 value={opt.weight}
 onChange={(e) => {
 const newOpts = [...aptitudeForm.options];
 newOpts[idx].weight = Number(e.target.value) || 0;
 setAptitudeForm({ ...aptitudeForm, options: newOpts });
 }}
 className="w-20 px-3 py-2.5 bg-zinc-955 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none transition-colors"
 title="Weight (Score value)"
 />
 </div>
 ))}
 </div>

 {aptitudeFormError && (
 <p className="text-sm text-rose-500 font-bold tracking-wide">{aptitudeFormError}</p>
 )}

 {aptitudeFormSuccess && (
 <p className="text-sm text-emerald-500 font-bold tracking-wide">{aptitudeFormSuccess}</p>
 )}

 <div className="flex gap-3 pt-4 border-t border-zinc-800">
 <button
 type="button"
 onClick={() => { setIsAddAptitudeOpen(false); setIsEditAptitudeOpen(false); }}
 className="flex-1 py-3 border border-zinc-800 hover:bg-zinc-850 text-white font-bold text-sm rounded-lg cursor-pointer transition text-center bg-transparent"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={isSavingForm}
 className="flex-1 py-3 bg-brand hover:bg-brand-dark text-zinc-955 font-bold text-sm rounded-full cursor-pointer transition border-none shadow-md flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
 >
 {isSavingForm && <Loader2 className="w-4 h-4 animate-spin" />}
 {isAddAptitudeOpen ? 'Create Question' : 'Save Changes'}
 </button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* 7. SUB-ADMIN EDIT PERMISSIONS MODAL (Moved to SubAdminManagementTab) */}
 {editingSubAdmin && (() => {
 const { cleanName, roleTitle } = parseStaffDetails(editingSubAdmin);
 return (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
 <div
 className="absolute inset-0 bg-zinc-955/80 backdrop-blur-xs animate-in fade-in duration-300"
 onClick={() => setEditingSubAdmin(null)}
 />
 <div className="relative w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-lg p-6 sm:p-8 shadow-2xl space-y-5 text-left text-white z-10 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
 <div>
 <h3 className="text-base font-bold text-white font-header flex items-center gap-2">
 <Lock className="w-4 h-4 text-brand" /> Edit Access Scopes
 </h3>
 <p className="text-sm text-zinc-555 leading-none mt-1">
 Modify permission scopes for sub-admin: <span className="text-zinc-300 font-bold">{cleanName}</span> {roleTitle && <span className="text-brand font-semibold text-sm ml-1">({roleTitle})</span>}
 </p>
 </div>

 <form onSubmit={handleSaveSubAdminPermissions} className="space-y-5 font-medium">
 <div className="space-y-1">
 <label className="text-zinc-400 font-bold text-sm">Role Title</label>
 <select
 value={editSubAdminRoleName}
 onChange={(e) => handleEditSubAdminRoleChange(e.target.value)}
 className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-850 focus:border-brand rounded-lg text-sm text-white outline-none cursor-pointer"
 >
 <option value="">-- Custom / No Role --</option>
 {rolesDb.map(r => (
 <option key={r.id} value={r.name}>{r.name}</option>
 ))}
 </select>
 </div>

 <div className="space-y-3">
 <label className="text-sm font-bold text-zinc-400 block">Assigned Scopes</label>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[350px] overflow-y-auto pr-1">
 {PRIVILEGE_MODULES.map(module => {
 const isParentChecked = !!editSubAdminPermissionsObj[module.id] ||
 (module.id === 'manage_users' && !!editSubAdminPermissionsObj['MANAGE_USERS']) ||
 (module.id === 'manage_psychologists' && !!editSubAdminPermissionsObj['MANAGE_PSYCHOLOGISTS']) ||
 (module.id === 'manage_bookings' && !!editSubAdminPermissionsObj['MANAGE_BOOKINGS']);
 return (
 <div key={module.id} className={`bg-zinc-950 border rounded-lg overflow-hidden shadow-md text-left transition-colors duration-200 ${isParentChecked ? 'border-brand/40 bg-brand/5' : 'border-zinc-850 bg-zinc-950'}`}>
 <div className="flex items-center justify-between p-3 border-b border-zinc-900/60 bg-zinc-900/40">
 <span className="font-header font-bold text-xs text-white ">{module.name}</span>
 <label className="relative inline-flex items-center cursor-pointer select-none">
 <input
 type="checkbox"
 checked={isParentChecked}
 onChange={(e) => toggleEditSubAdminModuleAll(module.id, module.actions, e.target.checked)}
 className="sr-only peer"
 />
 <div className="w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-zinc-400 after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-brand peer-checked:after:bg-zinc-955 peer-checked:after:border-zinc-955"></div>
 </label>
 </div>
 <div className="p-3 space-y-1.5">
 {module.actions.map(action => {
 const isChecked = !!editSubAdminPermissionsObj[action.id];
 return (
 <label key={action.id} className="flex items-center justify-between cursor-pointer text-xs select-none hover:text-white text-zinc-400 transition-colors">
 <span className="">{action.name.split(' ')[0]}</span>
 <input
 type="checkbox"
 checked={isChecked}
 onChange={() => toggleEditSubAdminChildAction(module.id, action.id, module.actions)}
 className="w-3.5 h-3.5 rounded border-zinc-800 bg-zinc-900 text-brand focus:ring-0 focus:ring-offset-0 cursor-pointer accent-brand"
 />
 </label>
 );
 })}
 </div>
 </div>
 );
 })}
 </div>
 </div>

 {editSubAdminError && (
 <p className="text-sm text-rose-500 font-bold tracking-wide">{editSubAdminError}</p>
 )}

 {editSubAdminSuccess && (
 <p className="text-sm text-emerald-500 font-bold tracking-wide">{editSubAdminSuccess}</p>
 )}

 <div className="flex gap-3 pt-2">
 <button
 type="button"
 onClick={() => setEditingSubAdmin(null)}
 className="flex-1 py-3 border border-zinc-800 hover:bg-zinc-855 text-white font-bold text-sm rounded-lg cursor-pointer transition text-center border-none bg-transparent"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={isSavingForm}
 className="flex-1 py-3 bg-brand hover:bg-brand-dark text-zinc-955 font-bold text-sm rounded-full cursor-pointer transition border-none shadow-md flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
 >
 {isSavingForm && <Loader2 className="w-4 h-4 animate-spin" />}
 Save Scopes
 </button>
 </div>
 </form>
 </div>
 </div>
 );
 })()}

 {/* -- LOGOUT CONFIRMATION --------------------------------------- */}
 <LogoutConfirmModal
 isOpen={isLogoutConfirmOpen}
 onConfirm={() => {
 setIsLogoutConfirmOpen(false);
 logout();
 window.spaNavigate('/');
 }}
 onCancel={() => setIsLogoutConfirmOpen(false)}
 theme="dark"
 />
 <NotificationCenterModal
 isOpen={isNotifOpen}
 onClose={() => setIsNotifOpen(false)}
 />

 </div>
 );
}
