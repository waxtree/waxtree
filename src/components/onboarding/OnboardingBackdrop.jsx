// The auth screens' hand-drawn kit, kept to the edges so the questions stay
// the focus: the vinyl half off the bottom-left, the asterisk up top-right.
// Flat paper behind them, no blurred blobs.
export const OnboardingBackdrop = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden max-md:hidden" aria-hidden="true">
    <img src="/auth/kit/vinyl.png" alt="" className="absolute -bottom-28 -left-28 w-[340px] opacity-60" />
    <img src="/auth/kit/asterisk.png" alt="" className="absolute right-[8%] top-24 w-14 opacity-70" />
  </div>
);
