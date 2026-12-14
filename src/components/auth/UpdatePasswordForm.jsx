import { useEffect, useState } from 'react';
import { AuthField } from '@/components/auth/AuthField';
import { AuthFormError } from '@/components/auth/AuthFormError';
import { AuthHeading } from '@/components/auth/AuthHeading';
import { AuthNotice } from '@/components/auth/AuthNotice';
import { AuthSubmitButton } from '@/components/auth/AuthSubmitButton';
import { StrengthMeter } from '@/components/auth/StrengthMeter';
import { authLinkClass } from '@/lib/authUi';
import { supabase } from '@/lib/supabase';

// Where the reset email's link lands. `recovery` comes from
// usePasswordRecovery() in the page, so it's read once per page load.
export const UpdatePasswordForm = ({ recovery }) => {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => { document.title = 'Choose a new password — WaxTree'; }, []);

  const reveal = { shown: showPassword, onToggle: () => setShowPassword(shown => !shown) };
  const tooShort = password.length < 8;
  const matches = confirm && confirm === password;
  const matchNote = !confirm
    ? (tried ? 'Please repeat your password' : '')
    : (matches ? 'Passwords match' : 'Passwords don’t match yet');

  const submit = async event => {
    event.preventDefault();
    setTried(true);
    setFormError('');
    if (tooShort || !matches) return;
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setSubmitting(false);
      setFormError(error.message);
      return;
    }
    setSaved(true);
    setTimeout(() => { window.location.href = '/app'; }, 1800);
  };

  if (recovery === 'waiting') {
    return (
      <>
        <AuthHeading title="New password" />
        <p role="status" className="mt-10 text-[15px] text-[#165e40]">Checking your link…</p>
      </>
    );
  }
  if (recovery === 'invalid') {
    return (
      <>
        <AuthHeading title="New password" />
        <AuthNotice title="This link has expired" note="Reset links work once and only for a while. Ask for a fresh one and use it straight away.">
          <a href="/reset-password" className={authLinkClass}>Get a new link</a>
          <a href="/login" className={authLinkClass}>Back to log in</a>
        </AuthNotice>
      </>
    );
  }
  if (saved) {
    return (
      <>
        <AuthHeading title="New password" />
        <AuthNotice title="Password updated" note="You're all set — taking you to your tree…" />
      </>
    );
  }

  return (
    <>
      <AuthHeading title="New password" />
      <form onSubmit={submit} noValidate className="flex w-full flex-col items-center">
        <AuthField
          id="update-password" label="New password" className="mt-[30px]"
          autoComplete="new-password" required minLength={8} placeholder="At least 8 characters"
          value={password} onChange={event => setPassword(event.target.value)} reveal={reveal}
          invalid={tried && tooShort} message={tried && tooShort ? 'At least 8 characters' : ''}
        />
        <StrengthMeter password={password} />
        <AuthField
          id="update-confirm" label="Confirm password" className="mt-4"
          autoComplete="new-password" required placeholder="Type it again"
          value={confirm} onChange={event => setConfirm(event.target.value)} reveal={reveal}
          invalid={!!confirm && !matches} message={matchNote} tone={matches ? 'ok' : 'error'} reserveMessage
        />
        <AuthSubmitButton busy={submitting} label="Save new password" busyLabel="Saving…" className="mt-6 h-[54px] w-[84%]" />
        <AuthFormError>{formError}</AuthFormError>
      </form>
    </>
  );
};
