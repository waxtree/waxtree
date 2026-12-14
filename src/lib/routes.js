export const legacyRouteMap = {
  '/login.html': '/login',
  '/register.html': '/register',
  '/forgot-password.html': '/reset-password',
  // The old "ask for a reset link" page; /reset-password does that now.
  '/forgot-password': '/reset-password',
  '/reset-password.html': '/reset-password',
  '/preview.html': '/app',
};

const allowedNext = new Set(['/app', '/admin']);

export function getRedirectTarget() {
  const next = new URLSearchParams(location.search).get('next');
  return allowedNext.has(next) ? next : '/app';
}
