import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  createTemporaryPhoto,
  type PhotoSource,
  type TemporaryPhoto,
} from '../domain/photoSession';
import { ModalDialog } from './ModalDialog';

interface NewCensusDialogProps {
  open: boolean;
  onClose: () => void;
  onPhotoReady: (photo: TemporaryPhoto) => void;
  onManual: () => void;
}

export function NewCensusDialog({
  open,
  onClose,
  onPhotoReady,
  onManual,
}: NewCensusDialogProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (
    event: ChangeEvent<HTMLInputElement>,
    source: PhotoSource,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setError(null);
      const photo = createTemporaryPhoto(file, source);
      onPhotoReady(photo);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossibile caricare la fotografia selezionata.',
      );
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Nuovo censimento dispositivo"
      onClose={() => {
        setError(null);
        onClose();
      }}
    >
      <div className="dialog-body">
        <p style={{ margin: 0 }}>
          Scegli come acquisire i dati del dispositivo. Le fotografie restano
          solo in memoria temporanea per la verifica e non vengono salvate
          nell’archivio.
        </p>

        {error ? (
          <div className="alert-box alert-box--danger" role="alert">
            {error}
          </div>
        ) : null}

        <div className="choice-stack">
          <button
            type="button"
            className="btn btn-primary"
            autoFocus
            onClick={() => cameraInputRef.current?.click()}
          >
            Scatta foto (Fotocamera)
          </button>

          <button
            type="button"
            className="btn btn-tonal"
            onClick={() => galleryInputRef.current?.click()}
          >
            Scegli dalla galleria
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setError(null);
              onManual();
            }}
          >
            Inserimento manuale
          </button>
        </div>

        <input
          ref={cameraInputRef}
          data-testid="quick-camera-input"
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
          data-testid="quick-gallery-input"
          type="file"
          accept="image/*"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => handleFileChange(e, 'gallery')}
        />
      </div>
    </ModalDialog>
  );
}
