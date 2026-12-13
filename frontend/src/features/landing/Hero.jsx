import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Phone, Video, MapPin, Home as HomeIcon, UserRound } from 'lucide-react';
import SEO from '../../components/common/SEO';
import { useAuth } from '../../context/AuthContext';
import heroFallbackImage from '../../assets/header_landscape.jpg';

const getFirstText = (...values) => values.find((value) => typeof value === 'string' && value.trim())?.trim() || '';

export default function Hero({ siteSettings, navigateToSection, onOpenBooking, settingsLoaded = true }) {
  const settings = siteSettings || {};
  const navigate = useNavigate();
  const { user } = useAuth();

  // Hold a skeleton until the first settings round-trip settles so the hero
  // never paints the fallback copy and then swaps to the admin content. An
  // explicit load error is treated as settled (falls back to default copy).
  const loading = !settingsLoaded && !settings.contentLoadError;

  const headline = getFirstText(
    settings.heroTitle,
    "it's okay to be\nNot okay"
  )
    .replace(/\\n/g, '\n')
    .replace(/[{}]/g, '');

  // Admins save the tagline on two lines — every lead line renders as the
  // small cyan handwriting accent, the final line becomes the big bold
  // sans statement ("it's okay to be" / "Not okay" treatment).
  const headlineLines = headline.split('\n').map((line) => line.trim()).filter(Boolean);

  const rawDescription = getFirstText(
    settings.heroSub,
    'Professional psychological counseling, mental wellness guidance, and personal support designed to help individuals thrive with confidence and purpose.'
  );
  const description = rawDescription
    .replace(/,?\s*aptitude assessment,?\s*and\s*career mentorship/gi, '')
    .replace(/career mentorship|aptitude|cdat/gi, 'professional counselling');

  const buttonText = getFirstText(settings.heroBtnText, 'Book an Appointment');
  const eyebrow = getFirstText(settings.heroEyebrow, '').replace(/\s+/g, ' ');
  const heroImage = getFirstText(settings.heroBgImage) || heroFallbackImage;
  const phone = getFirstText(settings.contactPhone, '9400090106');
  const phoneHref = phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : 'tel:9400090106';

  const defaultStats = [
    { num: '100+', label: 'Clients Guided' },
    { num: '98%', label: 'Clarity & Peace' },
    { num: '50+', label: 'Certified Mentors' },
  ];

  const stats = (Array.isArray(settings.heroStats) && settings.heroStats.length > 0)
    ? settings.heroStats
      .filter((stat) => stat && (stat.num || stat.label))
      .map((stat) => ({
        ...stat,
        label: (stat.label || '').replace(/students/gi, 'Clients').replace(/student/gi, 'Client'),
      }))
      .slice(0, 3)
    : defaultStats;

  // The bar is built from however many stats the admin saved plus an optional
  // phone cell — the column count follows the cell count so no empty cell
  // (the beige gap colour) ever shows up.
  const statCells = stats.length + (phoneHref ? 1 : 0);
  const statsDesktopCols = statCells >= 4
    ? 'lg:grid-cols-4'
    : statCells === 3
      ? 'lg:grid-cols-3'
      : statCells === 2
        ? 'lg:grid-cols-2'
        : 'lg:grid-cols-1';
  const statCellSpan = statCells % 2 === 1 ? 'col-span-2 lg:col-span-1' : '';
  // Only the trailing cell widens on the 2-column mobile grid when the count is odd.
  const lastStatSpan = (idx) =>
    !phoneHref && statCells % 2 === 1 && idx === stats.length - 1 ? statCellSpan : '';

  // Consultation modes come straight from the admin settings — never hardcoded.
  const modes = [
    settings.enableOnline !== false && { key: 'online', label: 'Online sessions', Icon: Video },
    settings.enableOffline !== false && { key: 'centre', label: 'In-centre sessions', Icon: MapPin },
    settings.enableDoorstep !== false && { key: 'doorstep', label: 'Doorstep visits', Icon: HomeIcon },
  ].filter(Boolean);

  const handleBookClick = () => {
    if (typeof onOpenBooking === 'function') onOpenBooking();
    else {
      navigate('/booking');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAccountClick = () => {
    if (user) {
      navigate('/profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('behold:open_auth'));
    }
  };

  return (
    <>
      <SEO
        title={`${settings.siteName || 'BEHOLD'} | ${headline.replace(/\n/g, ' ')}`}
        description={description}
        canonicalUrl="https://www.behold.co.in/"
      />

      <section
        id="home"
        aria-labelledby="bh-hero-title"
        className="relative isolate w-full overflow-hidden bg-[#FBF8F1]"
        style={{
          backgroundImage: `url(${heroImage})`,
          backgroundPosition: 'center bottom',
          backgroundSize: 'cover',
          backgroundRepeat: 'no-repeat',
        }}
      >
        {/* Full-bleed watercolor landscape backdrop */}
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[center_bottom] sm:object-[center_60%]"
        />

        {/* Legibility veils — soft cream on text side, landscape artwork clear on desktop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#FBF8F1]/85 via-[#FBF8F1]/55 to-[#FBF8F1]/20 lg:bg-gradient-to-r lg:from-[#FBF8F1]/95 lg:via-[#FBF8F1]/65 lg:to-transparent/10"
        />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#FBF8F1]/80 to-transparent" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#FBF8F1] via-[#FBF8F1]/50 to-transparent" />

        <div className="relative mx-auto flex min-h-[520px] max-w-6xl flex-col justify-center px-4 pb-10 pt-24 sm:min-h-[560px] sm:px-6 sm:pt-28 lg:min-h-[600px] lg:px-8 lg:pt-32">
          <div className="mx-auto max-w-[36rem] text-center lg:mx-0 lg:text-left">
            {loading ? (
              /* Skeleton mirrors the two-voice layout so nothing shifts or
                 flashes when the admin copy arrives. */
              <div aria-hidden="true" className="animate-pulse space-y-4">
                <div className="mx-auto h-6 w-52 rounded-full bg-[#0E1111]/10 lg:mx-0" />
                <div className="mx-auto h-7 w-40 rounded-full bg-[#0E7490]/15 lg:mx-0" />
                <div className="mx-auto h-14 w-72 rounded-2xl bg-[#0E1111]/12 lg:mx-0" />
                <div className="mx-auto mt-6 space-y-2.5 lg:mx-0">
                  <div className="h-3.5 w-full max-w-md rounded-full bg-[#0E1111]/8" />
                  <div className="h-3.5 w-4/5 mx-auto max-w-md rounded-full bg-[#0E1111]/8 lg:mx-0" />
                </div>
              </div>
            ) : (
              <>
                {eyebrow && (
                  <p className="animate-in fade-in slide-in-from-bottom-4 duration-500 font-hand text-[26px] leading-none text-[#0B5C73] sm:text-[31px]">
                    {eyebrow}
                  </p>
                )}

                <h1
                  id="bh-hero-title"
                  className="animate-in fade-in slide-in-from-bottom-6 duration-700 delay-100 mt-3 text-[#0E1111]"
                >
                  {headlineLines.slice(0, -1).map((line, idx) => (
                    <span key={`${line}-${idx}`} className="font-brush-hero block text-[1.7rem] leading-[1.15] text-[#0E7490] sm:text-[1.95rem] lg:text-[2.15rem]">
                      {line}
                    </span>
                  ))}
                  <span className="font-heading mt-1.5 block text-[2.5rem] font-bold leading-[1.02] tracking-[-0.02em] sm:mt-2 sm:text-[3.25rem] lg:text-[3.75rem]">
                    {headlineLines[headlineLines.length - 1]}
                  </span>
                </h1>

                <p className="animate-in fade-in slide-in-from-bottom-4 duration-600 delay-200 mx-auto mt-5 max-w-xl text-[13.5px] leading-[1.8] text-[#3F4A49] sm:text-[15px] lg:mx-0">
                  {description}
                </p>
              </>
            )}

            <div className="animate-in fade-in slide-in-from-bottom-4 duration-600 delay-300 mt-7 flex flex-col items-stretch gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center lg:justify-start">
              <button
                type="button"
                onClick={handleBookClick}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0E7490] px-6 py-2.5 text-[13px] font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#0B5C73] active:scale-[0.99] cursor-pointer border-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7490] focus-visible:ring-offset-2"
              >
                {buttonText}
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleAccountClick}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D8D2C3] bg-white/90 px-5 py-2.5 text-[13px] font-semibold text-[#0E1111] backdrop-blur-sm transition-all duration-200 hover:border-[#0E7490]/45 hover:text-[#0B5C73] active:scale-[0.99] cursor-pointer sm:px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7490] focus-visible:ring-offset-2"
              >
                <UserRound className="h-4 w-4 text-[#0E7490]" />
                {user ? 'My Account' : 'Login / Register'}
              </button>

              <button
                type="button"
                onClick={() => {
                  navigate('/booking');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-transparent px-3 py-2.5 text-[13px] font-semibold text-[#0B5C73] underline decoration-[#0E7490]/30 decoration-1 underline-offset-4 transition-colors duration-200 hover:text-[#0E7490] hover:decoration-[#0E7490] cursor-pointer bg-transparent"
              >
                Explore Our Services
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>

            {modes.length > 0 && (
              <ul className="animate-in fade-in slide-in-from-bottom-2 duration-500 delay-400 mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 lg:justify-start">
                {modes.map(({ key, label, Icon }) => (
                  <li key={key} className="inline-flex items-center gap-2 text-[11.5px] font-medium text-[#3F4A49] sm:text-xs">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-[#0E7490] shadow-[0_1px_3px_rgba(14,17,17,0.08)]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Admin trust stats bar, sitting on the artwork */}
        {(stats.length > 0 || phoneHref) && (
          <div className="animate-in fade-in slide-in-from-bottom-8 duration-700 delay-500 relative mx-auto max-w-6xl px-4 pb-12 sm:px-6 lg:px-8">
            <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/70 bg-[#E3DCCB] shadow-[0_26px_56px_-38px_rgba(14,17,17,0.55)] ${statsDesktopCols}`}>
              {stats.map((stat, idx) => (
                <div
                  key={`${stat.label}-${idx}`}
                  className={`bg-white/90 px-4 py-4 backdrop-blur-md sm:px-6 sm:py-5 ${lastStatSpan(idx)}`}
                >
                  <dt className="sr-only">{stat.label}</dt>
                  <dd>
                    <span className="block text-[21px] font-semibold leading-none tracking-tight text-[#0E7490] sm:text-[26px]">
                      {stat.num}
                    </span>
                    <span className="mt-1.5 block text-[10px] font-semibold uppercase leading-tight tracking-[0.1em] text-[#55605F] sm:text-[10.5px]">
                      {stat.label}
                    </span>
                  </dd>
                </div>
              ))}

              {phoneHref && (
                <a
                  href={phoneHref}
                  className={`group flex min-w-0 items-center gap-3 bg-[#0E1111] px-4 py-4 no-underline transition-colors duration-200 hover:bg-[#0B5C73] sm:px-6 sm:py-5 ${statCellSpan}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-white">
                    <Phone className="h-4 w-4" />
                  </span>
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="hidden text-[9px] font-semibold uppercase leading-tight tracking-[0.14em] text-white/55 sm:block sm:text-[9.5px]">
                      Talk to our team
                    </span>
                    <span className="whitespace-nowrap text-[13px] font-semibold text-white sm:mt-0.5">{phone}</span>
                  </span>
                </a>
              )}
            </dl>
          </div>
        )}
      </section>
    </>
  );
}
