import { AuthLayout } from '@/components/auth/AuthLayout';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';
import { UpdatePasswordForm } from '@/components/auth/UpdatePasswordForm';
import { usePasswordRecovery } from '@/lib/usePasswordRecovery';

// Asks for a reset link. Reset emails sent before 2026-12 linked back HERE
// (not to /update-password), so if this page load turns out to be one of
// those links, show the new-password form instead.
export const ResetPasswordPage = () => {
  const recovery = usePasswordRecovery();
  if (recovery === 'ready') {
    return (
      <AuthLayout>
        <UpdatePasswordForm recovery={recovery} />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout question="Remembered it?" actionLabel="Log in" actionHref="/login">
      <ResetPasswordForm />
    </AuthLayout>
  );
};
