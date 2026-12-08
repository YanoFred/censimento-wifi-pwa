import { describe, expect, it, vi } from 'vitest';
import {
  createTemporaryPhoto,
  formatFileSize,
  MAX_PHOTO_BYTES,
  revokeTemporaryPhoto,
  rotatePhotoAngle,
  validatePhotoFile,
} from '../../src/domain/photoSession';

describe('photoSession (Opzione A – memoria temporanea)', () => {
  it('accetta immagini valide e rifiuta file vuoti, non immagine o troppo grandi', () => {
    const valid = new File(['abc'], 'schermata.jpg', { type: 'image/jpeg' });
    expect(validatePhotoFile(valid)).toBeNull();

    const notImage = new File(['abc'], 'documento.txt', { type: 'text/plain' });
    expect(validatePhotoFile(notImage)).toMatch(/non è un’immagine valida/i);

    const emptyImage = new File([], 'vuoto.png', { type: 'image/png' });
    expect(validatePhotoFile(emptyImage)).toMatch(/vuoto/i);

    const hugeFile = {
      name: 'gigante.jpg',
      type: 'image/jpeg',
      size: MAX_PHOTO_BYTES + 1,
    } as File;
    expect(validatePhotoFile(hugeFile)).toMatch(/supera il limite/i);
  });

  it('crea e revoca correttamente la fotografia temporanea', () => {
    const createSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test-url-1');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const file = new File(['imgdata'], 'wifi-screen.png', { type: 'image/png' });
    const temp = createTemporaryPhoto(file, 'camera');

    expect(temp.objectUrl).toBe('blob:test-url-1');
    expect(temp.source).toBe('camera');
    expect(temp.rotation).toBe(0);
    expect(createSpy).toHaveBeenCalledWith(file);

    revokeTemporaryPhoto(temp);
    expect(revokeSpy).toHaveBeenCalledWith('blob:test-url-1');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
  });

  it('ruota gli angoli correttamente in passi da 90 gradi e formatta le dimensioni', () => {
    expect(rotatePhotoAngle(0, 90)).toBe(90);
    expect(rotatePhotoAngle(270, 90)).toBe(0);
    expect(rotatePhotoAngle(0, -90)).toBe(270);
    expect(formatFileSize(500)).toBe('500 B');
    expect(formatFileSize(2048)).toBe('2,0 KB');
  });
});
