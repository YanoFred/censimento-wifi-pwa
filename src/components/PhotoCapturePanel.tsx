import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { WIFI_BAND_LABELS } from '../domain/constants';
import type { OcrProgress, OcrRunResult } from '../domain/ocrEngine';
import type { OcrFieldStatus } from '../domain/ocrParser';
import {
  createTemporaryPhoto,
  formatFileSize,
  type PhotoSource,
  type TemporaryPhoto,
} from '../domain/photoSession';

interface PhotoCapturePanelProps {
  photo: TemporaryPhoto | null;
  ocrBusy: boolean;
  ocrProgress: OcrProgress | null;
  ocrResult: OcrRunResult | null;
  ocrError: string | null;
  onSelectPhoto: (photo: TemporaryPhoto) => void;
  onRotate: (delta: 90 | -90) => void;
  onRemove: () => void;
  onOpenZoom: () => void;
  onRunOcr: () => void;
}

function statusBadgeText(status: OcrFieldStatus): string {
  if (status === 'high') return 'Letto';
  if (status === 'doubtful') return 'Dubbio – verifica';
  return 'Non rilevato';
}

function statusBadgeClass(status: OcrFieldStatus): string {
  if (status === 'high') return 'status-pill status-pill--active';
  if (status === 'doubtful') return 'status-pill status-pill--to_verify';
  return 'status-pill status-pill--inactive';
}

