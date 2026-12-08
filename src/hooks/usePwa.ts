import { useCallback, useEffect, useRef, useState } from 'react';
import {
  detectPlatformHint,
  isStandaloneDisplayMode,
  registerServiceWorker,
  type BeforeInstallPromptEvent,
  type PwaPlatform,
} from '../domain/pwa';

export interface PwaState {
  isOnline: boolean;
  isInstalled: boolean;
  canInstallPrompt: boolean;
  updateAvailable: boolean;
  platform: PwaPlatform;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  applyUpdate: () => void;
}

export function usePwa(): PwaState {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isInstalled, setIsInstalled] = useState(() =>
    isStandaloneDisplayMode(),
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(
    null,
  );
  const reloadingRef = useRef(false);
  const platform = detectPlatformHint();

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    let cleanupControllerChange = () => {};
    if (
      import.meta.env.MODE !== 'test' &&
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator
    ) {
      const handleControllerChange = () => {
        if (reloadingRef.current) return;
        reloadingRef.current = true;
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        handleControllerChange,
      );
      cleanupControllerChange = () => {
        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          handleControllerChange,
        );
      };

      void registerServiceWorker((worker) => {
        setWaitingWorker(worker);
      });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      cleanupControllerChange();
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const applyUpdate = useCallback(() => {
    if (!waitingWorker) return;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }, [waitingWorker]);

  return {
    isOnline,
    isInstalled,
    canInstallPrompt: Boolean(deferredPrompt) && !isInstalled,
    updateAvailable: Boolean(waitingWorker),
    platform,
    triggerInstall,
    applyUpdate,
  };
}
