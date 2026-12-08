import { useEffect, useState } from 'react';
import { APP_VERSION } from '../domain/constants';
import type { PwaPlatform } from '../domain/pwa';
import { hashPin, isValidPinFormat, verifyPin } from '../domain/security';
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
  onExportJson?: () => Promise<void>;
  onExportCsv?: () => void;
  onOpenImport?: () => void;
  onSavePinHash?: (pinHash: string | null) => Promise<void>;
  onLockNow?: () => void;
}

const PLATFORM_LABELS: Record<PwaPlatform, string> = {
  android: 'Smartphone Android',
  windows: 'PC Windows',
  ios: 'iPhone / iPad',
  other: 'Browser locale',
};

function formatDateTimeIt(iso: string | null | undefined): string {
  if (!iso) return 'Mai effettuato';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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
  onExportJson,
  onExportCsv,
  onOpenImport,
  onSavePinHash,
  onLockNow,
}: ArchiveInfoDialogProps) {
  const [busyBackup, setBusyBackup] = useState(false);
  const [pinMode, setPinMode] = useState<'idle' | 'setup' | 'change' | 'disable'>('idle');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPinMode('idle');
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinError(null);
      setPinBusy(false);
    }
  }, [open]);

  const nextCode = settings
    ? formatDeviceCode(settings.lastDeviceNumber + 1)
    : 'DEV-000001';
  const hasPin = Boolean(settings?.pinHash);

  const handleExportJsonClick = async () => {
    if (!onExportJson) return;
    setBusyBackup(true);
    try {
      await onExportJson();
    } finally {
      setBusyBackup(false);
    }
  };

  const resetPinForm = () => {
    setPinMode('idle');
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinError(null);
  };

  const handleConfirmPinAction = async () => {
    if (!onSavePinHash) return;
    setPinError(null);

    if (pinMode === 'change' || pinMode === 'disable') {
      const ok = await verifyPin(currentPin, settings?.pinHash);
      if (!ok) {
        setPinError('Il PIN attuale non è corretto.');
        return;
      }
    }

    if (pinMode === 'disable') {
      setPinBusy(true);
      try {
        await onSavePinHash(null);
        resetPinForm();
      } finally {
        setPinBusy(false);
      }
      return;
    }

    if (!isValidPinFormat(newPin)) {
      setPinError('Inserisci un nuovo PIN numerico di 4–6 cifre.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('I due campi del nuovo PIN non coincidono.');
      return;
    }

    setPinBusy(true);
    try {
      const hashed = await hashPin(newPin);
      await onSavePinHash(hashed);
      resetPinForm();
    } finally {
      setPinBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Archivio, Backup e Impostazioni"
      onClose={onClose}
      dismissible={!busyBackup && !pinBusy}
    >
      <div className="dialog-body">
        <section className="form-section" aria-label="Backup ed esportazione">
          <h2 className="form-section-title">Backup ed esportazione</h2>
          <dl className="detail-list">
            <div className="detail-item">
              <dt>Ultimo backup JSON</dt>
              <dd>{formatDateTimeIt(settings?.lastBackupAt)}</dd>
            </div>
            <div className="detail-item">
              <dt>Prossimo codice disponibile</dt>
              <dd className="mono">{nextCode}</dd>
            </div>
          </dl>

          <p className="field-hint" style={{ margin: 0 }}>
            Il backup JSON include tutti i 4 cassetti (con impronta SHA-256)
            senza fotografie né password Wi-Fi. Il CSV è formattato per Excel in
            italiano.
          </p>

          <div className="match-action-row">
            {onExportJson ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busyBackup}
                onClick={() => {
                  void handleExportJsonClick();
                }}
              >
                {busyBackup ? 'Esportazione…' : 'Esporta backup JSON'}
              </button>
            ) : null}
            {onOpenImport ? (
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                disabled={busyBackup}
                onClick={onOpenImport}
              >
                Importa / Ripristina JSON
              </button>
            ) : null}
            {onExportCsv ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busyBackup || counts.devices === 0}
                onClick={onExportCsv}
              >
                Esporta elenco CSV (Excel)
              </button>
            ) : null}
          </div>
        </section>

        <section
          className="form-section"
          aria-label="Protezione accesso con PIN locale"
        >
          <h2 className="form-section-title">
            Protezione accesso (PIN locale opzionale)
          </h2>
          <div className="match-panel-head">
            <span>
              Stato PIN:{' '}
              <strong>{hasPin ? 'Attivo (4–6 cifre)' : 'Disattivato'}</strong>
            </span>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>
            Il PIN protegge l’accesso su questo dispositivo e non viene mai
            salvato in chiaro né incluso nei file di backup.
          </p>

          {pinMode === 'idle' && onSavePinHash ? (
            <div className="match-action-row">
              {!hasPin ? (
                <button
                  type="button"
                  className="btn btn-tonal btn-sm"
                  onClick={() => {
                    setPinError(null);
                    setPinMode('setup');
                  }}
                >
                  Attiva PIN locale
                </button>
              ) : (
                <>
                  {onLockNow ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={onLockNow}
                    >
                      Blocca subito
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-tonal btn-sm"
                    onClick={() => {
                      setPinError(null);
                      setPinMode('change');
                    }}
                  >
                    Cambia PIN
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      setPinError(null);
                      setPinMode('disable');
                    }}
                  >
                    Disattiva PIN
                  </button>
                </>
              )}
            </div>
          ) : null}

          {pinMode !== 'idle' ? (
            <div className="dismiss-inline-panel">
              {pinMode === 'change' || pinMode === 'disable' ? (
                <div className="field">
                  <label htmlFor="pin-current-input">PIN attuale</label>
                  <input
                    id="pin-current-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="off"
                    className="input-control mono"
                    value={currentPin}
                    disabled={pinBusy}
                    onChange={(e) =>
                      setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                  />
                </div>
              ) : null}

              {pinMode === 'setup' || pinMode === 'change' ? (
                <div className="form-grid form-grid--2col">
                  <div className="field">
                    <label htmlFor="pin-new-input">Nuovo PIN (4–6 cifre)</label>
                    <input
                      id="pin-new-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="off"
                      className="input-control mono"
                      value={newPin}
                      disabled={pinBusy}
                      onChange={(e) =>
                        setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="pin-confirm-input">Conferma nuovo PIN</label>
                    <input
                      id="pin-confirm-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="off"
                      className="input-control mono"
                      value={confirmPin}
                      disabled={pinBusy}
                      onChange={(e) =>
                        setConfirmPin(
                          e.target.value.replace(/\D/g, '').slice(0, 6),
                        )
                      }
                    />
                  </div>
                </div>
              ) : null}

              {pinError ? (
                <div className="field-error" role="alert">
                  {pinError}
                </div>
              ) : null}

              <div className="match-action-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={pinBusy}
                  onClick={resetPinForm}
                >
                  Annulla
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={pinBusy}
                  onClick={() => {
                    void handleConfirmPinAction();
                  }}
                >
                  {pinMode === 'disable' ? 'Conferma disattivazione' : 'Salva PIN'}
                </button>
              </div>
            </div>
          ) : null}
        </section>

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
              <dt>Versione schema</dt>
              <dd>v{settings?.schemaVersion ?? 1}</dd>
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
          <strong>Stato attuale (Fase 7):</strong> archivio IndexedDB a 4
          cassetti, foto temporanee (Opzione A), OCR locale, controlli sulle 10
          regole, PWA offline, backup/ripristino JSON con verifica SHA-256,
          esportazione CSV Excel e PIN locale attivi.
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
