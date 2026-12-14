import { useAuthMotion } from '@/lib/useAuthMotion';

// One of the small vinyls drifting down behind the auth frame. Invisible
// until its animation fades it in (and stays so with reduced motion).
export const FallingVinyl = ({ vinyl }) => {
  const ref = useAuthMotion(vinyl.motion);
  return <img ref={ref} src={vinyl.src} alt="" className={`pointer-events-none absolute top-[-60px] opacity-0 ${vinyl.left} ${vinyl.width}`} />;
};
