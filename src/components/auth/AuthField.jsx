import { authErrorText } from '@/lib/authUi';

// Browser autofill paints its own (light blue, square) background on the
// input; an inset shadow in the pill's colour covers it, and the rounded
// corners keep it inside the pill. Both spellings of the selector, for
// Safari and older Chrome.
const AUTOFILL = 'autofill:shadow-[inset_0_0_0_1000px_#E9FDD5] autofill:[-webkit-text-fill-color:#0f4d33] [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#E9FDD5] [&:-webkit-autofill]:[-webkit-text-fill-color:#0f4d33]';

// One labelled pill input of the auth screens. `size` follows the mockups:
// 'compact' (login/reset: 48px, 17px label) or 'tall' (register: 46px,
// 15px label). Pass `reveal` ({ shown, onToggle }) for a Show/Hide button
// on password fields. `message` shows under the field (errors in red, or a
// neutral hint with tone 'ok'), announced politely to screen readers.
// The message line takes no room while empty (it stays in the page so
// screen readers announce the first message too); `reserveMessage` keeps
// its height, for a hint that comes and goes while typing (no layout jump).
export const AuthField = ({ id, label, size = 'compact', invalid = false, message, tone = 'error', reserveMessage = false, reveal, className = '', ...inputProps }) => {
  const tall = size === 'tall';
  const messageId = `${id}-message`;
  return (
    <div className={`flex w-full flex-col items-start ${className}`}>
      <label htmlFor={id} className={`pl-1 font-bold leading-none text-[#0f4d33] ${tall ? 'text-[15px]' : 'text-[17px]'}`}>{label}</label>
      <span className={`relative box-border flex w-full rounded-3xl border-[1.5px] bg-[#E9FDD5] transition focus-within:border-[#0f4d33] focus-within:shadow-[0_0_0_3px_rgba(15,77,51,.15)] ${tall ? 'mt-1.5 h-[46px]' : 'mt-2 h-12'} ${invalid ? 'border-[#A2462E]' : 'border-[rgba(15,77,51,.28)]'}`}>
        <input
          id={id}
          aria-invalid={invalid || undefined}
          aria-describedby={messageId}
          className={`min-w-0 flex-1 rounded-full border-none bg-transparent pl-[22px] ${AUTOFILL} text-base font-bold text-[#0f4d33] outline-none placeholder:font-normal placeholder:text-[rgba(15,77,51,.45)] ${tall ? 'h-[43px]' : 'h-[45px]'} ${reveal ? 'pr-[70px]' : 'pr-[22px]'}`}
          {...inputProps}
          type={reveal ? (reveal.shown ? 'text' : 'password') : inputProps.type}
        />
        {reveal && (
          <button type="button" onClick={reveal.onToggle} aria-label={reveal.shown ? 'Hide password' : 'Show password'} className={`absolute h-[34px] rounded-[17px] px-3 text-[13px] text-[#165e40] hover:bg-[rgba(15,77,51,.1)] ${tall ? 'right-[5px] top-1' : 'right-1.5 top-[5px]'}`}>
            {reveal.shown ? 'Hide' : 'Show'}
          </button>
        )}
      </span>
      <span id={messageId} aria-live="polite" className={`mt-1.5 min-h-4 pl-1 text-[13px] leading-4 ${reserveMessage ? '' : 'empty:mt-0 empty:min-h-0'} ${tone === 'ok' ? 'text-[#0f4d33]' : authErrorText}`}>{message}</span>
    </div>
  );
};
