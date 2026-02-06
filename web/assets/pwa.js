// pwa.js — Service worker registration and offline detection

/**
 * Register the service worker.
 */
export function registerSW() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        console.log('SW registered:', reg.scope);
      } catch (e) {
        console.warn('SW registration failed:', e);
      }
    });
  }
}

/**
 * Setup offline/online banner.
 */
export function setupOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  if (!banner) return;

  function update() {
    if (navigator.onLine) {
      banner.classList.add('hidden');
    } else {
      banner.classList.remove('hidden');
    }
  }

  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}
