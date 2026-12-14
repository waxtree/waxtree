import { AUTH_MOTION, useAuthMotion } from '@/lib/useAuthMotion';
import { useFitScale } from '@/lib/useFitScale';

// The page's main area with the hand-drawn 500px-wide frame the auth form
// sits in, and the omino bobbing at its bottom right. The frame scales down
// as a whole (never up) to fit; the outer "sizer" takes the SCALED size, so
// nothing overflows and focusing a field can't scroll the page.
// `frame` ({ height, scaledHeight, content } classes) comes from the
// mockups: the content was placed to stay inside the drawn curves.
export const AuthFrame = ({ frame, ominoClass, children }) => {
  const { boxRef, frameRef, scale } = useFitScale();
  const ominoRef = useAuthMotion(AUTH_MOTION.bob);
  return (
    <main ref={boxRef} className="flex min-h-0 flex-1 items-center justify-center overflow-clip px-[46px] pb-5 max-sm:px-3">
      <div style={{ '--wt-fit': scale }} className={`relative w-[calc(500px*var(--wt-fit))] shrink-0 ${frame.scaledHeight}`}>
        <div ref={frameRef} className={`absolute left-0 top-0 w-[500px] origin-top-left scale-(--wt-fit) ${frame.height}`}>
          <img src="/auth/login/frame-inner.svg" alt="" className="pointer-events-none absolute inset-0 size-full" />
          <img src="/auth/login/frame-outer.svg" alt="" className="pointer-events-none absolute inset-0 size-full" />
          <div className={`absolute inset-0 box-border flex flex-col items-center ${frame.content}`}>
            {children}
          </div>
          <img ref={ominoRef} src="/auth/kit/omino.png" alt="" aria-hidden="true" className={`absolute bottom-[6px] opacity-95 ${ominoClass}`} />
        </div>
      </div>
    </main>
  );
};
