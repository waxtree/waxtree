import { FREQUENCY_PHRASE } from '@/lib/dashboardProfile';
import { ROLE_OPTIONS } from '@/lib/onboardingContent';

// Under the name in My Profile: who you are as a digger and how often you
// dig, both from the taste profile (onboarding). Lived at the top of the
// dashboard until 2026-12-17.
export const ProfileDiggerInfo = ({ onboarding }) => {
  const role = ROLE_OPTIONS.find(option => option.value === onboarding.role)?.title;
  const frequency = FREQUENCY_PHRASE[onboarding.frequency];
  if (!role && !frequency) return null;
  return (
    <p className="text-[13px] text-muted-foreground">
      {role && <span className="font-medium text-foreground">{role}</span>}
      {role && frequency && ' · '}
      {frequency && `Digs ${frequency}`}
    </p>
  );
};
