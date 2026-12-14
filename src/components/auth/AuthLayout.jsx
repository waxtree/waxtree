import { useRef } from 'react';
import { CookieBanner, ThemeFrame } from '@/components/AppChrome';
import { AuthBackground } from '@/components/auth/AuthBackground';
import { AuthFrame } from '@/components/auth/AuthFrame';
import { AUTH_DECOR, authFont } from '@/lib/authUi';
import { useKameronFont } from '@/lib/useKameronFont';

// Frame sizes per screen, from the mockups (login/reset 652px, register 880px).
const FRAMES = {
  compact: { height: 'h-[652px]', scaledHeight: 'h-[calc(652px*var(--wt-fit))]', content: 'top-[-4px] px-[88px] pt-[100px] pb-[52px]' },
  tall: { height: 'h-[880px]', scaledHeight: 'h-[calc(880px*var(--wt-fit))]', content: 'px-[88px] pt-[118px]' },
};

// Shared shell of the auth screens (Claude Design, 2026-12): green radial
// background with parallax decorations, top bar with the logo and a short
// question + pill link, and the drawn frame the form sits in.
export const AuthLayout = ({ size = 'compact', question, actionLabel, actionHref, children }) => {
  useKameronFont();
  const rootRef = useRef(null);
  const decor = AUTH_DECOR[size];

  // Mouse parallax (max 13px / 9px), written straight to CSS variables so
  // moving the mouse doesn't re-render the form.
  const onMouseMove = event => {
    const root = rootRef.current;
    const rect = root.getBoundingClientRect();
    root.style.setProperty('--wt-px', Math.round(((event.clientX - rect.left) / rect.width - 0.5) * -26));
    root.style.setProperty('--wt-py', Math.round(((event.clientY - rect.top) / rect.height - 0.5) * -18));
  };

  return (
    <div
      ref={rootRef}
      onMouseMove={onMouseMove}
      className={`relative h-dvh overflow-clip bg-[radial-gradient(120%_80%_at_50%_50%,#B1F678_0%,#8EC660_79%,#689046_100%)] text-[#1C7550] ${authFont} [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-[3px] [&_:focus-visible]:outline-[#0f4d33]`}
    >
      <AuthBackground decor={decor} />
      <div className="relative z-[2] flex h-dvh flex-col">
        <header className="flex flex-none items-center justify-between gap-4 px-[46px] py-5 max-sm:px-5">
          <a href="/" aria-label="Waxtree home" className="flex items-center">
            <img src="/auth/wt-logo.svg" alt="" className="w-14 max-sm:w-11" />
          </a>
          {actionHref && (
            <div className="flex items-center gap-3.5">
              {question && <span className="text-sm text-[#0f4d33] max-sm:hidden">{question}</span>}
              <a href={actionHref} className="flex h-11 items-center justify-center whitespace-nowrap rounded-[22px] border-[1.5px] border-[#0f4d33] px-[22px] text-[15px] font-bold text-[#0f4d33] transition hover:-translate-y-px hover:bg-[rgba(15,77,51,.08)]">
                {actionLabel}
              </a>
            </div>
          )}
        </header>
        <AuthFrame frame={FRAMES[size]} ominoClass={decor.omino}>
          {children}
        </AuthFrame>
      </div>
      {/* The banner takes its colors from the app's light palette. */}
      <ThemeFrame theme="light" className="contents">
        <CookieBanner />
      </ThemeFrame>
    </div>
  );
};
