import { useEffect, useState } from 'react';
import { AuthField } from '@/components/auth/AuthField';
import { AuthHeading } from '@/components/auth/AuthHeading';
import { AuthNotice } from '@/components/auth/AuthNotice';
import { AuthSubmitButton } from '@/components/auth/AuthSubmitButton';
import { emailIsValid } from '@/lib/auth';
import { authLinkClass } from '@/lib/authUi';
import { supabase } from '@/lib/supabase';

// Asks for a reset link. Always ends on "Check your email", whether or not
// the address has an account, so the page can't be used to probe emails.
export const ResetPasswordForm = () => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState('');

  useEffect(() => { document.title = 'Reset your password — Waxtree'; }, []);

  const submit = async event => {
    event.preventDefault();
    const normalized = email.trim();
    if (!normalized) return setError('Enter your email');
    if (!emailIsValid(normalized)) return setError('That email doesn’t look right');
    setError('');
    setSubmitting(true);
    // The link lands on /reset-password, the address already allowed in
    // Supabase's Redirect URLs; that page shows the new-password form when
    // it's opened from the link. (/update-password works too once it's
    // added to the allow list.)
    await supabase.auth.resetPasswordForEmail(normalized, { redirectTo: `${location.origin}/reset-password` });
    setSubmitting(false);
    setSentTo(normalized);
  };

  const tryAnother = () => {
    setEmail('');
    setSentTo('');
  };

  return (
    <>
      <AuthHeading title="Reset your password" size="medium" />
      {sentTo ? (
        <AuthNotice title="Check your email" note={`If there is an account for ${sentTo}, a reset link is on its way. Nothing in your inbox? Check spam.`}>
          <button type="button" onClick={tryAnother} className={`py-1.5 ${authLinkClass}`}>Try another email</button>
          <a href="/login" className={`py-1.5 ${authLinkClass}`}>Back to log in</a>
        </AuthNotice>
      ) : (
        <form onSubmit={submit} noValidate className="flex w-full flex-col items-center">
          <p className="mt-5 max-w-[300px] text-center text-[15px] leading-[1.55] text-[#165e40]">Enter the email you signed up with and we'll send you a link to choose a new password.</p>
          <AuthField
            id="reset-email" label="Email" className="mt-6"
            type="email" autoComplete="email" required placeholder="you@crate.fm"
            value={email} onChange={event => { setEmail(event.target.value); setError(''); }}
            invalid={!!error} message={error}
          />
          <AuthSubmitButton busy={submitting} label="Send reset link" busyLabel="Sending…" className="mt-7 h-[54px] w-[84%]" />
          <a href="/login" className={`mt-[18px] ${authLinkClass}`}>Back to log in</a>
        </form>
      )}
    </>
  );
};
