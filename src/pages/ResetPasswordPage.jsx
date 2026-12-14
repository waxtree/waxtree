import { AuthLayout } from '@/components/auth/AuthLayout';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';
import { UpdatePasswordForm } from '@/components/auth/UpdatePasswordForm';
import { usePasswordRecovery } from '@/lib/usePasswordRecovery';

// Asks for a reset link, and is also where that link lands (see
// ResetPasswordForm): when this page load is a recovery link, it shows the
// new-password form instead.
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
