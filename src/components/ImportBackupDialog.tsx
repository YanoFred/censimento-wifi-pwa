import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  buildImportReportText,
  formatReportFileName,
  triggerTextDownload,
  validateBackupJson,
  type BackupValidationResult,
  type ImportMode,
  type ImportSummary,
  type WifiBackupFile,
} from '../domain/backup';
import { ModalDialog } from './ModalDialog';

interface ImportBackupDialogProps {
  open: boolean;
  hasExistingDevices: boolean;
  onClose: () => void;
  onConfirmImport: (
    backup: WifiBackupFile,
    mode: ImportMode,
  ) => Promise<ImportSummary>;
}

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () =>
      reject(new Error('Impossibile leggere il file selezionato.'));
    reader.readAsText(file);
  });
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

export function ImportBackupDialog({
  open,
  hasExistingDevices,
  onClose,
  onConfirmImport,
}: ImportBackupDialogProps) {
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [validation, setValidation] = useState<BackupValidationResult | null>(
    null,
  );
  const [mode, setMode] = useState<ImportMode>('merge');
  const [busy, setBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const hasExistingDevicesRef = useRef(hasExistingDevices);
  hasExistingDevicesRef.current = hasExistingDevices;

  useEffect(() => {
    if (open) {
      setSelectedFileName('');
      setValidation(null);
      setMode(hasExistingDevicesRef.current ? 'merge' : 'replace');
      setBusy(false);
      setImportError(null);
      setSummary(null);
    }
  }, [open]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setImportError(null);
    setSummary(null);
    setSelectedFileName(file.name);

    try {
      const rawText = await readFileAsText(file);
      const result = await validateBackupJson(rawText);
      setValidation(result);
    } catch (err) {
      setValidation(null);
      setImportError(
        err instanceof Error
          ? err.message
          : 'Errore nella lettura del file di backup.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRunImport = async () => {
    if (!validation?.valid || !validation.backup) return;
    setBusy(true);
    setImportError(null);
    try {
      const result = await onConfirmImport(validation.backup, mode);
      setSummary(result);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Errore durante il ripristino del backup.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadReport = () => {
    if (!summary) return;
    triggerTextDownload(
      buildImportReportText(summary),
      formatReportFileName(),
      'text/plain;charset=utf-8',
    );
  };

  return (
    <ModalDialog
      open={open}
      title="Importa o ripristina backup JSON"
      onClose={onClose}
      dismissible={!busy}
    >
      <div className="dialog-body">
        {importError ? (
          <div className="alert-box alert-box--danger" role="alert">
            {importError}
          </div>
        ) : null}

        {summary ? (
          <section className="form-section" aria-label="Resoconto importazione">
            <h2 className="form-section-title">Importazione completata</h2>
            <div className="alert-box alert-box--info">
              <strong>
                {summary.mode === 'replace'
                  ? 'Ripristino integrale completato'
                  : 'Unione completata senza duplicati'}
              </strong>
              <span>
                Origine: {summary.sourceInstanceLabel} (esportato il{' '}
                {formatDateTimeIt(summary.exportedAt)})
              </span>
            </div>

            <dl className="detail-list">
              <div className="detail-item">
                <dt>Schede aggiunte</dt>
                <dd>{summary.devicesAdded}</dd>
              </div>
              <div className="detail-item">
                <dt>Schede aggiornate</dt>
                <dd>{summary.devicesUpdated}</dd>
              </div>
              <div className="detail-item">
                <dt>Locali più recenti</dt>
                <dd>{summary.devicesSkippedOlder}</dd>
              </div>
              <div className="detail-item">
                <dt>Voci di storico aggiunte</dt>
                <dd>{summary.historyAdded}</dd>
              </div>
              <div className="detail-item">
                <dt>Totale schede ora</dt>
                <dd>{summary.totalDevicesAfter}</dd>
              </div>
              <div className="detail-item">
                <dt>Prossimo codice DEV</dt>
                <dd className="mono">
                  DEV-{String(summary.nextDeviceNumber + 1).padStart(6, '0')}
                </dd>
              </div>
            </dl>

            {summary.conflicts.length > 0 ? (
              <div className="alert-box alert-box--warn">
                <strong>Segnalazioni ({summary.conflicts.length}):</strong>
                {summary.conflicts.map((c, idx) => (
                  <span key={`${c.deviceId}-${idx}`}>
                    {c.deviceCode} ({c.deviceName}): {c.reason}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="match-action-row">
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                onClick={handleDownloadReport}
              >
                Scarica resoconto (.txt)
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="form-section">
              <h2 className="form-section-title">
                1. Seleziona file backup (.json)
              </h2>
              <p className="field-hint" style={{ margin: 0 }}>
                Prima di modificare l’archivio locale, l’app verifica
                automaticamente sintassi JSON, schema, coerenza dei 4 cassetti e
                impronta SHA-256.
              </p>
              <label htmlFor="backup-json-file" className="btn btn-tonal">
                Scegli file backup (.json)
              </label>
              <input
                id="backup-json-file"
                data-testid="import-json-input"
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                disabled={busy}
                onChange={(e) => {
                  void handleFileChange(e);
                }}
              />
              {selectedFileName ? (
                <div className="field-hint">
                  File selezionato: <strong className="mono">{selectedFileName}</strong>
                </div>
              ) : null}
            </section>

            {validation ? (
              <section
                className="form-section"
                aria-label="Controlli automatici integrità"
              >
                <h2 className="form-section-title">
                  2. Esito dei 4 controlli di integrità
                </h2>
                <ul className="integrity-list">
                  {validation.checks.map((check) => (
                    <li
                      key={check.id}
                      className={`integrity-item ${check.passed ? 'integrity-item--ok' : 'integrity-item--fail'}`}
                    >
                      <span className="integrity-item-title">
                        {check.passed ? '✓' : '✕'} {check.label}
                      </span>
                      <span className="field-hint">{check.detail}</span>
                    </li>
                  ))}
                </ul>

                {!validation.valid && validation.errorMessage ? (
                  <div className="alert-box alert-box--danger" role="alert">
                    {validation.errorMessage}
                  </div>
                ) : null}
              </section>
            ) : null}

            {validation?.valid && validation.backup ? (
              <section
                className="form-section"
                aria-label="Anteprima e scelta modalità"
              >
                <h2 className="form-section-title">
                  3. Anteprima e modalità di importazione
                </h2>
                <dl className="detail-list">
                  <div className="detail-item">
                    <dt>Origine</dt>
                    <dd>{validation.backup.header.sourceInstanceLabel}</dd>
                  </div>
                  <div className="detail-item">
                    <dt>Esportato il</dt>
                    <dd>
                      {formatDateTimeIt(validation.backup.header.exportedAt)}
                    </dd>
                  </div>
                  <div className="detail-item">
                    <dt>Dispositivi nel backup</dt>
                    <dd>{validation.backup.header.counts.devices}</dd>
                  </div>
                  <div className="detail-item">
                    <dt>Voci di storico</dt>
                    <dd>{validation.backup.header.counts.history}</dd>
                  </div>
                </dl>

                <div className="import-mode-group" role="radiogroup" aria-label="Modalità importazione">
                  <label className="import-mode-card">
                    <input
                      type="radio"
                      name="import-mode"
                      value="merge"
                      checked={mode === 'merge'}
                      onChange={() => setMode('merge')}
                    />
                    <div>
                      <strong>Unisci e aggiorna senza duplicati</strong>
                      <div className="field-hint">
                        Consigliata tra Pixel 7 e PC Windows 11: riconosce le
                        schede tramite UUID, aggiorna le più recenti e unisce lo
                        storico senza duplicare.
                      </div>
                    </div>
                  </label>

                  <label className="import-mode-card">
                    <input
                      type="radio"
                      name="import-mode"
                      value="replace"
                      checked={mode === 'replace'}
                      onChange={() => setMode('replace')}
                    />
                    <div>
                      <strong>Sostituisci tutto (Ripristino integrale)</strong>
                      <div className="field-hint">
                        Sostituisce interamente i dati locali con il contenuto
                        del backup (ideale su un dispositivo vuoto o per
                        ripristino completo).
                      </div>
                    </div>
                  </label>
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={onClose}
        >
          {summary ? 'Chiudi' : 'Annulla'}
        </button>
        {!summary && validation?.valid && validation.backup ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => {
              void handleRunImport();
            }}
          >
            {busy ? 'Importazione…' : 'Avvia importazione'}
          </button>
        ) : null}
      </div>
    </ModalDialog>
  );
}
