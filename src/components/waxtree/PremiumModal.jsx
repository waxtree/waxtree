import { useState } from 'react';
import { Modal } from '@/components/waxtree/Modal';
import { buttonPrimary, buttonSecondary } from '@/lib/waxtreeUi';

// "Feature coming soon": shown when a free account goes past a free limit
// (state.premiumModal is the limit hit, 'branches' or 'nodes'). "Request
// access" sends one request per limit to the team's /admin inbox.
export const PremiumModal = ({ limit, actions }) => {
  const knownLimit = limit === 'branches' || limit === 'nodes' ? limit : null;
  const [status, setStatus] = useState(() => (knownLimit && actions.accessRequestedAt(knownLimit) ? { state: 'already' } : { state: 'idle' }));
  const close = () => actions.mutateState(value => { value.premiumModal = false; });

  const requestAccess = async () => {
    setStatus({ state: 'sending' });
    const result = await actions.sendAccessRequest(knownLimit);
    if (!result.ok) setStatus({ state: 'error', error: result.error });
    else setStatus({ state: result.already ? 'already' : 'sent' });
  };

  const limitText = knownLimit === 'branches'
    ? `Free accounts can grow up to ${actions.freeWoodLimit} branches.`
    : knownLimit === 'nodes' ? `Free accounts can keep up to ${actions.freeNodeLimit} nodes per branch.` : null;
  const requested = status.state === 'sent' || status.state === 'already';
  const sending = status.state === 'sending';

  return (
    <Modal title="Feature coming soon" close={close} maxWidth="400px">
      <div className="text-center">
        <div className="mb-2 text-4xl">{requested ? '🌱' : '🔒'}</div>
        {requested ? (
          <p role="status" className="mb-5 text-[13px] leading-5 text-muted-foreground">
            {status.state === 'sent' ? 'Request sent — thanks!' : 'You’ve already requested access.'} We&apos;ll get back to you at your account email.
          </p>
        ) : (
          <p className="mb-5 text-[13px] leading-5 text-muted-foreground">
            {limitText && <>{limitText} </>}We&apos;re still working on unlocking more — it&apos;ll be available soon. {knownLimit ? 'Want it sooner? Request access and we’ll get back to you.' : 'Thanks for testing WaxTree!'}
          </p>
        )}
        {status.state === 'error' && <p role="alert" className="-mt-3 mb-4 text-xs text-destructive">{status.error}</p>}
        <div className="flex flex-col gap-2">
          {knownLimit && !requested && (
            <button type="button" className={`${buttonPrimary} w-full py-2.5 disabled:opacity-40`} disabled={sending} onClick={requestAccess}>
              {sending ? 'Sending…' : 'Request access'}
            </button>
          )}
          <button type="button" className={knownLimit && !requested ? `${buttonSecondary} w-full py-2.5` : `${buttonPrimary} w-full py-2.5`} onClick={close}>Got it</button>
        </div>
      </div>
    </Modal>
  );
};
