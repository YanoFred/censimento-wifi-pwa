import { useState } from 'react';
import type { PhotoRotation, TemporaryPhoto } from '../domain/photoSession';
import { ModalDialog } from './ModalDialog';

interface PhotoZoomDialogProps {
  open: boolean;
  photo: TemporaryPhoto | null;
  onRotate: (delta: 90 | -90) => void;
  onClose: () => void;
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

export function PhotoZoomDialog({
  open,
  photo,
  onRotate,
  onClose,
}: PhotoZoomDialogProps) {
  const [zoom, setZoom] = useState<number>(1);

  if (!photo) return null;

  const rotation: PhotoRotation = photo.rotation;

  return (
    <ModalDialog
      open={open}
      title="Ingrandimento fotografia temporanea"
      onClose={() => {
        setZoom(1);
        onClose();
      }}
    >
      <div className="dialog-body">
        <div className="photo-toolbar" role="group" aria-label="Controlli immagine">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onRotate(-90)}
          >
            Ruota -90°
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onRotate(90)}
          >
            Ruota +90°
          </button>
          {ZOOM_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              className="chip"
              aria-pressed={zoom === level}
              onClick={() => setZoom(level)}
            >
              {String(level).replace('.', ',')}×
            </button>
          ))}
        </div>

        <div
          className="photo-zoom-stage"
          role="region"
          aria-label="Area di ingrandimento fotografia"
          tabIndex={0}
        >
          <img
            src={photo.objectUrl}
            alt={`Anteprima ingrandita di ${photo.fileName}`}
            className="photo-zoom-img"
            style={{
              transform: `rotate(${rotation}deg) scale(${zoom})`,
            }}
          />
        </div>

        <p className="field-hint" style={{ margin: 0 }}>
          Foto in memoria temporanea ({photo.fileName}): verrà scartata al
          salvataggio o all’annullamento.
        </p>
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setZoom(1);
            onClose();
          }}
        >
          Chiudi anteprima
        </button>
      </div>
    </ModalDialog>
  );
}
