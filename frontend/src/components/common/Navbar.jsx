import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom'; //
import { useAuth } from '../../context/AuthContext';
import LogoutConfirmModal from './LogoutConfirmModal';
import NotificationCenterModal from './NotificationCenterModal';
import BrandIcon from './BrandIcon';
import { useScrollLock } from '../../utils/scrollLock';
import ApiService from '../../services/api';
import { isNotificationUnread } from '../../services/notificationHelper';
import { Menu, X, User, Phone, Bell } from 'lucide-react';

export default function Navbar({ navigateToSection, currentView, onOpenAuth, onOpenBooking, siteName, siteSettings }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user, logout } = useAuth() || {}; //
  const userId = user?.id || user?._id;
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 15);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Drawer open: freeze the page behind it. Restoring happens on unmount too,
  // so navigating away mid-drawer can never leave the site locked.
  useScrollLock(mobileMenuOpen);

  const [activeSection, setActiveSection] = useState('home'); //

  useEffect(() => {
    if (location.pathname !== '/') return;

    const sectionIds = ['home', 'experts', 'about', 'faqs', 'blog', 'inquiry'];
    const handleScrollSection = () => {
      const scrollPos = window.scrollY + 160;
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el) {
          const top = el.offsetTop;
          const height = el.offsetHeight;
          if (scrollPos >= top && scrollPos < top + height) {
            setActiveSection(id);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScrollSection, { passive: true });
    handleScrollSection();
    return () => window.removeEventListener('scroll', handleScrollSection); //
  }, [location.pathname]);

  useEffect(() => {
    if (!userId) {
      setUnreadCount(0);
      return;
    }
    let isMounted = true;
    const updateBadge = (list) => {
      if (!isMounted || !Array.isArray(list)) return;
      setUnreadCount(list.filter((n) => isNotificationUnread(n, userId)).length);
    };
    ApiService.getNotifications().then((res) => {
      if (res?.success && Array.isArray(res.data)) updateBadge(res.data);
    }).catch(() => {});
    const onNotifSync = (e) => {
      if (Array.isArray(e?.detail)) updateBadge(e.detail);
      else {
        ApiService.getNotifications().then((res) => {
          if (res?.success && Array.isArray(res.data)) updateBadge(res.data);
        }).catch(() => {});
      }
    };
    window.addEventListener('behold_notifications_updated', onNotifSync);
    return () => {
      isMounted = false;
      window.removeEventListener('behold_notifications_updated', onNotifSync);
    };
  }, [userId]);

  const goTo = (section) => {
    setMobileMenuOpen(false);
    if (section.startsWith('/')) {
      navigate(section);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // Scroll on the current page when the section exists here, otherwise fall back
    // to the app-level navigation helper (which knows about cross-page routes).
    const el = typeof document !== 'undefined' ? document.getElementById(section) : null;
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top, behavior: 'smooth' });
      return;
    }
    navigateToSection?.(section);
  };

  const handleLogoClick = () => {
    setMobileMenuOpen(false);
    if (location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigateToSection?.('top');
    }
  };

  const handleProfileClick = () => {
    setMobileMenuOpen(false);
    if (!user) {
      onOpenAuth?.();
      return;
    }
    const role = user.role?.toUpperCase();
    if (role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'SUB_ADMIN') navigate('/admin');
    else if (role === 'PSYCHOLOGIST' || role === 'COUNSELLOR') navigate('/counsellor');
    else navigate('/profile');
  };

  const whatsappUrl = (() => {
    const input = siteSettings?.whatsapp; //
    if (!input || input === '#') return 'https://wa.link/4jpzfq';
    const str = String(input).trim();
    if (str.startsWith('http')) return str;
    const digits = str.replace(/\D/g, '');
    if (digits.length === 10) return `https://wa.me/91${digits}`;
    if (digits.length > 10) return `https://wa.me/${digits}`;
    return 'https://wa.link/4jpzfq';
  })();

  const isHome = location.pathname === '/';
  
  const navLinks = [
    {
      label: 'Home',
      action: () => goTo('home'),
      isActive: isHome && (!activeSection || activeSection === 'home'),
    },
    {
      label: 'Services',
      action: () => goTo('/booking'),
      isActive: location.pathname === '/booking',
    },
    {
      label: 'Psychologists',
      action: () => goTo('/psychologists'),
      isActive: location.pathname.startsWith('/psychologists') || location.pathname.startsWith('/advisor'),
    },
    {
      label: 'About Us',
      action: () => goTo('/about'),
      isActive: location.pathname === '/about',
    },
    {
      label: 'Contact',
      action: () => goTo('/contact'),
      isActive: location.pathname === '/contact',
    },
  ];
 
  const navRefs = useRef([]);
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0, opacity: 0 });
  const [hoverBar, setHoverBar] = useState({ left: 0, width: 0, visible: false });

  const activeIndex = navLinks.findIndex((link) => link.isActive);

  useEffect(() => { //
    if (activeIndex < 0) {
      setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
      return undefined;
    }

    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const targetEl = navRefs.current[activeIndex];
        if (!targetEl) return;
        setIndicatorStyle({
          left: targetEl.offsetLeft,
          width: targetEl.offsetWidth,
          opacity: 1,
        });
      });
    };

    measure();
    window.addEventListener('resize', measure);
    if (document.fonts?.ready) document.fonts.ready.then(measure).catch(() => {});

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
    };
  }, [activeIndex, location.pathname, activeSection]);

  return (
    <>
      {/* Classic Clean Fixed Header - Luxury Editorial Aesthetic */}
      {(() => {
        const isHomeTop = location.pathname === '/' && !isScrolled;

        return (
          <header
            className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${location.pathname === '/profile' ? 'hidden md:block' : ''} ${location.pathname === '/' ? 'bh-home-nav' : ''} ${isScrolled ? 'is-scrolled' : ''} ${isHomeTop
              ? 'bg-transparent border-none shadow-none text-[#0e1111]'
              : 'bg-white/90 backdrop-blur-md border-b border-[#e6dfd0]/60 shadow-sm text-[#0e1111]'
              }`}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">

              {/* Mobile/Tablet Left Controls: Hamburger Menu Trigger + Brand Title Logo */}
              <div className="flex items-center gap-2 sm:gap-3 lg:hidden">
                <button
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open Navigation Drawer"
                  className="group flex h-10 w-10 items-center justify-center rounded-lg transition-all duration-300 ease-spring cursor-pointer border-none bg-[#f1eadc]/80 hover:bg-[#e6dfd0] active:scale-90 text-[#0e1111]"
                >
                  <Menu className="w-5 h-5 text-[#0e1111] transition-transform duration-300 ease-spring group-hover:rotate-90 group-active:scale-90" />
                </button>

                <button
                  onClick={handleLogoClick}
                  className="flex items-center gap-1.5 text-left bg-transparent border-none cursor-pointer p-0"
                >
                  <span className="text-xl sm:text-2xl font-black text-[#0e1111] uppercase tracking-tight">
                    {(siteName || 'BEHOLD').replace(/\.$/, '')}
                    <span className="text-[#0e7490] font-black">.</span>
                  </span>
                </button>
              </div>

              {/* Desktop Brand Title Logo (visible on lg+) */}
              <button
                onClick={handleLogoClick}
                className="hidden lg:flex items-center gap-2 text-left bg-transparent border-none cursor-pointer p-0"
              >
                <span className="text-2xl sm:text-3xl font-black text-[#0e1111] uppercase tracking-tight">
                  {(siteName || 'BEHOLD').replace(/\.$/, '')}
                  <span className="text-[#0e7490] font-black">.</span>
                </span>
              </button>

              {/* Desktop Nav Links - Smooth Sliding Underline Indicator */}
              <nav className="hidden lg:flex items-center gap-7 xl:gap-9 relative py-1" onMouseLeave={() => setHoverBar((prev) => ({ ...prev, visible: false }))}>
                {/* Ghost indicator that previews the link you are about to open */}
                <span
                  className="absolute bottom-0 h-[2.5px] rounded-full bg-[#0e7490] pointer-events-none transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{
                    left: `${hoverBar.left}px`,
                    width: `${hoverBar.width}px`,
                    opacity: hoverBar.visible ? 0.3 : 0,
                  }}
                />

                {/* Smooth Sliding Active Underline Indicator Bar */}
                <span
                  className="absolute bottom-0 h-[2.5px] bg-[#0e7490] rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none"
                  style={{
                    left: `${indicatorStyle.left}px`,
                    width: `${indicatorStyle.width}px`,
                    opacity: indicatorStyle.opacity,
                  }}
                />

                {navLinks.map(({ label, action }, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={label}
                      ref={(el) => (navRefs.current[idx] = el)}
                      onClick={action}
                      onMouseEnter={(e) => {
                        if (idx === activeIndex) { setHoverBar((prev) => ({ ...prev, visible: false })); return; }
                        setHoverBar({ left: e.currentTarget.offsetLeft, width: e.currentTarget.offsetWidth, visible: true });
                      }}
                      onFocus={(e) => {
                        if (idx === activeIndex) return;
                        setHoverBar({ left: e.currentTarget.offsetLeft, width: e.currentTarget.offsetWidth, visible: true });
                      }}
                      onBlur={() => setHoverBar((prev) => ({ ...prev, visible: false }))}
                      className={`text-sm font-medium tracking-wide transition-all duration-200 bg-transparent cursor-pointer py-1 px-1 rounded-md border-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e7490] ${isActive
                        ? 'text-[#0e7490] font-semibold'
                        : 'text-[#3c4747] hover:text-[#0e7490]'
                        }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </nav>

              {/* Desktop Action Buttons — one shared 40px control height so the row lines up */}
              <div className="hidden lg:flex items-center gap-2.5">
                {siteSettings?.contactPhone && (
                  <a
                    href={`tel:${String(siteSettings.contactPhone).replace(/[^\d+]/g, '')}`}
                    data-nav-phone=""
                    className="hidden xl:inline-flex h-10 items-center gap-2 rounded-lg border border-[#DED8C9] bg-white/70 px-3.5 text-xs font-semibold tabular-nums text-[#0E1111] no-underline transition-all duration-200 hover:border-[#0E7490]/60 hover:bg-white hover:text-[#0B5C73] active:scale-[0.98]"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#0E7490]" />
                    {siteSettings.contactPhone}
                  </a>
                )}
              
                <button
                  onClick={() => { onOpenBooking(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  data-nav-book=""
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0E7490] px-5 text-sm font-semibold text-white shadow-sm transition-all cursor-pointer border-none hover:bg-[#0B5C73] hover-scale-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7490] focus-visible:ring-offset-2"
                >
                  Book Session
                </button>

                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsNotifOpen(true)}
                      aria-label="Notifications"
                      title="Notifications"
                      className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e6dfd0]/80 bg-white/90 text-[#0e1111] shadow-xs transition-all hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e7490] focus-visible:ring-offset-2"
                    >
                      <Bell className="h-4 w-4 text-[#0E7490]" />
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={handleProfileClick}
                    title={`Logged in as ${user.name || user.email}`}
                    aria-label="User Profile"
                    data-nav-profile=""
                    className="inline-flex h-10 items-center gap-2.5 rounded-lg px-2 py-1 transition-all cursor-pointer border shrink-0 bg-white/90 hover:bg-white text-[#0e1111] border-[#e6dfd0]/80 shadow-xs hover-scale-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e7490] focus-visible:ring-offset-2"
                  >
                    <div className="w-7 h-7 rounded-sm overflow-hidden shrink-0 bg-[#0e7490]/10 flex items-center justify-center border border-[#0e7490]/20">
                      {user.profilePic ? (
                        <img src={user.profilePic} alt={user.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs font-semibold text-[#0e7490] uppercase">{String(user.name || user.email || 'U').charAt(0)}</span>
                      )}
                    </div>
                    <div className="flex flex-col text-left leading-tight pr-1 hidden sm:flex">
                      <span className="text-xs font-semibold text-[#0e1111] truncate max-w-[120px]">{user.name || 'Account'}</span>
                      {user.email && <span className="text-[10px] text-[#55605f] font-medium truncate max-w-[130px]">{user.email}</span>}
                    </div>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => onOpenAuth?.()}
                    data-nav-signin=""
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-[#e6dfd0]/90 bg-white/70 px-4 text-sm font-medium text-[#0e1111] transition-all cursor-pointer hover:border-[#0e7490]/50 hover:bg-white hover:text-[#0b5c73] hover-scale-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e7490] focus-visible:ring-offset-2"
                  >
                    Sign In
                  </button>
                )}
              </div>

              {/* Mobile Right Controls: User Profile Avatar / Sign In */}
              <div className="flex items-center gap-2 lg:hidden">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsNotifOpen(true)}
                      aria-label="Notifications"
                      title="Notifications"
                      className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e6dfd0]/80 bg-white/90 text-[#0e1111] shadow-xs transition-all hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e7490] focus-visible:ring-offset-2"
                    >
                      <Bell className="h-4 w-4 text-[#0E7490]" />
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={handleProfileClick}
                    title={`Logged in as ${user.name || user.email}`}
                    aria-label="User Profile"
                    className="flex items-center gap-1.5 p-0.5 rounded-md transition-all cursor-pointer border bg-white/90 hover:bg-white text-[#0e1111] border-[#e6dfd0]/80 shadow-xs active:scale-95"
                  >
                    <div className="w-8 h-8 rounded-sm overflow-hidden shrink-0 bg-[#0e7490] flex items-center justify-center text-white font-bold text-sm shadow-xs border-2 border-white">
                      {user.profilePic ? (
                        <img src={user.profilePic} alt={user.name} className="w-full h-full object-cover" />
                      ) : (
                        <span>{String(user.name || user.email || 'U').charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                  </button>
                  </>
                ) : (
                  <button
                    onClick={() => onOpenAuth?.()}
                    className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0e7490] px-4 text-xs font-bold text-white shadow-xs transition-all duration-200 hover:bg-[#0b5c73] active:scale-95"
                  >
                    Sign In
                  </button>
                )}
              </div>

            </div>
          </header>
        );
      })()}

      {/* Mobile Slide-out Menu via Portal — stays mounted so the close motion can play */}
      {typeof document !== 'undefined' && createPortal(
        <div
          aria-hidden={!mobileMenuOpen}
          inert={!mobileMenuOpen}
          className={`bh-drawer fixed inset-0 z-[100] lg:hidden ${mobileMenuOpen ? 'is-open pointer-events-auto' : 'pointer-events-none'}`}
        >
          {/* Backdrop */}
          <div
            className="bh-drawer-scrim absolute inset-0 bg-[#0e1111]/45"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Left-Side Drawer Panel */}
          <div
            className="bh-drawer-panel absolute top-0 left-0 bottom-0 w-full max-w-xs bg-white shadow-2xl p-6 flex flex-col justify-between border-r border-[#e6dfd0]"
          >
            <div>
              <div className="bh-drawer-item flex items-center justify-between pb-6 border-b border-[#e6dfd0]" style={{ '--bh-i': 0 }}>
                <span className="text-2xl font-serif font-bold text-[#0e1111] tracking-tight">
                  {(siteName || 'BEHOLD').replace(/\.$/, '')}
                  <span className="text-[#0e7490] font-bold">.</span>
                </span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-sm border-none bg-transparent p-2 text-[#55605f] transition-all duration-300 ease-spring hover:rotate-90 hover:bg-[#e6dfd0]/50 hover:text-[#0e1111] active:scale-90 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col gap-1 mt-6">
                {navLinks.map(({ label, action }, idx) => (
                  <button
                    key={label}
                    onClick={action}
                    style={{ '--bh-i': idx + 1 }}
                    className="bh-drawer-item group flex items-center gap-2.5 rounded-md border-none bg-transparent px-3 py-2.5 text-left text-sm font-medium text-[#0e1111] transition-colors duration-200 hover:bg-[#e6dfd0]/40 hover:text-[#0e7490] cursor-pointer"
                  >
                    {/* Accent bar grows out of the hinge on hover — the only
                        motion left on the row once the entrance has played. */}
                    <span className="h-4 w-0 shrink-0 rounded-full bg-[#0e7490] transition-all duration-300 ease-spring group-hover:w-1" aria-hidden="true" />
                    <span className="transition-transform duration-300 ease-spring group-hover:translate-x-0.5">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-6 border-t border-[#e6dfd0] flex flex-col gap-3">
              {user && (
                <button
                  onClick={handleProfileClick}
                  style={{ '--bh-i': navLinks.length + 1 }}
                  className="bh-drawer-item group w-full py-3 bg-[#0e1111] hover:bg-[#0e7490] text-white font-medium text-sm rounded-lg transition-colors duration-300 cursor-pointer shadow-sm text-center flex items-center justify-center gap-2 border-none"
                >
                  <User className="w-4 h-4 text-white transition-transform duration-300 ease-spring group-hover:-translate-y-0.5" />
                  <span>My Profile / Dashboard</span>
                </button>
              )}
              <button
                onClick={() => { setMobileMenuOpen(false); onOpenBooking(); }}
                style={{ '--bh-i': navLinks.length + 2 }}
                className={`bh-drawer-item w-full py-3 font-medium text-sm rounded-lg transition-colors duration-300 cursor-pointer text-center border shadow-sm ${user
                  ? 'bg-white hover:bg-[#e6dfd0]/40 text-[#0e1111] border-[#e6dfd0]'
                  : 'bg-[#0e7490] hover:bg-[#0b5c73] text-white border-[#0e7490]'
                  }`}
              >
                Book Session
              </button>
              {user ? (
                <button
                  onClick={() => { setMobileMenuOpen(false); setIsLogoutOpen(true); }}
                  style={{ '--bh-i': navLinks.length + 3 }}
                  className="bh-drawer-item w-full py-2.5 border border-rose-200 text-rose-600 font-medium text-sm rounded-lg transition-colors duration-300 bg-white hover:bg-rose-50 text-center cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  onClick={() => { setMobileMenuOpen(false); onOpenAuth?.(); }}
                  style={{ '--bh-i': navLinks.length + 3 }}
                  className="bh-drawer-item w-full py-2.5 border border-[#e6dfd0] text-[#0e1111] font-semibold text-sm rounded-lg transition-colors duration-300 bg-[#f1eadc] hover:bg-[#e6dfd0] text-center cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Logout Confirm Modal */}
      <LogoutConfirmModal
        isOpen={isLogoutOpen}
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={() => { logout(); setIsLogoutOpen(false); }}
      />

      {/* In-App Notification Center */}
      <NotificationCenterModal
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
      />
    </>
  );
}
