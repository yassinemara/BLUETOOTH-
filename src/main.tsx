import { initOTA } from './utils/updater';
initOTA();
/// <reference types="vite/client" />
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import './index.css';

// Developer Signature log in browser console
console.log(
  '%c🚀 تم تطوير هذا التطبيق بواسطة المطور ياسين وائل %c\nجميع الحقوق محفوظة © المطور ياسين وائل - Developer Yassin Wael',
  'background: #00a884; color: #ffffff; font-size: 15px; font-weight: bold; padding: 8px 14px; border-radius: 8px; font-family: system-ui, sans-serif;',
  'color: #00a884; font-size: 13px; font-weight: bold; margin-top: 4px;'
);

// Service Worker management for offline PWA support, Background Sync & Auto-Update
if ('serviceWorker' in navigator && !(window as any).Capacitor?.isNativePlatform()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(async (reg) => {
        console.log('⚡ تم تسجيل نظام التشغيل المباشر بنجاح:', reg.scope);

        // Register Periodic Background Sync if supported (Android Chromium / PWA)
        if ('periodicSync' in reg) {
          try {
            await (reg as any).periodicSync.register('background-message-sync', {
              minInterval: 60 * 1000, // Check every minute in background
            });
            console.log('⚡ تم تفعيل المزامنة الدورية في الخلفية بنجاح');
          } catch (e) {
            // Periodic sync requires installed PWA or permissions on some browsers
            console.debug('Periodic sync registration status:', e);
          }
        }

        // Register one-shot background sync if supported
        if ('sync' in reg) {
          try {
            await (reg as any).sync.register('background-message-sync');
          } catch (e) {
            console.debug('Sync registration status:', e);
          }
        }

        // Periodic check for SW update in the background every 60 seconds
        setInterval(() => {
          reg.update().catch(() => {});
        }, 60000);

        // Check if a new SW is waiting to activate immediately
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('🔄 تم العثور على تحديث جديد للتطبيق في الخلفية');
                newWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          }
        });
      })
      .catch((err) => {
        console.error('فشل تسجيل الخدمة المباشرة:', err);
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);

