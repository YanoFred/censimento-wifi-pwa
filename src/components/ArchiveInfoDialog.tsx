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
}

export function ArchiveInfoDialog({
  open,
  onClose,
  settings,
  counts,
  storagePersisted,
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

        <div className="alert-box alert-box--info">
          <strong>Stato attuale (Fase 4):</strong> archivio IndexedDB a 4
          cassetti, acquisizione fotografie temporanee (Opzione A) e
          riconoscimento OCR locale attivi nel browser. Controlli avanzati sui
          conflitti, configurazione PWA e backup/ripristino JSON/CSV arriveranno
          nelle fasi successive.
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
