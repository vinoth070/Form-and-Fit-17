import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  if (import.meta.env.PROD) {
    if ('serviceWorker' in navigator) {
      import('virtual:pwa-register')
        .then(({ registerSW }) => {
          registerSW({
            immediate: true,
            onRegisterError(error) {
              console.warn('Service worker registration skipped:', error);
            },
          });
        })
        .catch((error) => {
          console.warn('Service worker initialization skipped:', error);
        });
    }
  } else {
    // Clean up any stale dev/prod service worker and CacheStorage entries from prior sessions
    // so dev module transforms can never be trapped behind an old cache or HTML SW response.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    }
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
    }
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  } catch (err) {
    console.error('Fatal mount error:', err);
    const wrap = document.createElement('div');
    wrap.className = 'flex min-h-screen flex-col items-center justify-center bg-[#080809] px-6 text-center text-[#f3ede2]';
    const card = document.createElement('div');
    card.className = 'max-w-md border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-8';
    const heading = document.createElement('h1');
    heading.className = 'font-display text-[28px] font-normal text-[#f3ede2]';
    heading.textContent = 'Unable to Display This Page';
    const msg = document.createElement('p');
    msg.className = 'mt-3 text-[13.5px] leading-relaxed text-[#a69e90]';
    msg.textContent = err instanceof Error && err.message ? err.message.slice(0, 240) : 'A startup error prevented the page from loading.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mt-6 inline-flex h-11 cursor-pointer items-center justify-center bg-[#d8c39a] px-6 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#080809]';
    btn.textContent = 'Reload Page';
    btn.addEventListener('click', () => {
      window.location.reload();
    });
    card.appendChild(heading);
    card.appendChild(msg);
    card.appendChild(btn);
    wrap.appendChild(card);
    rootEl.replaceChildren(wrap);
  }
}

