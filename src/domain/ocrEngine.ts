import { parseWifiOcrText, type OcrExtractionResult } from './ocrParser';
import { preprocessPhotoForOcr } from './ocrPreprocessor';
import type { TemporaryPhoto } from './photoSession';

export interface OcrProgress {
  phase: 'preparing' | 'loading_engine' | 'recognizing' | 'done';
  percent: number;
  message: string;
}

export interface OcrRunResult {
  extraction: OcrExtractionResult;
  invertedDarkMode: boolean;
}

function translateTesseractStatus(status: string): {
  phase: OcrProgress['phase'];
  message: string;
} {
  const lower = status.toLowerCase();
  if (lower.includes('loading tesseract') || lower.includes('initializing')) {
    return {
      phase: 'loading_engine',
      message: 'Avvio motore OCR locale nel browser…',
    };
  }
  if (lower.includes('loading language')) {
    return {
      phase: 'loading_engine',
      message:
        'Caricamento dati OCR (italiano + inglese) nella cache locale del browser…',
    };
  }
  if (lower.includes('recognizing')) {
    return {
      phase: 'recognizing',
      message: 'Lettura dei testi dalla fotografia in corso…',
    };
  }
  return {
    phase: 'loading_engine',
    message: 'Elaborazione OCR locale…',
  };
}

function scoreExtraction(ext: OcrExtractionResult): number {
  let score = ext.confidence * 0.3;
  if (ext.macAddress.status === 'high') score += 35;
  else if (ext.macAddress.status === 'doubtful') score += 28;

  if (ext.ipAddress.status === 'high') score += 35;
  else if (ext.ipAddress.status === 'doubtful') score += 28;

  if (ext.ssid.status === 'high') score += 15;
  else if (ext.ssid.status === 'doubtful') score += 10;

  if (ext.wifiBand.status === 'high') score += 8;
  else if (ext.wifiBand.status === 'doubtful') score += 5;

  if (ext.connectionStatus.status !== 'missing') score += 4;
  if (ext.signalStrength.status !== 'missing') score += 4;

  return score;
}

/**
 * Esegue il riconoscimento OCR interamente in locale nel browser tramite tesseract.js.
 * Applica pre-elaborazione con ingrandimento e normalizzazione contrasto, e se necessario
 * effettua automaticamente un secondo passaggio con polarità e segmentazione alternativa.
 */
export async function runLocalOcr(
  photo: TemporaryPhoto,
  onProgress?: (progress: OcrProgress) => void,
): Promise<OcrRunResult> {
  onProgress?.({
    phase: 'preparing',
    percent: 10,
    message: 'Ottimizzazione immagine per il riconoscimento OCR…',
  });

  let input1: HTMLCanvasElement | File = photo.file;
  let inverted1 = false;

  try {
    const prep1 = await preprocessPhotoForOcr(photo, { mode: 'adaptive' });
    input1 = prep1.canvas;
    inverted1 = prep1.invertedDarkMode;
  } catch {
    input1 = photo.file;
  }

  onProgress?.({
    phase: 'loading_engine',
    percent: 22,
    message: 'Inizializzazione motore OCR locale…',
  });

  let worker: Awaited<
    ReturnType<(typeof import('tesseract.js'))['createWorker']>
  > | null = null;

  try {
    const { createWorker, PSM } = await import('tesseract.js');
    worker = await createWorker(['ita', 'eng'], 1, {
      logger: (msg) => {
        if (!msg.status) return;
        const translated = translateTesseractStatus(msg.status);
        const pct = Math.min(
          88,
          Math.max(22, Math.round(22 + (msg.progress ?? 0) * 60)),
        );
        onProgress?.({
          phase: translated.phase,
          percent: pct,
          message: translated.message,
        });
      },
    });

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
    });
    const res1 = await worker.recognize(input1);
    const ext1 = parseWifiOcrText(
      res1.data.text ?? '',
      res1.data.confidence ?? 0,
    );

    let bestExtraction = ext1;
    let bestInverted = inverted1;

    const needsSparsePass =
      ext1.confidence < 60 ||
      ext1.macAddress.status === 'missing' ||
      ext1.ipAddress.status === 'missing';

    if (needsSparsePass) {
      onProgress?.({
        phase: 'recognizing',
        percent: 88,
        message: 'Affinamento lettura OCR su layout a colonne…',
      });

      try {
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        });
        const res2 = await worker.recognize(input1);
        const ext2 = parseWifiOcrText(
          res2.data.text ?? '',
          res2.data.confidence ?? 0,
        );

        if (scoreExtraction(ext2) > scoreExtraction(bestExtraction)) {
          bestExtraction = ext2;
          bestInverted = inverted1;
        }
      } catch {
        // Mantiene il risultato del passaggio precedente
      }
    }

    const needsPolarityFallback =
      bestExtraction.macAddress.status === 'missing' &&
      bestExtraction.ipAddress.status === 'missing';

    if (needsPolarityFallback) {
      onProgress?.({
        phase: 'recognizing',
        percent: 94,
        message: 'Secondo tentativo OCR con contrasto alternativo…',
      });

      try {
        const prep3 = await preprocessPhotoForOcr(photo, {
          forceInvert: !inverted1,
          mode: 'adaptive',
        });
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        });
        const res3 = await worker.recognize(prep3.canvas);
        const ext3 = parseWifiOcrText(
          res3.data.text ?? '',
          res3.data.confidence ?? 0,
        );

        if (scoreExtraction(ext3) > scoreExtraction(bestExtraction)) {
          bestExtraction = ext3;
          bestInverted = prep3.invertedDarkMode;
        }
      } catch {
        // Mantiene il risultato migliore ottenuto finora
      }
    }

    onProgress?.({
      phase: 'done',
      percent: 100,
      message: 'Lettura OCR completata. Verifica i dati prima di salvare.',
    });

    return {
      extraction: bestExtraction,
      invertedDarkMode: bestInverted,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Impossibile completare l’OCR locale (${detail}). Se è il primo avvio, verifica la connessione per scaricare i dati OCR nella cache locale, oppure inserisci i campi a mano guardando la fotografia.`,
    );
  } finally {
    if (worker) {
      await worker.terminate().catch(() => undefined);
    }
  }
}
