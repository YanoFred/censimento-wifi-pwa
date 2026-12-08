import type {
  DeviceWithDetails,
  FormValidationErrors,
  ValidationConflict,
} from './types';

const MAC_HEX_REGEX = /^[0-9A-F]{12}$/;
const IPV4_PART_REGEX = /^(0|[1-9]\d{0,2})$/;
const CHANNEL_REGEX = /^\d+$/;

/**
 * Converte un indirizzo MAC in formato canonico AA:BB:CC:DD:EE:FF.
 * Restituisce stringa vuota se il valore e assente; se il formato non e valido,
 * restituisce la stringa ripulita in maiuscolo per consentire l'errore di validazione.
 */
export function normalizeMac(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const compact = trimmed.replace(/[:.\-\s]/g, '').toUpperCase();
  if (!MAC_HEX_REGEX.test(compact)) {
    return trimmed.toUpperCase();
  }

  return compact.match(/.{2}/g)?.join(':') ?? trimmed.toUpperCase();
}

/**
 * Verifica che il MAC sia vuoto (ammesso dalla Regola 5) oppure composto da 6 ottetti esadecimali.
 */
export function isValidMac(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  const compact = trimmed.replace(/[:.\-\s]/g, '').toUpperCase();
  return MAC_HEX_REGEX.test(compact);
}

/**
 * Controlla il bit "locally administered" (secondo bit meno significativo del primo ottetto)
 * per segnalare probabili indirizzi MAC privati o casuali.
 */
export function isLikelyRandomMac(rawOrNormalizedMac: string): boolean {
  const normalized = normalizeMac(rawOrNormalizedMac);
  if (!normalized || !isValidMac(normalized)) return false;
  const firstOctet = Number.parseInt(normalized.slice(0, 2), 16);
  return (firstOctet & 0x02) !== 0;
}

/**
 * Verifica che l'IP sia vuoto (facoltativo) oppure un indirizzo IPv4 valido (es. 192.168.1.10).
 */
export function isValidIpv4(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;

  const parts = trimmed.split('.');
  if (parts.length !== 4) return false;

  return parts.every((part) => {
    if (!IPV4_PART_REGEX.test(part)) return false;
    const value = Number.parseInt(part, 10);
    return value >= 0 && value <= 255;
  });
}

/**
 * Verifica che il canale Wi-Fi sia vuoto (facoltativo) oppure un numero intero valido (1–196).
 */
export function isValidWifiChannel(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!CHANNEL_REGEX.test(trimmed)) return false;
  const num = Number.parseInt(trimmed, 10);
  return num >= 1 && num <= 196;
}

/**
 * Genera il codice leggibile permanente della scheda (es. DEV-000001).
 */
export function formatDeviceCode(sequenceNumber: number): string {
  const safe = Math.max(1, Math.trunc(sequenceNumber));
  return `DEV-${String(safe).padStart(6, '0')}`;
}

export function validateDeviceForm(input: {
  name: string;
  macAddress: string;
  ipAddress: string;
  wifiChannel?: string;
}): FormValidationErrors {
  const errors: FormValidationErrors = {};

  if (!input.name.trim()) {
    errors.name = 'Inserisci un nome per identificare il dispositivo.';
  }

  if (!isValidMac(input.macAddress)) {
    errors.macAddress =
      'Formato MAC non valido. Usa 12 caratteri esadecimali (es. AA:BB:CC:DD:EE:FF) oppure lascia vuoto se non visibile.';
  }

  if (!isValidIpv4(input.ipAddress)) {
    errors.ipAddress =
      'Indirizzo IPv4 non valido. Inserisci quattro numeri da 0 a 255 separati da punti (es. 192.168.1.50) oppure lascia vuoto.';
  }

  if (input.wifiChannel !== undefined && !isValidWifiChannel(input.wifiChannel)) {
    errors.wifiChannel =
      'Inserisci un numero di canale valido (es. 1–13 per 2,4 GHz o 36–165 per 5 GHz) oppure lascia vuoto.';
  }

  return errors;
}

/**
 * Confronta MAC e IP con l'archivio esistente per segnalare possibili duplicati o conflitti
 * senza bloccare l'operazione (Regole 1, 3, 6 della Fase 1.2).
 */
export function findArchiveConflicts(
  items: DeviceWithDetails[],
  rawMac: string,
  rawIp: string,
  excludeDeviceId?: string,
): ValidationConflict[] {
  const conflicts: ValidationConflict[] = [];
  const normalizedMac = isValidMac(rawMac) ? normalizeMac(rawMac) : '';
  const cleanIp = isValidIpv4(rawIp) ? rawIp.trim() : '';

  for (const item of items) {
    if (excludeDeviceId && item.device.id === excludeDeviceId) continue;
    const conn = item.connection;
    if (!conn) continue;

    if (normalizedMac && conn.macAddress && conn.macAddress === normalizedMac) {
      conflicts.push({
        type: 'mac_duplicate',
        deviceId: item.device.id,
        deviceCode: item.device.code,
        deviceName: item.device.name,
        value: normalizedMac,
        message: `Questo MAC risulta già associato a ${item.device.code} (${item.device.name}). Verifica se aggiornare quella scheda invece di crearne una nuova.`,
      });
    }

    if (cleanIp && conn.ipAddress && conn.ipAddress === cleanIp) {
      conflicts.push({
        type: 'ip_conflict',
        deviceId: item.device.id,
        deviceCode: item.device.code,
        deviceName: item.device.name,
        value: cleanIp,
        message: `L'indirizzo IPv4 ${cleanIp} risulta già assegnato a ${item.device.code} (${item.device.name}). Controlla che non ci sia un conflitto di indirizzi.`,
      });
    }
  }

  return conflicts;
}
