export const emailIsValid = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const purgeCt2Keys = () => {
  const keys = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key?.startsWith('ct2:')) keys.push(key);
  }
  keys.forEach(key => localStorage.removeItem(key));
};

export const clearApiCacheIfNearQuota = () => {
  try {
    localStorage.setItem('wt-quota-probe', '1');
    localStorage.removeItem('wt-quota-probe');
  } catch (error) {
    if (error.name === 'QuotaExceededError') purgeCt2Keys();
  }
};

// Confirmed live: a full-to-quota localStorage origin makes Supabase's own
// session-token write fail silently right when signInWithPassword() runs,
// producing an unrecoverable sign-in loop with no error on either side.
// The disposable ct2: tree cache is the dominant, purely-regenerable
// consumer of that space — clearing it here, right before the write that
// actually needs the room, is cheap insurance.
export const freeRoomForSessionWrite = () => {
  try {
    let total = 0;
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      total += key.length + (localStorage.getItem(key) || '').length;
    }
    if (total < 3 * 1024 * 1024) return; // plenty of headroom already
    purgeCt2Keys();
  } catch {
    // Best effort: authentication must not be blocked by cache cleanup.
  }
};
