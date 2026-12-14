import { useEffect, useState } from 'react';
import { AuthField } from '@/components/auth/AuthField';
import { AuthFormError } from '@/components/auth/AuthFormError';
import { AuthHeading } from '@/components/auth/AuthHeading';
import { AuthSubmitButton } from '@/components/auth/AuthSubmitButton';
import { clearApiCacheIfNearQuota, emailIsValid, freeRoomForSessionWrite } from '@/lib/auth';
import { authLinkClass } from '@/lib/authUi';
import { getRedirectTarget } from '@/lib/routes';
import { supabase } from '@/lib/supabase';

const signInError = message => {
  if (message.includes('Invalid login credentials')) return 'Email or password is wrong.';
  if (message.includes('Email not confirmed')) return 'Confirm your email first — the link is in your inbox.';
  return message;
};

// `admin`: the admin deployment's sign-in, which has no password reset.
export const LoginForm = ({ admin = false }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Log in — WaxTree';
    clearApiCacheIfNearQuota();
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) window.location.href = getRedirectTarget();
    });
  }, []);

  const submit = async event => {
    event.preventDefault();
    const nextErrors = {};
    const normalizedEmail = email.trim();
    if (!normalizedEmail) nextErrors.email = 'Enter your email';
    else if (!emailIsValid(normalizedEmail)) nextErrors.email = 'That email doesn’t look right';
    if (!password) nextErrors.password = 'Enter your password';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;

    freeRoomForSessionWrite();
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    if (error) {
      setSubmitting(false);
      setFormError(signInError(error.message));
      return;
    }

    // signInWithPassword() resolving does NOT guarantee the session landed
    // in localStorage — a fresh page load can read it a beat before it's
    // actually there, producing an instant sign-in -> bounced-back loop.
    let verified = null;
    for (let attempt = 0; attempt < 3 && !verified; attempt++) {
      if (attempt) await new Promise(resolve => setTimeout(resolve, 250));
      verified = (await supabase.auth.getSession()).data.session;
    }
    if (!verified) {
      setSubmitting(false);
      setFormError("Signed in, but your browser couldn't save the session (storage may be full). Try clearing some space or a different browser.");
      return;
    }
    window.location.href = getRedirectTarget();
  };

  return (
    <>
      <AuthHeading title="Log in" />
      <form onSubmit={submit} noValidate className="flex w-full flex-col items-center">
        <AuthField
          id="login-email" label="Email" className="mt-[30px]"
          type="email" autoComplete="email" required placeholder="you@crate.fm"
          value={email} onChange={event => { setEmail(event.target.value); setErrors(current => ({ ...current, email: '' })); }}
          invalid={!!errors.email} message={errors.email}
        />
        <AuthField
          id="login-password" label="Password" className="mt-5"
          autoComplete="current-password" required placeholder="Your password"
          value={password} onChange={event => { setPassword(event.target.value); setErrors(current => ({ ...current, password: '' })); }}
          reveal={{ shown: showPassword, onToggle: () => setShowPassword(shown => !shown) }}
          invalid={!!errors.password} message={errors.password}
        />
        {!admin && <a href="/reset-password" className={`mt-3.5 self-end leading-none ${authLinkClass}`}>Forgot your password?</a>}
        <AuthSubmitButton busy={submitting} label="Log in" busyLabel="Signing in…" className="mt-7 h-[54px] w-[84%]" />
        <AuthFormError>{formError}</AuthFormError>
      </form>
    </>
  );
};
