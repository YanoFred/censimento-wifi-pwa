export type PwaPlatform = 'android' | 'windows' | 'ios' | 'other';
export type ViewModePreference = 'cards' | 'table';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const VIEW_MODE_STORAGE_KEY = 'wifi_census_view_mode';

export function detectPlatformHint(userAgent?: string): PwaPlatform {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Windows/i.test(ua)) return 'windows';
  return 'other';
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    typeof navigator !== 'undefined' &&
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(mediaStandalone || iosStandalone);
}

export function readSavedViewMode(): ViewModePreference | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === 'cards' || saved === 'table') return saved;
    return null;
  } catch {
    return null;
  }
}

export function saveViewMode(mode: ViewModePreference): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // Archiviazione locale non disponibile: ignora senza errori
  }
}

/**
 * Sceglie la vista iniziale tra Card (ideale su Pixel 7) e Tabella (schermi ampi Windows 11 >= 1280 px),
 * rispettando sempre una preferenza salvata dall'utente.
 */
export function getPreferredInitialViewMode(
  viewportWidth?: number,
  savedPreference?: string | null,
): ViewModePreference {
  if (savedPreference === 'cards' || savedPreference === 'table') {
    return savedPreference;
  }
  const width =
    viewportWidth ??
    (typeof window !== 'undefined' ? window.innerWidth : 390);
  return width >= 1280 ? 'table' : 'cards';
}

export async function registerServiceWorker(
  onUpdateReady?: (waitingWorker: ServiceWorker) => void,
): Promise<ServiceWorkerRegistration | null> {
  if (import.meta.env.MODE === 'test') return null;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
    });

    if (registration.waiting && onUpdateReady) {
      onUpdateReady(registration.waiting);
    }

    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;

      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed' &&
          navigator.serviceWorker.controller &&
          onUpdateReady
        ) {
          onUpdateReady(installing);
        }
      });
    });

    return registration;
  } catch {
    return null;
  }
}
