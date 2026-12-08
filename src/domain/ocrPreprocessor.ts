import type { TemporaryPhoto } from './photoSession';

export interface PreprocessedOcrImage {
  canvas: HTMLCanvasElement;
  invertedDarkMode: boolean;
}

export interface PreprocessOptions {
  forceInvert?: boolean;
  mode?: 'adaptive' | 'global';
}

const MIN_OCR_DIMENSION = 1200;
const MAX_OCR_DIMENSION = 2600;
const QUIET_PADDING = 32;

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Impossibile decodificare la fotografia per l’OCR.'));
    img.src = objectUrl;
  });
}

/**
 * Pre-elabora la fotografia temporanea nel browser prima dell'OCR:
 * - ingrandisce ritagli/schermate piccole fino a 1200 px e limita a max 2000 px;
 * - applica la rotazione impostata dall'utente;
 * - normalizza istogramma (percentili + gamma) così anche sfondi scuri o colorati
 *   diventano bianco puro con testo scuro nitido;
 * - aggiunge un margine bianco attorno per proteggere i testi vicini ai bordi.
 */
export async function preprocessPhotoForOcr(
  photo: TemporaryPhoto,
  options?: PreprocessOptions,
): Promise<PreprocessedOcrImage> {
  const img = await loadImageElement(photo.objectUrl);
  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;

  const longSide = Math.max(srcW, srcH);
  const targetLongSide = Math.min(
    MAX_OCR_DIMENSION,
    Math.max(MIN_OCR_DIMENSION, longSide),
  );
  const scale = targetLongSide / longSide;
  const scaledW = Math.max(1, Math.round(srcW * scale));
  const scaledH = Math.max(1, Math.round(srcH * scale));

  const quarterTurns = photo.rotation === 90 || photo.rotation === 270;
  const workW = quarterTurns ? scaledH : scaledW;
  const workH = quarterTurns ? scaledW : scaledH;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  if (!workCtx) {
    return { canvas: workCanvas, invertedDarkMode: false };
  }

  workCtx.imageSmoothingEnabled = true;
  workCtx.imageSmoothingQuality = 'high';
  workCtx.save();
  workCtx.translate(workW / 2, workH / 2);
  workCtx.rotate((photo.rotation * Math.PI) / 180);
  workCtx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
  workCtx.restore();

  const imageData = workCtx.getImageData(0, 0, workW, workH);
  const data = imageData.data;
  const totalPixels = workW * workH;

  const histogram = new Uint32Array(256);
  const grayValues = new Uint8Array(totalPixels);

  for (let p = 0, i = 0; p < totalPixels; p += 1, i += 4) {
    const lum = Math.min(
      255,
      Math.max(
        0,
        Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]),
      ),
    );
    grayValues[p] = lum;
    histogram[lum] += 1;
  }

  let acc = 0;
  let median = 128;
  const halfPixels = totalPixels / 2;
  for (let v = 0; v < 256; v += 1) {
    acc += histogram[v];
    if (acc >= halfPixels) {
      median = v;
      break;
    }
  }

  const invertedDarkMode =
    options?.forceInvert !== undefined ? options.forceInvert : median < 145;
  const mode = options?.mode ?? 'adaptive';

  if (mode === 'adaptive') {
    const stride = workW + 1;
    const integral = new Float64Array(stride * (workH + 1));

    for (let y = 0; y < workH; y += 1) {
      let rowSum = 0;
      const rowOffset = y * workW;
      const intRow = (y + 1) * stride;
      const prevIntRow = y * stride;
      for (let x = 0; x < workW; x += 1) {
        rowSum += grayValues[rowOffset + x];
        integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
      }
    }

    const radius = Math.max(15, Math.round(Math.min(workW, workH) * 0.025));

    for (let y = 0; y < workH; y += 1) {
      const y1 = Math.max(0, y - radius);
      const y2 = Math.min(workH - 1, y + radius);
      const rowOffset = y * workW;
      const topInt = y1 * stride;
      const botInt = (y2 + 1) * stride;

      for (let x = 0; x < workW; x += 1) {
        const x1 = Math.max(0, x - radius);
        const x2 = Math.min(workW - 1, x + radius);
        const area = (y2 - y1 + 1) * (x2 - x1 + 1);
        const sum =
          integral[botInt + x2 + 1] -
          integral[topInt + x2 + 1] -
          integral[botInt + x1] +
          integral[topInt + x1];
        const localMean = sum / area;
        const gray = grayValues[rowOffset + x];
        const textStrength = invertedDarkMode
          ? gray - localMean
          : localMean - gray;

        const enhanced =
          textStrength <= 8
            ? 255
            : Math.max(0, Math.min(255, Math.round(255 - (textStrength - 8) * 5.5)));

        const idx = (rowOffset + x) * 4;
        data[idx] = enhanced;
        data[idx + 1] = enhanced;
        data[idx + 2] = enhanced;
        data[idx + 3] = 255;
      }
    }
  } else {
    const orientedHist = new Uint32Array(256);
    for (let v = 0; v < 256; v += 1) {
      orientedHist[invertedDarkMode ? 255 - v : v] = histogram[v];
    }

    acc = 0;
    let pLow = 0;
    let foundLow = false;
    let pHigh = 255;
    for (let v = 0; v < 256; v += 1) {
      acc += orientedHist[v];
      if (!foundLow && acc >= totalPixels * 0.01) {
        pLow = v;
        foundLow = true;
      }
      if (acc >= totalPixels * 0.4) {
        pHigh = v;
        break;
      }
    }
    if (pHigh < pLow + 20) {
      pLow = 0;
      pHigh = 255;
    }
    const span = Math.max(1, pHigh - pLow);

    for (let p = 0, i = 0; p < totalPixels; p += 1, i += 4) {
      const base = invertedDarkMode ? 255 - grayValues[p] : grayValues[p];
      const norm = Math.min(1, Math.max(0, (base - pLow) / span));
      const enhanced = Math.round(Math.pow(norm, 1.6) * 255);
      data[i] = enhanced;
      data[i + 1] = enhanced;
      data[i + 2] = enhanced;
      data[i + 3] = 255;
    }
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = workW + QUIET_PADDING * 2;
  outCanvas.height = workH + QUIET_PADDING * 2;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    workCtx.putImageData(imageData, 0, 0);
    return { canvas: workCanvas, invertedDarkMode };
  }

  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  outCtx.putImageData(imageData, QUIET_PADDING, QUIET_PADDING);

  return { canvas: outCanvas, invertedDarkMode };
}
