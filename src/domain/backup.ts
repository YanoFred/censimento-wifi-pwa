import {
  APP_VERSION,
  CATEGORY_LABELS,
  IP_MODE_LABELS,
  MAC_TYPE_LABELS,
  STATUS_LABELS,
  WIFI_BAND_LABELS,
} from './constants';
import { sha256Hex } from './security';
import type {
  ArchiveSettingsRecord,
  ConnectionRecord,
  DeviceRecord,
  DeviceWithDetails,
  HistoryRecord,
} from './types';

export interface RawArchiveData {
  dispositivi: DeviceRecord[];
  connessioni: ConnectionRecord[];
  storico: HistoryRecord[];
  impostazioni_archivio: ArchiveSettingsRecord;
}

export interface BackupPayload {
  dispositivi: DeviceRecord[];
  connessioni: ConnectionRecord[];
  storico: HistoryRecord[];
  impostazioni_archivio: ArchiveSettingsRecord;
}

export interface BackupHeader {
  app: 'wifi-census-pwa';
  appVersion: string;
  schemaVersion: 1;
  exportedAt: string;
  sourceInstanceId: string;
  sourceInstanceLabel: string;
  counts: {
    devices: number;
    connections: number;
    history: number;
  };
  checksumSha256: string;
}

export interface WifiBackupFile {
  header: BackupHeader;
  payload: BackupPayload;
}

export interface IntegrityCheckItem {
  id:
    | 'json_valid'
    | 'schema_compatible'
    | 'relations_consistent'
    | 'checksum_match';
  label: string;
  passed: boolean;
  detail: string;
}

export interface BackupValidationResult {
  valid: boolean;
  checks: IntegrityCheckItem[];
  backup: WifiBackupFile | null;
  errorMessage: string | null;
}

export type ImportMode = 'replace' | 'merge';

export interface ImportConflictItem {
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  reason: string;
}

export interface ImportSummary {
  mode: ImportMode;
  executedAt: string;
  sourceInstanceLabel: string;
  exportedAt: string;
  integrityVerified: boolean;
  devicesAdded: number;
  devicesUpdated: number;
  devicesSkippedOlder: number;
  historyAdded: number;
  nextDeviceNumber: number;
  totalDevicesAfter: number;
  conflicts: ImportConflictItem[];
}

function canonicalSort(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalSort(item));
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined) {
        sorted[key] = canonicalSort(record[key]);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Serializza un oggetto con chiavi ordinate deterministicamente per il calcolo SHA-256.
 */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(canonicalSort(value));
}

export async function buildBackupFile(
  raw: RawArchiveData,
): Promise<WifiBackupFile> {
  const exportedAt = new Date().toISOString();

  // Il PIN resta esclusivamente locale e non viene mai esportato nei backup
  const sanitizedSettings: ArchiveSettingsRecord = {
    ...raw.impostazioni_archivio,
    pinHash: null,
  };

  const payload: BackupPayload = {
    dispositivi: raw.dispositivi
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code)),
    connessioni: raw.connessioni
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id)),
    storico: raw.storico.slice().sort((a, b) => a.id.localeCompare(b.id)),
    impostazioni_archivio: sanitizedSettings,
  };

  const checksumSha256 = await sha256Hex(canonicalStringify(payload));

  const header: BackupHeader = {
    app: 'wifi-census-pwa',
    appVersion: APP_VERSION,
    schemaVersion: 1,
    exportedAt,
    sourceInstanceId: raw.impostazioni_archivio.instanceId,
    sourceInstanceLabel: raw.impostazioni_archivio.instanceLabel,
    counts: {
      devices: payload.dispositivi.length,
      connections: payload.connessioni.length,
      history: payload.storico.length,
    },
    checksumSha256,
  };

  return { header, payload };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Esegue i 4 controlli bloccanti della Fase 1.5 prima di qualsiasi modifica all'archivio locale.
 */
