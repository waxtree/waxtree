import { authErrorText } from '@/lib/authUi';

// Form-level error of an auth screen (wrong password, network trouble…),
// announced politely to screen readers. Stays in the page (zero height)
// when there is nothing to say, so the first message is announced too.
export const AuthFormError = ({ children, className = 'mt-4' }) => (
  <p aria-live="polite" className={`max-w-[300px] text-center text-[14px] leading-[1.45] empty:mt-0 ${authErrorText} ${className}`}>{children}</p>
);
