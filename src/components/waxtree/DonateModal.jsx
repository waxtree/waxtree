import { useState } from 'react';
import { Modal } from '@/components/waxtree/Modal';
import { DONATE_URL } from '@/lib/donate';
import { buttonPrimary, buttonSecondary } from '@/lib/waxtreeUi';

// "Donate" from the profile menu: a short thank-you note, then PayPal in a
// new tab. Voluntary support only — nothing is sold or unlocked. The link is
// left in place after a click (unmounting it mid-click can cancel the new
// tab); only the second button turns into "Close".
export const DonateModal = ({ actions }) => {
  const [opened, setOpened] = useState(false);
  const close = () => actions.mutateState(value => { value.donateModal = false; });
  return (
    <Modal title="Support WaxTree" close={close} maxWidth="400px">
      <div className="text-center">
        <div className="mb-2 text-4xl">🌱</div>
        <p className="mb-2 text-[13px] leading-5 text-muted-foreground">WaxTree is free and independently made. If it helps your digging, a donation helps keep it running and growing.</p>
        <p className="mb-5 text-[11px] leading-4 text-muted-foreground/70">You&apos;ll be taken to PayPal. Donations are voluntary and don&apos;t unlock anything — thank you either way!</p>
        <div className="flex flex-col gap-2">
          <a href={DONATE_URL} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)} className={`${buttonPrimary} block w-full py-2.5`}>Donate with PayPal</a>
          <button type="button" className={`${buttonSecondary} w-full py-2.5`} onClick={close}>{opened ? 'Close' : 'Maybe later'}</button>
        </div>
      </div>
    </Modal>
  );
};
