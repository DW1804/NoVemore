// Service worker registration (PWA-B).
// Production builds only — dev servers keep HMR untouched.
//
// Update policy (Reviewer decision): there is NO forced activation. A new
// worker stays in "waiting" until the user closes every controlled tab —
// the SW never calls skipWaiting and the page never reloads itself. The UI
// only shows an informational notice via onUpdate.

export function registerSW({ onUpdate } = {}) {
  if (!import.meta.env.PROD) return () => {};
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};

  let disposed = false;
  let activeRegistration = null;

  const notifyWaiting = (worker) => {
    if (disposed || !worker) return;
    onUpdate?.();
  };

  const watchInstalling = (worker) => {
    worker.addEventListener('statechange', () => {
      // Only report a real update — this page was already controlled, so
      // 'installed' means a newer worker is waiting (not first install).
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        notifyWaiting(worker);
      }
    });
  };

  const onUpdateFound = () => {
    const worker = activeRegistration?.installing;
    if (worker) watchInstalling(worker);
  };

  navigator.serviceWorker
    .register('/sw.js')
    .then((registration) => {
      if (disposed) return;
      if (registration.waiting) notifyWaiting(registration.waiting);
      // A worker may already be installing when register() resolves —
      // don't rely solely on future updatefound events.
      if (registration.installing) watchInstalling(registration.installing);
      activeRegistration = registration;
      registration.addEventListener('updatefound', onUpdateFound);
    })
    .catch((err) => {
      // SW failure must never break the app.
      console.warn('Service worker registration failed:', err);
    });

  return () => {
    disposed = true;
    if (activeRegistration) {
      activeRegistration.removeEventListener('updatefound', onUpdateFound);
      activeRegistration = null;
    }
  };
}