export async function validateBackupJson(
  rawText: string,
): Promise<BackupValidationResult> {
  const checks: IntegrityCheckItem[] = [];
  let parsed: unknown = null;

  // 1. JSON valido e struttura base non troncata
  try {
    parsed = JSON.parse(rawText);
  } catch {
    checks.push(
      {
        id: 'json_valid',
        label: '1. File JSON valido e non troncato',
        passed: false,
        detail: 'Il file non è un JSON valido o risulta incompleto.',
      },
      {
        id: 'schema_compatible',
        label: '2. Versione dello schema dati compatibile',
        passed: false,
        detail: 'Controllo non eseguibile su JSON non valido.',
      },
      {
        id: 'relations_consistent',
        label: '3. Coerenza dei collegamenti tra i 4 cassetti',
        passed: false,
        detail: 'Controllo non eseguibile su JSON non valido.',
      },
      {
        id: 'checksum_match',
        label: '4. Verifica impronta digitale SHA-256',
        passed: false,
        detail: 'Controllo non eseguibile su JSON non valido.',
      },
    );
    return {
      valid: false,
      checks,
      backup: null,
      errorMessage: 'Importazione bloccata: il file JSON selezionato non è valido o è troncato.',
    };
  }

  const hasEnvelope =
    isPlainObject(parsed) &&
    isPlainObject(parsed.header) &&
    isPlainObject(parsed.payload);

  if (!hasEnvelope) {
    checks.push(
      {
        id: 'json_valid',
        label: '1. File JSON valido e non troncato',
        passed: false,
        detail: 'Struttura intestazione/contenuto (header/payload) mancante.',
      },
      {
        id: 'schema_compatible',
        label: '2. Versione dello schema dati compatibile',
        passed: false,
        detail: 'Struttura del backup non riconosciuta.',
      },
      {
        id: 'relations_consistent',
        label: '3. Coerenza dei collegamenti tra i 4 cassetti',
        passed: false,
        detail: 'Struttura del backup non riconosciuta.',
      },
      {
        id: 'checksum_match',
        label: '4. Verifica impronta digitale SHA-256',
        passed: false,
        detail: 'Struttura del backup non riconosciuta.',
      },
    );
    return {
      valid: false,
      checks,
      backup: null,
      errorMessage:
        'Importazione bloccata: il file non rispetta il formato backup di Censimento Wi-Fi.',
    };
  }

  checks.push({
    id: 'json_valid',
    label: '1. File JSON valido e non troncato',
    passed: true,
    detail: 'Sintassi JSON e struttura principale integre.',
  });

  const envelope = parsed as unknown as WifiBackupFile;
  const header = envelope.header as unknown as Record<string, unknown>;
  const payload = envelope.payload as unknown as Record<string, unknown>;

  // 2. Versione schema compatibile
  const settingsObj = isPlainObject(payload.impostazioni_archivio)
    ? payload.impostazioni_archivio
    : null;
  const schemaOk =
    header.app === 'wifi-census-pwa' &&
    header.schemaVersion === 1 &&
    settingsObj !== null &&
    settingsObj.schemaVersion === 1;

  checks.push({
    id: 'schema_compatible',
    label: '2. Versione dello schema dati compatibile',
    passed: schemaOk,
    detail: schemaOk
      ? 'Schema v1 compatibile con questa versione dell’app.'
      : 'App o versione schema non compatibile.',
  });

  // 3. Coerenza dei 4 cassetti e assenza di foto
  let relationsOk = true;
  let relationsDetail = 'Tutti i collegamenti tra i 4 cassetti sono coerenti.';

  const devices = Array.isArray(payload.dispositivi) ? payload.dispositivi : null;
  const connections = Array.isArray(payload.connessioni)
    ? payload.connessioni
    : null;
  const history = Array.isArray(payload.storico) ? payload.storico : null;
  const headerCounts = isPlainObject(header.counts) ? header.counts : null;

  if (!devices || !connections || !history || !settingsObj || !headerCounts) {
    relationsOk = false;
    relationsDetail = 'Manca uno dei 4 cassetti richiesti o il riepilogo conteggi.';
  } else {
    const deviceIds = new Set<string>();
    const deviceCodes = new Set<string>();

    for (const rawDev of devices) {
      if (
        !isPlainObject(rawDev) ||
        typeof rawDev.id !== 'string' ||
        !rawDev.id ||
        typeof rawDev.code !== 'string' ||
        !rawDev.code ||
        typeof rawDev.name !== 'string'
      ) {
        relationsOk = false;
        relationsDetail = 'Scheda dispositivo con campi identificativi mancanti.';
        break;
      }
      if (deviceIds.has(rawDev.id) || deviceCodes.has(rawDev.code)) {
        relationsOk = false;
        relationsDetail = `Identificativo duplicato nel backup (${rawDev.code}).`;
        break;
      }
      deviceIds.add(rawDev.id);
      deviceCodes.add(rawDev.code);
    }

    if (relationsOk) {
      for (const rawConn of connections) {
        if (
          !isPlainObject(rawConn) ||
          typeof rawConn.id !== 'string' ||
          typeof rawConn.deviceId !== 'string' ||
          !deviceIds.has(rawConn.deviceId)
        ) {
          relationsOk = false;
          relationsDetail =
            'Connessione di rete collegata a una scheda dispositivo inesistente.';
          break;
        }
      }
    }

    if (relationsOk) {
      for (const rawHist of history) {
        if (
          !isPlainObject(rawHist) ||
          typeof rawHist.id !== 'string' ||
          typeof rawHist.deviceId !== 'string' ||
          !deviceIds.has(rawHist.deviceId)
        ) {
          relationsOk = false;
          relationsDetail =
            'Voce di storico collegata a una scheda dispositivo inesistente.';
          break;
        }
      }
    }

    if (
      relationsOk &&
      (headerCounts.devices !== devices.length ||
        headerCounts.connections !== connections.length ||
        headerCounts.history !== history.length)
    ) {
      relationsOk = false;
      relationsDetail =
        'Il conteggio dichiarato nell’intestazione non corrisponde ai dati presenti.';
    }

    if (relationsOk) {
      const serializedCheck = JSON.stringify(payload);
      if (
        serializedCheck.includes('blob:') ||
        serializedCheck.includes('data:image')
      ) {
        relationsOk = false;
        relationsDetail =
          'Il file contiene riferimenti a immagini non ammessi dall’Opzione A.';
      }
    }
  }

  checks.push({
    id: 'relations_consistent',
    label: '3. Coerenza dei collegamenti tra i 4 cassetti',
    passed: relationsOk,
    detail: relationsDetail,
  });

  // 4. Corrispondenza esatta checksum SHA-256
  const declaredChecksum =
    typeof header.checksumSha256 === 'string'
      ? header.checksumSha256.trim().toLowerCase()
      : '';
  const computedChecksum = await sha256Hex(canonicalStringify(payload));
  const checksumOk =
    declaredChecksum.length === 64 && declaredChecksum === computedChecksum;

  checks.push({
    id: 'checksum_match',
    label: '4. Verifica impronta digitale SHA-256',
    passed: checksumOk,
    detail: checksumOk
      ? 'Impronta digitale verificata: il file non è stato alterato.'
      : 'Checksum SHA-256 non corrispondente: file corrotto o modificato manualmente.',
  });

  const valid = checks.every((c) => c.passed);
  return {
    valid,
    checks,
    backup: valid ? envelope : null,
    errorMessage: valid
      ? null
      : 'Importazione bloccata: uno o più controlli di integrità non sono stati superati. L’archivio locale non è stato modificato.',
  };
}

