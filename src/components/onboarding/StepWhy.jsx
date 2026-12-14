import { StepHeading } from '@/components/onboarding/StepHeading';
import { WHY_POINTS } from '@/lib/onboardingContent';

export const StepWhy = () => (
  <>
    <StepHeading title="Why we asked" subtitle="Everything you just told us shapes how Waxtree digs for you." />
    <div className="border-t border-border">
      {WHY_POINTS.map(point => (
        <div key={point.title} className="border-b border-border py-4">
          <h2 className="text-[15px] font-semibold text-foreground">{point.title}</h2>
          <p className="mt-1 max-w-[58ch] text-sm leading-6 text-muted-foreground">{point.text}</p>
        </div>
      ))}
    </div>
    <p className="mt-5 text-sm text-muted-foreground">You can change any of this later in Settings.</p>
  </>
);
