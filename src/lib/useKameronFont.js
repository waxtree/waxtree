import { useEffect } from 'react';

// Kameron (SIL Open Font License) is only used by the auth screens, so they
// register it themselves, once, from our own copy in public/auth/fonts —
// no request to Google, no new CSS. One variable file covers 400 and 700.
let registered = false;

export const useKameronFont = () => {
  useEffect(() => {
    if (registered || typeof FontFace === 'undefined') return;
    registered = true;
    const font = new FontFace('Kameron', 'url(/auth/fonts/kameron-latin.woff2) format("woff2")', { weight: '400 700', display: 'swap' });
    document.fonts.add(font);
    font.load().catch(() => { registered = false; });
  }, []);
};
