// The dark green pill submit button of the auth screens. Disabled (and
// showing `busyLabel`) while the request is running.
export const AuthSubmitButton = ({ busy, label, busyLabel, className = '' }) => (
  <button
    type="submit"
    disabled={busy}
    aria-busy={busy || undefined}
    className={`flex items-center justify-center rounded-full border-none bg-[#0f4d33] p-0 text-[20px] font-bold leading-none tracking-[.4px] text-[#CDFA9A] transition hover:-translate-y-0.5 hover:bg-[#0a3a26] active:scale-[.985] disabled:translate-y-0 disabled:cursor-wait disabled:opacity-80 ${className}`}
  >
    {busy ? busyLabel : label}
  </button>
);
