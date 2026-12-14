import { AuthLayout } from '@/components/auth/AuthLayout';
import { RegisterForm } from '@/components/auth/RegisterForm';

export const RegisterPage = () => (
  <AuthLayout size="tall" question="Already have an account?" actionLabel="Log in" actionHref="/login">
    <RegisterForm />
  </AuthLayout>
);
