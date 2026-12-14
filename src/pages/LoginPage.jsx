import { AuthLayout } from '@/components/auth/AuthLayout';
import { LoginForm } from '@/components/auth/LoginForm';

// `admin`: the admin deployment's sign-in (no sign-up or reset there).
export const LoginPage = ({ admin = false }) => (
  <AuthLayout {...(admin ? {} : { question: 'New here?', actionLabel: 'Create your account', actionHref: '/register' })}>
    <LoginForm admin={admin} />
  </AuthLayout>
);
