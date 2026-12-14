import { useEffect, useRef } from 'react';

// The auth screens' decorative motion (spinning vinyl, breathing asterisk,
// bobbing omino, swaying leaf, falling vinyls), ported from the Claude
// Design mockups' CSS keyframes to the Web Animations API so no new CSS
// file or global stylesheet is needed. Each step eases like the mockups'
// `ease-in-out` keyframes did. prefers-reduced-motion turns all of it off.
const easeInOut = 'ease-in-out';

export const AUTH_MOTION = {
  spinSlow: { keyframes: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], options: { duration: 48000, iterations: Infinity, easing: 'linear' } },
  breathe: {
    keyframes: [
      { opacity: 0.34, transform: 'scale(1)', easing: easeInOut },
      { opacity: 0.7, transform: 'scale(1.07)', easing: easeInOut },
      { opacity: 0.34, transform: 'scale(1)' },
    ],
    options: { duration: 7000, iterations: Infinity },
  },
  bob: {
    keyframes: [
      { transform: 'translateY(0) rotate(-2deg)', easing: easeInOut },
      { transform: 'translateY(-12px) rotate(2deg)', easing: easeInOut },
      { transform: 'translateY(0) rotate(-2deg)' },
    ],
    options: { duration: 6000, iterations: Infinity },
  },
  sway: {
    keyframes: [
      { transform: 'rotate(-7deg)', easing: easeInOut },
      { transform: 'rotate(8deg)', easing: easeInOut },
      { transform: 'rotate(-7deg)' },
    ],
    options: { duration: 8000, iterations: Infinity },
  },
};

// wtFall from the mockups: fades in over the first 12%, falls `distance`
// pixels while turning 220deg, fades out at the bottom.
export const fallMotion = (distance, duration, delay) => ({
  keyframes: [
    { transform: 'translateY(-60px) rotate(0deg)', opacity: 0 },
    { opacity: 0.75, offset: 0.12 },
    { transform: `translateY(${distance}px) rotate(220deg)`, opacity: 0 },
  ],
  options: { duration, delay, iterations: Infinity, easing: 'linear' },
});

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Runs one looping animation on the returned ref's element for as long as
// it is mounted.
export const useAuthMotion = motion => {
  const ref = useRef(null);
  const { keyframes, options } = motion;
  useEffect(() => {
    const element = ref.current;
    if (!element?.animate || prefersReducedMotion()) return undefined;
    const animation = element.animate(keyframes, options);
    return () => animation.cancel();
  }, [keyframes, options]);
  return ref;
};
