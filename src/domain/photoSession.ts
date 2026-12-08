export const MAX_PHOTO_BYTES = 20 * 1024 * 1024; // 20 MB

export type PhotoSource = 'camera' | 'gallery';

export type PhotoRotation = 0 | 90 | 180 | 270;

export interface TemporaryPhoto {
  id: string;
  file: File;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  objectUrl: string;
  rotation: PhotoRotation;
  source: PhotoSource;
  createdAt: string;
}

function generatePhotoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `photo-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

const IMAGE_EXTENSION_REGEX = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i;

/**
 * Controlla che il file selezionato sia un'immagine valida, non vuota e entro il limite.
 * Restituisce un messaggio di errore in italiano o null se valido.
 */
export function validatePhotoFile(file: File): string | null {
  const isImageMime = file.type.startsWith('image/');
  const isImageByName =
    file.type === '' && IMAGE_EXTENSION_REGEX.test(file.name);

  if (!isImageMime && !isImageByName) {
    return 'Il file selezionato non è un’immagine valida. Scegli una fotografia (JPEG, PNG, WebP o HEIC).';
  }

  if (file.size <= 0) {
    return 'Il file immagine selezionato è vuoto.';
  }

  if (file.size > MAX_PHOTO_BYTES) {
    return `La fotografia supera il limite di ${formatFileSize(MAX_PHOTO_BYTES)}. Scegli un’immagine più leggera.`;
  }

  return null;
}

/**
 * Crea un riferimento temporaneo in memoria (Object URL) per la fotografia.
 * La foto non viene mai salvata in IndexedDB (Opzione A – Fase 1.3).
 */
export function createTemporaryPhoto(
  file: File,
  source: PhotoSource,
): TemporaryPhoto {
  const validationError = validatePhotoFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  return {
    id: generatePhotoId(),
    file,
    fileName: file.name || 'fotografia.jpg',
    mimeType: file.type || 'image/jpeg',
    sizeBytes: file.size,
    objectUrl: URL.createObjectURL(file),
    rotation: 0,
    source,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Libera subito la memoria associata alla fotografia temporanea.
 */
export function revokeTemporaryPhoto(photo: TemporaryPhoto | null): void {
  if (!photo) return;
  try {
    URL.revokeObjectURL(photo.objectUrl);
  } catch {
    // Nessuna azione richiesta se l'URL e gia stato revocato
  }
}

export function rotatePhotoAngle(
  current: PhotoRotation,
  delta: 90 | -90,
): PhotoRotation {
  const next = (current + delta + 360) % 360;
  if (next === 90 || next === 180 || next === 270) {
    return next;
  }
  return 0;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1).replace('.', ',')} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}
