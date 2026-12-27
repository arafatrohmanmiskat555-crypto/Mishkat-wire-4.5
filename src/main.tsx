import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __mishkatInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__mishkatInstallPrompt = e as BeforeInstallPromptEvent;
  window.dispatchEvent(new CustomEvent('mishkat-install-ready'));
});

window.addEventListener('appinstalled', () => {
  window.__mishkatInstallPrompt = null;
});

window.addEventListener('unhandledrejection', (event) => {
  if (typeof console !== 'undefined' && console.warn) {
    console.warn('[MISKAT WIRE] Handled promise rejection:', event.reason);
  }
  event.preventDefault();
});

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary scope="app">
    <App />
  </ErrorBoundary>,
);
