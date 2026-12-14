import { Disc3, Library, Music2, Tags } from 'lucide-react';
import { StepHeading } from '@/components/onboarding/StepHeading';

const COMING_UP = [
  { icon: Music2, label: 'Your favourite artists and labels' },
  { icon: Tags, label: 'The genres you live in' },
  { icon: Disc3, label: 'How often you dig for new music' },
  { icon: Library, label: 'Your music library' },
];

export const StepIntro = () => (
  <>
    <StepHeading
      title="Now tell us about your taste"
      subtitle="A few quick questions. Your answers decide what Waxtree suggests, how deep it digs and how often."
    />
    <ul className="border-t border-border">
      {COMING_UP.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-3.5 border-b border-border py-3.5 text-[15px] text-foreground">
          <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
    <p className="mt-5 text-sm text-muted-foreground">About two minutes. Press Continue when you're ready.</p>
  </>
);
