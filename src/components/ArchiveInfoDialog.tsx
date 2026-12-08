import { APP_VERSION } from '../domain/constants';
import type { PwaPlatform } from '../domain/pwa';
import type { ArchiveSettingsRecord } from '../domain/types';
import { formatDeviceCode } from '../domain/validators';
import { ModalDialog } from './ModalDialog';

interface ArchiveInfoDialogProps {
  open: boolean;
  onClose: () => void;
  settings: ArchiveSettingsRecord | null;
  counts: {
    devices: number;
    connections: number;
    history: number;
  };
  storagePersisted: boolean | null;
  isOnline?: boolean;
  isInstalled?: boolean;
  canInstall?: boolean;
  platform?: PwaPlatform;
  onInstallClick?: () => void;
}

const PLATFORM_LABELS: Record<PwaPlatform, string> = {
  android: 'Smartphone Android',
  windows: 'PC Windows',
  ios: 'iPhone / iPad',
  other: 'Browser locale',
};

export function ArchiveInfoDialog({
  open,
  onClose,
  settings,
  counts,
  storagePersisted,
  isOnline = true,
  isInstalled = false,
  canInstall = false,
  platform = 'other',
  onInstallClick,
}: ArchiveInfoDialogProps) {
  const nextCode = settings
    ? formatDeviceCode(settings.lastDeviceNumber + 1)
    : 'DEV-000001';

  return (
    <ModalDialog open={open} title="Stato dell'archivio locale" onClose={onClose}>
      <div className="dialog-body">
        <section className="form-section">
          <h2 className="form-section-title">Cassetti IndexedDB attivi</h2>
          <dl className="detail-list">
            <div className="detail-item">
              <dt>Schede dispositivi</dt>
              <dd>{counts.devices}</dd>
            </div>
            <div className="detail-item">
              <dt>Connessioni di rete</dt>
              <dd>{counts.connections}</dd>
            </div>
            <div className="detail-item">
              <dt>Voci di storico</dt>
              <dd>{counts.history}</dd>
            </div>
            <div className="detail-item">
              <dt>Prossimo codice disponibile</dt>
              <dd className="mono">{nextCode}</dd>
            </div>
          </dl>
        </section>

        <section className="form-section">
          <h2 className="form-section-title">Ambiente locale</h2>
          <dl className="detail-list">
            <div className="detail-item">
              <dt>Versione schema</dt>
              <dd>v{settings?.schemaVersion ?? 1}</dd>
            </div>
            <div className="detail-item">
              <dt>Dispositivo</dt>
              <dd>{settings?.instanceLabel ?? 'Browser locale'}</dd>
            </div>
            <div className="detail-item">
              <dt>Archiviazione persistente</dt>
              <dd>
                {storagePersisted === true
                  ? 'Attiva (protetta)'
                  : storagePersisted === false
                    ? 'Standard del browser'
                    : 'Verifica in corso'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="form-section" aria-label="App installabile (PWA)">
          <h2 className="form-section-title">
            App installabile (PWA) e connessione
          </h2>
          <dl className="detail-list">
            <div className="detail-item">
              <dt>Versione app</dt>
              <dd className="mono">v{APP_VERSION}</dd>
            </div>
            <div className="detail-item">
              <dt>Stato rete</dt>
              <dd>{isOnline ? 'Online' : 'Offline (archivio locale attivo)'}</dd>
            </div>
            <div className="detail-item">
              <dt>Modalità</dt>
              <dd>
                {isInstalled
                  ? 'Installata come app (Standalone)'
                  : 'Aperta nel browser'}
              </dd>
            </div>
            <div className="detail-item">
              <dt>Piattaforma</dt>
              <dd>{PLATFORM_LABELS[platform]}</dd>
            </div>
          </dl>

          {canInstall && !isInstalled && onInstallClick ? (
            <div className="match-action-row">
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                onClick={onInstallClick}
              >
                Installa app sul dispositivo
              </button>
            </div>
          ) : !isInstalled ? (
            <p className="field-hint" style={{ margin: 0 }}>
              {platform === 'android'
                ? 'Su Pixel 7 (Chrome): apri il menu ⋮ del browser e scegli "Installa app" o "Aggiungi a schermata Home".'
                : platform === 'windows'
                  ? 'Su Windows 11 (Edge o Chrome): clicca sull’icona di installazione nella barra indirizzi per usarla come finestra dedicata.'
                  : 'Puoi installare la PWA dal menu del browser ("Installa app" o "Aggiungi a schermata Home").'}
            </p>
          ) : null}
        </section>

        <div className="alert-box alert-box--info">
          <strong>Stato attuale (Fase 6):</strong> archivio IndexedDB a 4
          cassetti, foto temporanee (Opzione A), OCR locale, controlli guidati
          sulle 10 regole e configurazione PWA offline attivi. Nella Fase 7
          aggiungeremo esportazione/ripristino JSON/CSV e PIN locale.
        </div>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Chiudi
        </button>
      </div>
    </ModalDialog>
  );
}
