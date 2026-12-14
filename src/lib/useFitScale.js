import { useCallback, useEffect, useRef, useState } from 'react';

// The mockups' fitNow(): scales the drawn auth frame DOWN (never up) so the
// whole thing fits its box, in both directions. `boxRef` goes on the box to
// fit into (its padding is left free), `frameRef` on the frame at its
// natural size.
export const useFitScale = () => {
  const boxRef = useRef(null);
  const frameRef = useRef(null);
  const [scale, setScale] = useState(1);

  const fit = useCallback(() => {
    const box = boxRef.current;
    const frame = frameRef.current;
    if (!box || !frame) return;
    const style = getComputedStyle(box);
    const availableHeight = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const availableWidth = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    // offsetWidth/offsetHeight ignore the transform, so this measures the
    // frame at its natural size whatever scale is applied right now.
    const { offsetHeight: height, offsetWidth: width } = frame;
    if (!height || !width) return;
    const next = Math.max(0.3, Math.min(1, availableHeight / height, availableWidth / width));
    setScale(current => (Math.abs(next - current) > 0.002 ? next : current));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(fit);
    const observer = new ResizeObserver(fit);
    if (boxRef.current) observer.observe(boxRef.current);
    if (frameRef.current) observer.observe(frameRef.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [fit]);

  return { boxRef, frameRef, scale };
};
