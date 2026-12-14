import { fallMotion } from '@/lib/useAuthMotion';

// Shared values for the auth screens (Login / Register / Reset / Update
// password), taken from the Claude Design mockups (2026-12).
export const authFont = "font-[family-name:Kameron,Georgia,serif]";
export const authLinkClass = 'text-[14px] text-[#165e40] underline underline-offset-[3px] hover:text-[#0f4d33]';
export const authErrorText = 'text-[#A2462E]';

// The falling vinyls behind every auth screen (the mockups' `petals`).
// Motions are built once here: useAuthMotion restarts an animation whenever
// it gets a new object.
const VINYLS = [
  { src: '/auth/vinyls/v1.svg', left: 'left-[8%]', width: 'w-[54px]', duration: 19000, delay: 0 },
  { src: '/auth/vinyls/v2.svg', left: 'left-[22%]', width: 'w-[36px]', duration: 26000, delay: 3000 },
  { src: '/auth/vinyls/v3.svg', left: 'left-[37%]', width: 'w-[62px]', duration: 22000, delay: 7000 },
  { src: '/auth/vinyls/v4.svg', left: 'left-[52%]', width: 'w-[42px]', duration: 29000, delay: 11000 },
  { src: '/auth/vinyls/v5.svg', left: 'left-[66%]', width: 'w-[50px]', duration: 24000, delay: 15000 },
  { src: '/auth/vinyls/v6.svg', left: 'left-[81%]', width: 'w-[34px]', duration: 31000, delay: 19000 },
  { src: '/auth/vinyls/v7.svg', left: 'left-[93%]', width: 'w-[58px]', duration: 21000, delay: 23000 },
];
const withFall = distance => VINYLS.map(vinyl => ({ ...vinyl, motion: fallMotion(distance, vinyl.duration, vinyl.delay) }));

// Login and Reset share one decoration layout; Register's taller frame
// moves the vinyl and asterisk and lets the vinyls fall a little further.
export const AUTH_DECOR = {
  compact: {
    vinyl: 'bottom-[-100px] left-[-110px] w-[378px] h-[384px]',
    asterisk: 'fixed top-[18%] left-[84%]',
    omino: 'right-[-120px] w-[130px]',
    vinyls: withFall(920),
  },
  tall: {
    vinyl: 'bottom-[-90px] left-[-70px] w-[300px]',
    asterisk: 'absolute top-[42%] left-[5%]',
    omino: 'right-[-112px] w-[120px]',
    vinyls: withFall(980),
  },
};

// Mockup 4-bar strength meter: a point each for 8+ characters, mixed case,
// a digit, and a symbol in a 12+ character password.
const STRENGTH_LABELS = ['', 'Weak', 'Getting there', 'Solid', 'Deep roots'];
export const passwordScore = password => {
  if (!password) return { score: 0, label: '' };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password) && password.length >= 12) score++;
  return { score, label: STRENGTH_LABELS[score] };
};
export const strengthBarColor = score => (score <= 1 ? 'bg-[#B5543A]' : score === 2 ? 'bg-[#B88A12]' : 'bg-[#0f4d33]');