function escapeCsvCell(raw: string): string {
  const safe = raw.replace(/\r?\n/g, ' ');
  if (safe.includes(';') || safe.includes('"')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Esporta l'elenco piatto in formato CSV compatibile con Excel in italiano
 * (UTF-8 con BOM e separatore punto e virgola ';', senza password Wi-Fi).
 */
export function buildCsvExport(items: DeviceWithDetails[]): string {
  const headers = [
    'Codice scheda',
    'Nome dispositivo',
    'Categoria',
    'Stato',
    'Marca',
    'Modello',
    'Posizione fisica',
    'Indirizzo IPv4',
    'Modalità IPv4',
    'Indirizzo MAC',
    'Tipo MAC',
    'SSID',
    'Banda di rete',
    'Canale Wi-Fi',
    'Stato connessione',
    'Intensità segnale',
    'Primo censimento',
    'Ultimo censimento',
    'Metodo rilevazione',
    'Note',
  ];

  const rows = items.map(({ device, connection }) => [
    device.code,
    device.name,
    CATEGORY_LABELS[device.category],
    STATUS_LABELS[device.status],
    device.brand,
    device.model,
    device.location,
    connection?.ipAddress ?? '',
    connection ? IP_MODE_LABELS[connection.ipMode] : '',
    connection?.macAddress ?? '',
    connection ? MAC_TYPE_LABELS[connection.macType] : '',
    connection?.ssid ?? '',
    connection ? WIFI_BAND_LABELS[connection.wifiBand ?? 'unknown'] : '',
    connection?.wifiChannel ?? '',
    connection?.connectionStatus ?? '',
    connection?.signalStrength ?? '',
    device.firstCensusAt,
    device.lastCensusAt,
    device.lastDetectionMethod === 'photo' ? 'Fotografia' : 'Manuale',
    device.notes,
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => row.map(escapeCsvCell).join(';')),
  ];

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function buildImportReportText(summary: ImportSummary): string {
  const modeLabel =
    summary.mode === 'replace'
      ? 'Sostituisci tutto (Ripristino integrale)'
      : 'Unisci e aggiorna senza duplicati';

  const lines = [
    'RESOCONTO IMPORTAZIONE ARCHIVIO - CENSIMENTO WI-FI DOMESTICO',
    '============================================================',
    `Data operazione: ${new Date(summary.executedAt).toLocaleString('it-IT')}`,
    `Modalità scelta: ${modeLabel}`,
    `Origine backup: ${summary.sourceInstanceLabel} (esportato il ${new Date(summary.exportedAt).toLocaleString('it-IT')})`,
    `Controlli di integrità (incluso SHA-256): ${summary.integrityVerified ? 'SUPERATI' : 'NON SUPERATI'}`,
    '',
    'Riepilogo modifiche:',
    `- Schede aggiunte: ${summary.devicesAdded}`,
    `- Schede aggiornate: ${summary.devicesUpdated}`,
    `- Schede locali mantenute perché più recenti: ${summary.devicesSkippedOlder}`,
    `- Voci di storico aggiunte: ${summary.historyAdded}`,
    `- Totale schede in archivio dopo l'importazione: ${summary.totalDevicesAfter}`,
    `- Prossimo numero progressivo DEV: ${summary.nextDeviceNumber + 1}`,
    '',
  ];

  if (summary.conflicts.length > 0) {
    lines.push('Segnalazioni / conflitti rilevati:');
    for (const conflict of summary.conflicts) {
      lines.push(
        `- ${conflict.deviceCode} (${conflict.deviceName}): ${conflict.reason}`,
      );
    }
  } else {
    lines.push('Nessun conflitto rilevato durante l’importazione.');
  }

  return `${lines.join('\r\n')}\r\n`;
}

function formatDateForFilename(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatBackupFileName(date = new Date()): string {
  return `wifi_backup_${formatDateForFilename(date)}.json`;
}

export function formatCsvFileName(date = new Date()): string {
  return `wifi_elenco_${formatDateForFilename(date)}.csv`;
}

export function formatReportFileName(date = new Date()): string {
  return `wifi_resoconto_import_${formatDateForFilename(date)}.txt`;
}

export function triggerTextDownload(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
