import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MobileDoctorProfile from '../mobile/MobileDoctorProfile';
import MobileHomeScreen from '../../user/components/profile/mobile/MobileHomeScreen';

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

describe('MobileDoctorProfile', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders doctor details, city, and returns zero slots on inactive days', () => {
    const todayDow = new Date().getDay();
    const tomorrowDow = (todayDow + 1) % 7;

    const advisor = {
      id: 'doc-1',
      name: 'Dr. Ananya Nair',
      role: 'Clinical Psychologist',
      city: 'Calicut, Kerala',
      price: 1200,
      availability: {
        activeDays: {
          [todayDow]: false,
          [tomorrowDow]: true,
        },
        availableSlots: ['10:00 AM', '11:30 AM'],
      },
      bookedSlots: [],
    };

    const onBack = vi.fn();
    const onBook = vi.fn();
    const onToggleBookmark = vi.fn();

    render(
      <MemoryRouter>
        <MobileDoctorProfile
          advisor={advisor}
          onBack={onBack}
          onBook={onBook}
          isBookmarked={false}
          onToggleBookmark={onToggleBookmark}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Dr. Ananya Nair')).toBeInTheDocument();
    expect(screen.getByText(/Calicut, Kerala/)).toBeInTheDocument();

    // Today is inactive -> must show 0 open slots, never fallback slots
    expect(screen.getByText('0 open slots')).toBeInTheDocument();
    expect(screen.getByText(/No open slots remaining/i)).toBeInTheDocument();

    // Switch to tomorrow (index 1, active)
    const dayButtons = screen.getAllByRole('button').filter((btn) =>
      btn.textContent?.includes('TODAY') || /^(SUN|MON|TUE|WED|THU|FRI|SAT)/.test(btn.textContent || '')
    );
    fireEvent.click(dayButtons[1]);

    expect(screen.getByText('2 open slots')).toBeInTheDocument();
    const slotBtn = screen.getByRole('button', { name: '10:00 AM' });
    fireEvent.click(slotBtn);

    fireEvent.click(screen.getByRole('button', { name: /Book Consultation/i }));
    expect(onBook).toHaveBeenCalledWith(advisor);

    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(onBack).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Bookmark' }));
    expect(onToggleBookmark).toHaveBeenCalled();

    // Portaled mobile sticky booking bar must have md:hidden so it never overlaps desktop bar
    const bookingAside = screen.getByRole('complementary');
    expect(bookingAside.className).toContain('md:hidden');
  });
});

describe('MobileHomeScreen specialty filtering & bookmark sync', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'behold_counsellors_cache',
      JSON.stringify([
        {
          id: 'c-anx',
          name: 'Dr. Anxiety Specialist',
          title: 'Clinical Psychologist',
          specialties: ['Anxiety & Stress'],
          city: 'Kochi, Kerala',
          modes: ['ONLINE'],
        },
        {
          id: 'c-coup',
          name: 'Dr. Couples Specialist',
          title: 'Relationship Therapist',
          specialties: ['Couples Counseling'],
          city: 'Kochi, Kerala',
          modes: ['ONLINE'],
        },
      ])
    );
  });

  it('filters specialists by specialty and syncs favorites with AdvisorProfile', () => {
    render(
      <MemoryRouter>
        <MobileHomeScreen
          displayName="Asha"
          onOpenBooking={vi.fn()}
          onNavigateTab={vi.fn()}
          onEnableNotifications={vi.fn()}
          onOpenFindDoctor={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Dr. Anxiety Specialist')).toBeInTheDocument();
    expect(screen.getByText('Dr. Couples Specialist')).toBeInTheDocument();

    // Tap "Couples" specialty chip
    fireEvent.click(screen.getByRole('button', { name: 'Couples' }));
    expect(screen.getByText('Dr. Couples Specialist')).toBeInTheDocument();
    expect(screen.queryByText('Dr. Anxiety Specialist')).not.toBeInTheDocument();

    // Tap "Child Care" specialty chip (0 matches) -> should show empty state, not all therapists
    fireEvent.click(screen.getByRole('button', { name: 'Child Care' }));
    expect(screen.queryByText('Dr. Couples Specialist')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reset filters/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }));
    expect(screen.getByText('Dr. Anxiety Specialist')).toBeInTheDocument();

    // Select "Couples" again and toggle favorite to verify bookmark storage sync
    fireEvent.click(screen.getByRole('button', { name: 'Couples' }));
    const favBtn = screen.getByRole('button', { name: 'Add to favorites' });
    fireEvent.click(favBtn);
    expect(JSON.parse(localStorage.getItem('behold_fav_therapists'))).toEqual(['c-coup']);
    expect(localStorage.getItem('behold_bookmarked_c-coup')).toBe('true');
  });
});