export function PhotoCapturePanel({
  photo,
  ocrBusy,
  ocrProgress,
  ocrResult,
  ocrError,
  onSelectPhoto,
  onRotate,
  onRemove,
  onOpenZoom,
  onRunOcr,
}: PhotoCapturePanelProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const handleFileChange = (
    event: ChangeEvent<HTMLInputElement>,
    source: PhotoSource,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setFileError(null);
      const nextPhoto = createTemporaryPhoto(file, source);
      onSelectPhoto(nextPhoto);
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : 'Impossibile aprire la fotografia selezionata.',
      );
    }
  };

  const ext = ocrResult?.extraction;

  return (
    <section
      className="form-section"
      aria-label="Fotografia temporanea e riconoscimento OCR locale"
    >
      <h2 className="form-section-title">
        Fotografia temporanea & OCR locale
      </h2>

      <div className="photo-action-row">
        <button
          type="button"
          className="btn btn-tonal btn-sm"
          disabled={ocrBusy}
          onClick={() => cameraInputRef.current?.click()}
        >
          {photo ? 'Scatta nuova foto' : 'Scatta foto'}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={ocrBusy}
          onClick={() => galleryInputRef.current?.click()}
        >
          {photo ? 'Cambia da galleria' : 'Scegli da galleria'}
        </button>

        <input
          ref={cameraInputRef}
          data-testid="photo-camera-input"
          type="file"
          accept="image/*"
          capture="environment"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => handleFileChange(e, 'camera')}
        />
        <input
          ref={galleryInputRef}
          data-testid="photo-gallery-input"
          type="file"
          accept="image/*"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => handleFileChange(e, 'gallery')}
        />
      </div>

      {fileError ? (
        <div className="alert-box alert-box--danger" role="alert">
          {fileError}
        </div>
      ) : null}

      {photo ? (
        <div className="photo-panel">
          <button
            type="button"
            className="photo-preview-frame"
            onClick={onOpenZoom}
            aria-label={`Ingrandisci fotografia ${photo.fileName}`}
          >
            <img
              src={photo.objectUrl}
              alt={`Anteprima temporanea: ${photo.fileName}`}
              className="photo-preview-img"
              style={{ transform: `rotate(${photo.rotation}deg)` }}
            />
          </button>

          <div className="photo-meta">
            <span>
              <strong>{photo.fileName}</strong> ({formatFileSize(photo.sizeBytes)})
            </span>
            <span className="field-hint">
              Origine: {photo.source === 'camera' ? 'Fotocamera' : 'Galleria'}
            </span>
          </div>

          <div className="photo-toolbar">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={ocrBusy}
              onClick={onRunOcr}
            >
              {ocrBusy
                ? 'Lettura OCR in corso…'
                : ocrResult
                  ? 'Ripeti OCR locale'
                  : 'Avvia riconoscimento OCR locale'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenZoom}
            >
              Ingrandisci
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={ocrBusy}
              onClick={() => onRotate(-90)}
            >
              Ruota -90°
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={ocrBusy}
              onClick={() => onRotate(90)}
            >
              Ruota +90°
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={ocrBusy}
              onClick={onRemove}
            >
              Rimuovi foto
            </button>
          </div>

          {ocrBusy && ocrProgress ? (
            <div className="ocr-progress-box" role="status" aria-live="polite">
              <div className="ocr-progress-head">
                <span>{ocrProgress.message}</span>
                <strong>{ocrProgress.percent}%</strong>
              </div>
              <progress
                className="ocr-progress-bar"
                value={ocrProgress.percent}
                max={100}
              />
            </div>
          ) : null}

          {ocrError ? (
            <div className="alert-box alert-box--danger" role="alert">
              {ocrError}
            </div>
          ) : null}

          {ext ? (
            <div className="ocr-summary-box" aria-live="polite">
              <div className="ocr-summary-head">
                <strong>Riepilogo lettura OCR locale</strong>
                <span className="device-code">
                  Confidenza: {ext.confidence}%
                </span>
              </div>

              {ocrResult.invertedDarkMode ? (
                <div className="field-hint">
                  Schermata scura rilevata: applicata inversione automatica per
                  migliorare il riconoscimento.
                </div>
              ) : null}

              <ul className="ocr-fields-list">
                <li>
                  <span>Indirizzo MAC:</span>{' '}
                  <strong className="mono">
                    {ext.macAddress.value || '—'}
                  </strong>{' '}
                  <span className={statusBadgeClass(ext.macAddress.status)}>
                    {statusBadgeText(ext.macAddress.status)}
                  </span>
                </li>
                <li>
                  <span>Indirizzo IPv4:</span>{' '}
                  <strong className="mono">{ext.ipAddress.value || '—'}</strong>{' '}
                  <span className={statusBadgeClass(ext.ipAddress.status)}>
                    {statusBadgeText(ext.ipAddress.status)}
                  </span>
                </li>
                <li>
                  <span>SSID:</span>{' '}
                  <strong>{ext.ssid.value || '—'}</strong>{' '}
                  <span className={statusBadgeClass(ext.ssid.status)}>
                    {statusBadgeText(ext.ssid.status)}
                  </span>
                </li>
                <li>
                  <span>Banda / Canale:</span>{' '}
                  <strong>
                    {ext.wifiBand.value !== 'unknown'
                      ? WIFI_BAND_LABELS[ext.wifiBand.value]
                      : '—'}
                    {ext.wifiChannel.value ? ` · Ch. ${ext.wifiChannel.value}` : ''}
                  </strong>
                </li>
              </ul>

              {ext.warnings.length > 0 ? (
                <div className="alert-box alert-box--warn">
                  <strong>Verifica richiesta prima di salvare:</strong>
                  {ext.warnings.map((warn, i) => (
                    <span key={i}>• {warn}</span>
                  ))}
                </div>
              ) : null}

              {ext.extraMacs.length > 0 ? (
                <div className="field-hint">
                  Altri MAC/BSSID rilevati nel testo:{' '}
                  <span className="mono">{ext.extraMacs.join(', ')}</span>
                </div>
              ) : null}

              {ext.rawText.trim() ? (
                <details className="ocr-raw-details">
                  <summary>Mostra testo grezzo riconosciuto</summary>
                  <pre className="ocr-raw-pre">{ext.rawText}</pre>
                </details>
              ) : null}
            </div>
          ) : null}

          <div className="alert-box alert-box--info">
            <span>
              <strong>Foto solo temporanea (Opzione A):</strong> elaborata
              interamente in locale e scartata al salvataggio o annullamento.
              Nessun dato OCR viene salvato senza la tua conferma.
            </span>
          </div>
        </div>
      ) : (
        <p className="field-hint" style={{ margin: 0 }}>
          Puoi scattare una foto con il Pixel 7 o sceglierne una dalla galleria,
          poi avviare l’OCR locale per compilare i campi di rete da verificare.
        </p>
      )}
    </section>
  );
}
