import { useState } from 'react';
import { Modal } from '@/components/waxtree/Modal';
import { buttonPrimary, buttonSecondary } from '@/lib/waxtreeUi';

// "Feature coming soon": shown when an account goes past the branch or node
// limit (state.premiumModal is the limit hit, 'branches' or 'nodes').
// "Request access" sends one request per limit to the team's /admin inbox.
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

  const requested = status.state === 'sent' || status.state === 'already';
  const canRequest = knownLimit && !requested;

  return (
    <Modal title="Feature coming soon" close={close} maxWidth="400px">
      <div className="text-center">
        <div className="mb-2 text-4xl">🔒</div>
        <p className="mb-5 text-[13px] leading-5 text-muted-foreground">We&apos;re still working on this — it&apos;ll be available soon. Thanks for testing WaxTree!</p>
        {requested && (
          <p role="status" className="-mt-2 mb-4 text-xs font-medium text-primary">
            {status.state === 'sent' ? 'Request sent — we’ll get back to you at your account email.' : 'You’ve already requested access — we’ll be in touch.'}
          </p>
        )}
        {status.state === 'error' && <p role="alert" className="-mt-2 mb-4 text-xs text-destructive">{status.error}</p>}
        <div className="flex flex-col gap-2">
          {canRequest && (
            <button type="button" className={`${buttonPrimary} w-full py-2.5 disabled:opacity-40`} disabled={status.state === 'sending'} onClick={requestAccess}>
              {status.state === 'sending' ? 'Sending…' : 'Request access'}
            </button>
          )}
          <button type="button" className={`${canRequest ? buttonSecondary : buttonPrimary} w-full py-2.5`} onClick={close}>Got it</button>
        </div>
      </div>
    </Modal>
  );
};
