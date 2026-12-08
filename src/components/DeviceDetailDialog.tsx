import { useEffect, useState } from 'react';
import {
  CATEGORY_LABELS,
  HISTORY_EVENT_LABELS,
  IP_MODE_LABELS,
  MAC_TYPE_LABELS,
  STATUS_LABELS,
  WIFI_BAND_LABELS,
} from '../domain/constants';
import type { DeviceStatus, DeviceWithDetails } from '../domain/types';
import { CategoryIcon } from './CategoryIcon';
import { ModalDialog } from './ModalDialog';

interface DeviceDetailDialogProps {
  item: DeviceWithDetails | null;
  isAnomaly?: boolean;
  onClose: () => void;
  onEdit: (item: DeviceWithDetails) => void;
  onUpdateWithPhoto: (item: DeviceWithDetails) => void;
  onMarkInactive: (deviceId: string, note?: string) => Promise<void>;
  onReactivate?: (deviceId: string, note?: string) => Promise<void>;
  onDelete: (deviceId: string) => Promise<void>;
}

function formatHistoryValue(fieldChanged: string, value: string): string {
  if (fieldChanged === 'status' && value in STATUS_LABELS) {
    return STATUS_LABELS[value as DeviceStatus];
  }
  return value;
}

function formatDateTimeIt(iso: string): string {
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

export function DeviceDetailDialog({
  item,
  isAnomaly = false,
  onClose,
  onEdit,
  onUpdateWithPhoto,
  onMarkInactive,
  onReactivate,
  onDelete,
}: DeviceDetailDialogProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [dismissNote, setDismissNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDismissOpen(false);
    setDismissNote('');
    setConfirmDeleteOpen(false);
  }, [item?.device.id]);

  if (!item) return null;

  const { device, connection, history } = item;

  const handleConfirmInactive = async () => {
    setBusy(true);
    try {
      await onMarkInactive(device.id, dismissNote.trim() || undefined);
      setDismissOpen(false);
      setDismissNote('');
    } finally {
      setBusy(false);
    }
  };

  const handleReactivate = async () => {
    if (!onReactivate) return;
    setBusy(true);
    try {
      await onReactivate(device.id);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setBusy(true);
    try {
      await onDelete(device.id);
      setConfirmDeleteOpen(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalDialog
        open={Boolean(item) && !confirmDeleteOpen}
        title={`${device.code} – ${device.name}`}
        onClose={onClose}
        dismissible={!busy}
      >
        <div className="dialog-body">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <CategoryIcon category={device.category} />
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <span className={`status-pill status-pill--${device.status}`}>
                  {STATUS_LABELS[device.status]}
                </span>
                {isAnomaly ? (
                  <span className="status-pill status-pill--to_verify">
                    Anomalia o verifica richiesta
                  </span>
                ) : null}
              </div>
              <div className="field-hint" style={{ marginTop: '4px' }}>
                {CATEGORY_LABELS[device.category]}
              </div>
            </div>
          </div>

          <section className="form-section" aria-label="Identificazione">
            <h2 className="form-section-title">A. Identificazione</h2>
            <dl className="detail-list">
              <div className="detail-item">
                <dt>Codice scheda</dt>
                <dd className="mono">{device.code}</dd>
              </div>
              <div className="detail-item">
                <dt>Marca / Modello</dt>
                <dd>
                  {[device.brand, device.model].filter(Boolean).join(' ') ||
                    'Non indicati'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Posizione fisica</dt>
                <dd>{device.location || 'Non indicata'}</dd>
              </div>
              <div className="detail-item">
                <dt>Note</dt>
                <dd>{device.notes || '—'}</dd>
              </div>
            </dl>
          </section>

          <section className="form-section" aria-label="Connessione di rete">
            <h2 className="form-section-title">B. Connessione di rete</h2>
            <dl className="detail-list">
              <div className="detail-item">
                <dt>Indirizzo MAC</dt>
                <dd className="mono">
                  {connection?.macAddress || 'Non indicato'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Tipo MAC</dt>
                <dd>
                  {connection ? MAC_TYPE_LABELS[connection.macType] : 'Non noto'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Indirizzo IPv4</dt>
                <dd className="mono">
                  {connection?.ipAddress || 'Non indicato'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Modalità IPv4</dt>
                <dd>
                  {connection ? IP_MODE_LABELS[connection.ipMode] : 'Non nota'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Nome rete Wi-Fi (SSID)</dt>
                <dd>{connection?.ssid || 'Non indicato'}</dd>
              </div>
              <div className="detail-item">
                <dt>Banda di rete</dt>
                <dd>
                  {connection
                    ? WIFI_BAND_LABELS[connection.wifiBand ?? 'unknown']
                    : 'Non nota'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Canale Wi-Fi</dt>
                <dd className="mono">
                  {connection?.wifiChannel || 'Non indicato'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Stato / Segnale</dt>
                <dd>
                  {[connection?.connectionStatus, connection?.signalStrength]
                    .filter(Boolean)
                    .join(' • ') || 'Non rilevati'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="form-section" aria-label="Dati censimento">
            <h2 className="form-section-title">C. Dati del censimento</h2>
            <dl className="detail-list">
              <div className="detail-item">
                <dt>Primo censimento</dt>
                <dd>{formatDateTimeIt(device.firstCensusAt)}</dd>
              </div>
              <div className="detail-item">
                <dt>Ultimo censimento</dt>
                <dd>{formatDateTimeIt(device.lastCensusAt)}</dd>
              </div>
              <div className="detail-item">
                <dt>Metodo rilevazione</dt>
                <dd>
                  {device.lastDetectionMethod === 'photo'
                    ? 'Fotografia (OCR)'
                    : 'Inserimento manuale'}
                </dd>
              </div>
              <div className="detail-item">
                <dt>Esito verifica</dt>
                <dd>{device.verificationOutcome}</dd>
              </div>
            </dl>
          </section>

          <section className="form-section" aria-label="Storico variazioni">
            <h2 className="form-section-title">
              D. Storico delle variazioni ({history.length})
            </h2>
            {history.length === 0 ? (
              <p className="field-hint">Nessuna variazione registrata.</p>
            ) : (
              <ul className="history-list">
                {history.map((entry) => (
                  <li key={entry.id} className="history-item">
                    <div className="history-item-head">
                      <strong>{HISTORY_EVENT_LABELS[entry.eventType]}</strong>
                      <span>
                        {formatDateTimeIt(entry.timestamp)} ·{' '}
                        {entry.detectionMethod === 'photo'
                          ? 'Fotografia'
                          : 'Manuale'}
                      </span>
                    </div>
                    <div>
                      {entry.previousValue ? (
                        <>
                          <span className="mono">
                            {formatHistoryValue(
                              entry.fieldChanged,
                              entry.previousValue,
                            )}
                          </span>{' '}
                          →{' '}
                          <span className="mono">
                            {formatHistoryValue(
                              entry.fieldChanged,
                              entry.newValue,
                            )}
                          </span>
                        </>
                      ) : (
                        <span className="mono">
                          {formatHistoryValue(
                            entry.fieldChanged,
                            entry.newValue,
                          )}
                        </span>
                      )}
                    </div>
                    {entry.note ? (
                      <div className="field-hint">{entry.note}</div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {dismissOpen && device.status !== 'inactive' ? (
            <section
              className="dismiss-inline-panel"
              aria-label="Conferma dismissione dispositivo"
            >
              <strong>Segna dispositivo come &quot;Non più utilizzato&quot;</strong>
              <span className="field-hint">
                La scheda resta in archivio (Regola 9) e non genererà falsi
                conflitti IPv4 con i nuovi dispositivi.
              </span>
              <div className="field">
                <label htmlFor="dismiss-note-input">
                  Motivo dismissione (opzionale)
                </label>
                <input
                  id="dismiss-note-input"
                  type="text"
                  className="input-control"
                  placeholder="Es. Sostituito, Guasto, Scollegato"
                  value={dismissNote}
                  disabled={busy}
                  onChange={(e) => setDismissNote(e.target.value)}
                />
              </div>
              <div className="match-action-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setDismissOpen(false);
                    setDismissNote('');
                  }}
                >
                  Annulla
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={handleConfirmInactive}
                >
                  {busy ? 'Salvataggio…' : 'Conferma dismissione'}
                </button>
              </div>
            </section>
          ) : null}
        </div>

        <div className="dialog-footer">
          {device.status !== 'inactive' && !dismissOpen ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setDismissOpen(true)}
            >
              Segna non più utilizzato
            </button>
          ) : null}
          {device.status === 'inactive' && onReactivate ? (
            <button
              type="button"
              className="btn btn-tonal"
              disabled={busy}
              onClick={handleReactivate}
            >
              Riattiva dispositivo
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => setConfirmDeleteOpen(true)}
          >
            Elimina scheda
          </button>
          <button
            type="button"
            className="btn btn-tonal"
            disabled={busy}
            onClick={() => onUpdateWithPhoto(item)}
          >
            Aggiorna con fotografia
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => onEdit(item)}
          >
            Modifica dati
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={confirmDeleteOpen}
        title={`Eliminare ${device.code}?`}
        onClose={() => setConfirmDeleteOpen(false)}
        dismissible={false}
      >
        <div className="dialog-body">
          <p style={{ margin: 0 }}>
            Stai per eliminare definitivamente la scheda{' '}
            <strong>
              {device.code} ({device.name})
            </strong>{' '}
            e il relativo storico locale. Il codice{' '}
            <span className="mono">{device.code}</span> non verrà più riutilizzato
            per i futuri dispositivi.
          </p>
        </div>
        <div className="dialog-footer">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={busy}
            onClick={() => setConfirmDeleteOpen(false)}
          >
            Annulla
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={handleConfirmDelete}
          >
            {busy ? 'Eliminazione…' : 'Conferma eliminazione'}
          </button>
        </div>
      </ModalDialog>
    </>
  );
}
