import { useEffect, useState } from 'react';
import { AuthField } from '@/components/auth/AuthField';
import { AuthFormError } from '@/components/auth/AuthFormError';
import { AuthHeading } from '@/components/auth/AuthHeading';
import { AuthNotice } from '@/components/auth/AuthNotice';
import { AuthSubmitButton } from '@/components/auth/AuthSubmitButton';
import { StrengthMeter } from '@/components/auth/StrengthMeter';
import { emailIsValid } from '@/lib/auth';
import { authLinkClass } from '@/lib/authUi';
import { supabase } from '@/lib/supabase';

const EMPTY = { username: '', email: '', password: '', confirm: '' };

const usernameError = username => {
  if (!username) return 'Pick a username';
  if (username.length < 3) return 'At least 3 characters';
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) return 'Letters, numbers, _ . - only';
  return '';
};

export const RegisterForm = () => {
  const [values, setValues] = useState(EMPTY);
  const [showPassword, setShowPassword] = useState(false);
  const [tried, setTried] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState('');

  useEffect(() => {
    document.title = 'Create your account — Waxtree';
    void supabase.auth.getSession().then(({ data }) => { if (data.session) window.location.href = '/app'; });
  }, []);

  const update = key => event => {
    setValues(current => ({ ...current, [key]: event.target.value }));
    setErrors(current => (current[key] ? { ...current, [key]: '' } : current));
  };
  const reveal = { shown: showPassword, onToggle: () => setShowPassword(shown => !shown) };

  // Live hint under "Confirm password", as in the design.
  const matches = values.confirm && values.confirm === values.password;
  const matchNote = !values.confirm
    ? (tried ? 'Please repeat your password' : '')
    : (matches ? 'Passwords match' : 'Passwords don’t match yet');

  const submit = async event => {
    event.preventDefault();
    const username = values.username.trim();
    const email = values.email.trim();
    const nextErrors = {};
    const badUsername = usernameError(username);
    if (badUsername) nextErrors.username = badUsername;
    if (!email) nextErrors.email = 'Enter your email';
    else if (!emailIsValid(email)) nextErrors.email = 'That email doesn’t look right';
    if (values.password.length < 8) nextErrors.password = 'At least 8 characters';
    setTried(true);
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length || !matches) return;

    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password: values.password,
      options: { data: { username }, emailRedirectTo: `${location.origin}/login` },
    });
    if (error) {
      setSubmitting(false);
      setFormError(error.message.includes('already registered') ? 'That email already has an account — log in instead.' : error.message);
      return;
    }
    if (data.session) window.location.href = '/app';
    else setSentTo(email);
  };

  const startOver = () => {
    setValues(EMPTY);
    setSentTo('');
    setSubmitting(false);
    setTried(false);
    setErrors({});
  };

  if (sentTo) {
    return (
      <>
        <AuthHeading title="Create your account" size="tall" />
        <AuthNotice className="mt-11" title="Check your email" note={`We sent a link to ${sentTo}. Open it to confirm your account, then start with one name you love.`}>
          <button type="button" onClick={startOver} className={authLinkClass}>Use a different email</button>
        </AuthNotice>
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Create your account" size="tall" />
      <form onSubmit={submit} noValidate className="flex w-full flex-col items-center">
        <AuthField
          id="register-username" label="Username" size="tall" className="mt-5"
          type="text" autoComplete="nickname" required maxLength={32} placeholder="e.g. dubdigger"
          value={values.username} onChange={update('username')}
          invalid={!!errors.username} message={errors.username}
        />
        <AuthField
          id="register-email" label="Email" size="tall" className="mt-3"
          type="email" autoComplete="email" required placeholder="you@crate.fm"
          value={values.email} onChange={update('email')}
          invalid={!!errors.email} message={errors.email}
        />
        <AuthField
          id="register-password" label="Password" size="tall" className="mt-[22px]"
          autoComplete="new-password" required minLength={8} placeholder="At least 8 characters"
          value={values.password} onChange={update('password')} reveal={reveal}
          invalid={!!errors.password} message={errors.password}
        />
        <StrengthMeter password={values.password} />
        <AuthField
          id="register-confirm" label="Confirm password" size="tall" className="mt-3"
          autoComplete="new-password" required placeholder="Type it again"
          value={values.confirm} onChange={update('confirm')} reveal={reveal}
          invalid={!!values.confirm && !matches} message={matchNote} tone={matches ? 'ok' : 'error'} reserveMessage
        />
        <AuthSubmitButton busy={submitting} label="Create account" busyLabel="Creating your account…" className="mt-[18px] h-[52px] w-full" />
        <AuthFormError className="mt-3">{formError}</AuthFormError>
        <div className="mt-4 text-[14px] text-[#165e40]">
          Already have an account? <a href="/login" className="font-bold text-[#0f4d33] underline underline-offset-[3px]">Log in</a>
        </div>
      </form>
    </>
  );
};
