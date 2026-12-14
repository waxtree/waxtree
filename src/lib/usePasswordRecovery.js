import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Whether this page load came from a password-reset email link: 'waiting'
// until Supabase has read the link, then 'ready' (PASSWORD_RECOVERY fired:
// the user may set a new password) or 'invalid' (no recovery within 4s —
// the link was expired, already used, or the page was opened directly).
export const usePasswordRecovery = () => {
  const [status, setStatus] = useState('waiting');
  useEffect(() => {
    let recovered = false;
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') { recovered = true; setStatus('ready'); }
    });
    const timer = setTimeout(() => { if (!recovered) setStatus('invalid'); }, 4000);
    return () => { clearTimeout(timer); data.subscription.unsubscribe(); };
  }, []);
  return status;
};
