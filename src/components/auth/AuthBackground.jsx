import { FallingVinyl } from '@/components/auth/FallingVinyl';
import { AUTH_MOTION, useAuthMotion } from '@/lib/useAuthMotion';

// The decorations behind the auth frame: a big slowly spinning vinyl and a
// breathing asterisk on a layer that drifts a few pixels against the mouse
// (--wt-px / --wt-py, set by AuthLayout), plus the falling vinyls.
export const AuthBackground = ({ decor }) => {
  const vinylRef = useAuthMotion(AUTH_MOTION.spinSlow);
  const asteriskRef = useAuthMotion(AUTH_MOTION.breathe);
  return (
    <>
      <div aria-hidden="true" className="absolute inset-[-40px] translate-x-[calc(var(--wt-px,0)*1px)] translate-y-[calc(var(--wt-py,0)*1px)] transition-transform duration-500 ease-out">
        <img ref={vinylRef} src="/auth/kit/vinyl.png" alt="" className={`absolute opacity-75 ${decor.vinyl}`} />
        <img ref={asteriskRef} src="/auth/kit/asterisk.png" alt="" className={`w-[74px] opacity-70 ${decor.asterisk}`} />
      </div>
      <div aria-hidden="true">
        {decor.vinyls.map(vinyl => <FallingVinyl key={vinyl.src} vinyl={vinyl} />)}
      </div>
    </>
  );
};
