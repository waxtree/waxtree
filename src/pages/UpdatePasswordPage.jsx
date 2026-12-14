import { AuthLayout } from '@/components/auth/AuthLayout';
import { UpdatePasswordForm } from '@/components/auth/UpdatePasswordForm';
import { usePasswordRecovery } from '@/lib/usePasswordRecovery';

export const UpdatePasswordPage = () => {
  const recovery = usePasswordRecovery();
  return (
    <AuthLayout>
      <UpdatePasswordForm recovery={recovery} />
    </AuthLayout>
  );
};
