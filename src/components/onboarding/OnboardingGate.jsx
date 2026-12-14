import { useEffect, useRef } from 'react';
import { OnboardingBackdrop } from '@/components/onboarding/OnboardingBackdrop';
import { StepDone } from '@/components/onboarding/StepDone';
import { StepFavorites } from '@/components/onboarding/StepFavorites';
import { StepFrequency } from '@/components/onboarding/StepFrequency';
import { StepGenres } from '@/components/onboarding/StepGenres';
import { StepIntro } from '@/components/onboarding/StepIntro';
import { StepRole } from '@/components/onboarding/StepRole';
import { StepSync } from '@/components/onboarding/StepSync';
import { StepWhy } from '@/components/onboarding/StepWhy';
import { STEP_IDS } from '@/lib/onboardingContent';
import { stepBlocker } from '@/lib/onboardingRules';
import { signOut } from '@/lib/signOut';
import { lightScope } from '@/lib/waxtreeUi';

const renderStep = (stepId, props) => {
  switch (stepId) {
    case 'role': return <StepRole {...props} />;
    case 'intro': return <StepIntro />;
    case 'artists': return <StepFavorites kind="artist" {...props} />;
    case 'labels': return <StepFavorites kind="label" {...props} />;
    case 'genres': return <StepGenres {...props} />;
    case 'frequency': return <StepFrequency {...props} />;
    case 'why': return <StepWhy />;
    case 'sync': return <StepSync {...props} />;
    default: return <StepDone />;
  }
};

// Full-screen, mandatory first-login onboarding. Rendered INSTEAD of the app
// (see WaxTreeApp), so none of the workspace is visible or reachable until
// the last card is finished. Progress lives in state.onboarding.step, so a
// reload — or the full-page Discogs OAuth round trip — resumes in place.
export const OnboardingGate = ({ state, session, actions }) => {
  const scroller = useRef(null);
  const step = Math.min(Math.max(state.onboarding.step || 0, 0), STEP_IDS.length - 1);
  const stepId = STEP_IDS[step];
  const isLast = step === STEP_IDS.length - 1;
  const blocker = stepBlocker(stepId, state, session);
  const goTo = next => actions.updateOnboarding({ step: next });

  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [step]);

  return (
    <div ref={scroller} className={`${lightScope} fixed inset-0 z-[1000] overflow-y-auto bg-background text-foreground`}>
      <OnboardingBackdrop />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pb-40 pt-6 sm:pt-8">
        <header className="mb-12 flex items-center justify-between max-sm:mb-8">
          <span className="font-heading text-[22px] font-bold leading-none text-primary">Waxtree</span>
          {/* Only when editing an already-finished profile: every change is saved as it's made, so leaving is safe. */}
          {state.onboarding.redo && (
            <button type="button" onClick={() => actions.updateOnboarding({ redo: false })} className="rounded-sm text-[13px] font-medium text-primary underline-offset-4 hover:underline">
              Back to Waxtree
            </button>
          )}
        </header>

        <main key={stepId} className="flex-1 animate-in fade-in slide-in-from-bottom-1 duration-300 motion-reduce:animate-none">
          {renderStep(stepId, { state, session, actions })}
        </main>

        {/* The header menu is hidden behind the gate, so a wrong-account signup needs its own way out. */}
        <p className="mt-12 text-center text-xs text-muted-foreground">
          Signed in as {session?.user?.email}{' · '}
          <button type="button" onClick={() => signOut(actions)} className="rounded-sm font-medium text-foreground underline underline-offset-4">Sign out</button>
        </p>
      </div>

      {/* The step bar stays put at the bottom, so Continue is always in the same place. */}
      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-sidebar">
        <div className="h-[3px] bg-border" role="progressbar" aria-label="Onboarding progress" aria-valuemin={1} aria-valuemax={STEP_IDS.length} aria-valuenow={step + 1}>
          <div style={{ '--wt-progress': `${((step + 1) / STEP_IDS.length) * 100}%` }} className="h-full w-[var(--wt-progress)] bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none" />
        </div>
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-4 px-5 py-3.5 pb-[max(.875rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={step === 0}
              className="rounded-md px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground disabled:invisible"
            >
              Back
            </button>
            <span className="text-[13px] tabular-nums text-muted-foreground">{step + 1} of {STEP_IDS.length}</span>
          </div>
          <div className="flex items-center gap-4">
            {blocker && <span className="text-right text-[13px] text-muted-foreground max-sm:hidden" role="status">{blocker}</span>}
            <button
              type="button"
              disabled={!!blocker}
              title={blocker || undefined}
              onClick={() => (isLast ? actions.completeOnboarding() : goTo(step + 1))}
              className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isLast ? 'Start digging' : 'Continue'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
