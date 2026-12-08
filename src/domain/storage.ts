import type {
  ImportConflictItem,
  ImportSummary,
  RawArchiveData,
  WifiBackupFile,
} from './backup';
import {
  IP_MODE_LABELS,
  MAC_TYPE_LABELS,
  WIFI_BAND_LABELS,
} from './constants';
import type {
  ArchiveSettingsRecord,
  ArchiveSnapshot,
  ConnectionRecord,
  DetectionMethod,
  DeviceFormInput,
  DeviceRecord,
  DeviceStatus,
  DeviceWithDetails,
  HistoryEventType,
  HistoryRecord,
} from './types';
import {
  formatDeviceCode,
  isLikelyRandomMac,
  normalizeMac,
  validateDeviceForm,
} from './validators';

export const DB_NAME = 'wifi_census_db';
export const DB_VERSION = 1;

export const STORE_DEVICES = 'dispositivi';
export const STORE_CONNECTIONS = 'connessioni';
export const STORE_HISTORY = 'storico';
export const STORE_SETTINGS = 'impostazioni_archivio';

let dbPromise: Promise<IDBDatabase> | null = null;

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function detectInstanceLabel(): string {
  if (typeof navigator === 'undefined') return 'Dispositivo locale';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Smartphone Android';
  if (/Windows/i.test(ua)) return 'PC Windows';
  return 'Browser locale';
}

function reqPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Errore richiesta IndexedDB'));
  });
}

function txPromise(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Errore transazione IndexedDB'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Transazione IndexedDB annullata'));
  });
}

function createDefaultSettings(): ArchiveSettingsRecord {
  return {
    key: 'meta',
    schemaVersion: 1,
    lastDeviceNumber: 0,
    instanceId: generateUuid(),
    instanceLabel: detectInstanceLabel(),
    lastBackupAt: null,
    pinHash: null,
  };
}

export async function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponibile in questo browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_DEVICES)) {
        const devicesStore = db.createObjectStore(STORE_DEVICES, {
          keyPath: 'id',
        });
        devicesStore.createIndex('by_code', 'code', { unique: true });
        devicesStore.createIndex('by_status', 'status', { unique: false });
        devicesStore.createIndex('by_category', 'category', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_CONNECTIONS)) {
        const connectionsStore = db.createObjectStore(STORE_CONNECTIONS, {
          keyPath: 'id',
        });
        // Indici veloci non bloccanti per consentire MAC assenti e rilevamento conflitti (Fase 1.2 / 1.3)
        connectionsStore.createIndex('by_deviceId', 'deviceId', { unique: false });
        connectionsStore.createIndex('by_macAddress', 'macAddress', { unique: false });
        connectionsStore.createIndex('by_ipAddress', 'ipAddress', { unique: false });
        connectionsStore.createIndex('by_ssid', 'ssid', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        const historyStore = db.createObjectStore(STORE_HISTORY, {
          keyPath: 'id',
        });
        historyStore.createIndex('by_deviceId', 'deviceId', { unique: false });
        historyStore.createIndex('by_timestamp', 'timestamp', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(
        request.error ?? new Error('Impossibile aprire il database locale IndexedDB.'),
      );
    };
  });

  return dbPromise;
}

export function resetDatabaseConnection(): void {
  dbPromise = null;
}

/**
 * Richiede al browser l'archiviazione persistente gratuita per ridurre il rischio
 * che Android o Windows svuotino la memoria locale in caso di spazio ridotto.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persist === 'function'
    ) {
      return await navigator.storage.persist();
    }
  } catch {
    return false;
  }
  return false;
}

function assertValidFormInput(input: DeviceFormInput): void {
  const errors = validateDeviceForm(input);
  const firstError =
    errors.name ?? errors.macAddress ?? errors.ipAddress ?? errors.wifiChannel;
  if (firstError) {
    throw new Error(firstError);
  }
}

function normalizeConnectionRecord(conn: ConnectionRecord): ConnectionRecord {
  return {
    ...conn,
    wifiBand: conn.wifiBand ?? 'unknown',
    wifiChannel: conn.wifiChannel ?? '',
  };
}

function buildNormalizedConnectionFields(input: DeviceFormInput) {
  const normalizedMac = normalizeMac(input.macAddress);
  const inferredMacType =
    input.macType === 'unknown' && normalizedMac && isLikelyRandomMac(normalizedMac)
      ? 'random'
      : input.macType;

  return {
    macAddress: normalizedMac,
    macType: inferredMacType,
    ipAddress: input.ipAddress.trim(),
    ssid: input.ssid.trim(),
    ipMode: input.ipMode,
    wifiBand: input.wifiBand ?? 'unknown',
    wifiChannel: input.wifiChannel.trim(),
    connectionStatus: input.connectionStatus.trim(),
    signalStrength: input.signalStrength.trim(),
  };
}

export async function loadArchive(): Promise<ArchiveSnapshot> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY, STORE_SETTINGS],
    'readwrite',
  );

  const settingsStore = tx.objectStore(STORE_SETTINGS);
  let settings = (await reqPromise(
    settingsStore.get('meta'),
  )) as ArchiveSettingsRecord | undefined;

  if (!settings) {
    settings = createDefaultSettings();
    settingsStore.put(settings);
  }

  const devices = (await reqPromise(
    tx.objectStore(STORE_DEVICES).getAll(),
  )) as DeviceRecord[];
  const connections = (await reqPromise(
    tx.objectStore(STORE_CONNECTIONS).getAll(),
  )) as ConnectionRecord[];
  const history = (await reqPromise(
    tx.objectStore(STORE_HISTORY).getAll(),
  )) as HistoryRecord[];

  await txPromise(tx);

  const connectionByDevice = new Map<string, ConnectionRecord>();
  for (const rawConn of connections) {
    const conn = normalizeConnectionRecord(rawConn);
    const existing = connectionByDevice.get(conn.deviceId);
    if (!existing || conn.isActive) {
      connectionByDevice.set(conn.deviceId, conn);
    }
  }

  const historyByDevice = new Map<string, HistoryRecord[]>();
  for (const entry of history) {
    const list = historyByDevice.get(entry.deviceId) ?? [];
    list.push(entry);
    historyByDevice.set(entry.deviceId, list);
  }

  const items: DeviceWithDetails[] = devices
    .slice()
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((device) => ({
      device,
      connection: connectionByDevice.get(device.id) ?? null,
      history: (historyByDevice.get(device.id) ?? [])
        .slice()
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    }));

  return {
    settings,
    items,
    counts: {
      devices: devices.length,
      connections: connections.length,
      history: history.length,
    },
  };
}

function buildNewDeviceRecords(params: {
  input: DeviceFormInput;
  code: string;
  now: string;
  overrideNote?: string;
}): {
  device: DeviceRecord;
  connection: ConnectionRecord;
  historyEntry: HistoryRecord;
} {
  const { input, code, now, overrideNote } = params;
  const deviceId = generateUuid();
  const connectionId = generateUuid();
  const method: DetectionMethod = input.detectionMethod ?? 'manual';

  const device: DeviceRecord = {
    id: deviceId,
    code,
    name: input.name.trim(),
    category: input.category,
    brand: input.brand.trim(),
    model: input.model.trim(),
    location: input.location.trim(),
    notes: input.notes.trim(),
    status: input.status,
    firstCensusAt: now,
    lastCensusAt: now,
    lastDetectionMethod: method,
    verificationOutcome:
      method === 'photo'
        ? 'Verificato da fotografia'
        : 'Verificato manualmente',
    updatedAt: now,
  };

  const connFields = buildNormalizedConnectionFields(input);
  const connection: ConnectionRecord = {
    id: connectionId,
    deviceId,
    ...connFields,
    isActive: true,
    updatedAt: now,
  };

  const summaryParts = [
    connFields.ipAddress ? `IPv4 ${connFields.ipAddress}` : 'IPv4 assente',
    connFields.macAddress ? `MAC ${connFields.macAddress}` : 'MAC assente',
    connFields.ssid ? `SSID ${connFields.ssid}` : '',
    connFields.wifiBand !== 'unknown'
      ? `Banda ${WIFI_BAND_LABELS[connFields.wifiBand]}`
      : '',
    connFields.wifiChannel ? `Canale ${connFields.wifiChannel}` : '',
  ].filter(Boolean);

  const historyEntry: HistoryRecord = {
    id: generateUuid(),
    deviceId,
    connectionId,
    timestamp: now,
    eventType: 'first_census',
    fieldChanged: 'scheda',
    previousValue: '',
    newValue: summaryParts.join(' • '),
    detectionMethod: method,
    note:
      overrideNote?.trim() ||
      input.changeNote?.trim() ||
      (method === 'photo'
        ? 'Censimento iniziale con verifica da fotografia'
        : 'Inserimento manuale iniziale'),
  };

  return { device, connection, historyEntry };
}

export async function createDeviceManual(
  input: DeviceFormInput,
): Promise<DeviceWithDetails> {
  assertValidFormInput(input);
  const db = await openDatabase();
  const now = new Date().toISOString();

  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY, STORE_SETTINGS],
    'readwrite',
  );

  const settingsStore = tx.objectStore(STORE_SETTINGS);
  const currentSettings =
    ((await reqPromise(settingsStore.get('meta'))) as
      | ArchiveSettingsRecord
      | undefined) ?? createDefaultSettings();

  const nextNumber = currentSettings.lastDeviceNumber + 1;
  const nextSettings: ArchiveSettingsRecord = {
    ...currentSettings,
    lastDeviceNumber: nextNumber,
  };

  const code = formatDeviceCode(nextNumber);
  const { device, connection, historyEntry } = buildNewDeviceRecords({
    input,
    code,
    now,
  });

  settingsStore.put(nextSettings);
  tx.objectStore(STORE_DEVICES).put(device);
  tx.objectStore(STORE_CONNECTIONS).put(connection);
  tx.objectStore(STORE_HISTORY).put(historyEntry);

  await txPromise(tx);

  return {
    device,
    connection,
    history: [historyEntry],
  };
}

function buildHistoryRecord(params: {
  deviceId: string;
  connectionId: string | null;
  timestamp: string;
  eventType: HistoryEventType;
  fieldChanged: string;
  previousValue: string;
  newValue: string;
  detectionMethod?: DetectionMethod;
  note: string;
}): HistoryRecord {
  return {
    id: generateUuid(),
    deviceId: params.deviceId,
    connectionId: params.connectionId,
    timestamp: params.timestamp,
    eventType: params.eventType,
    fieldChanged: params.fieldChanged,
    previousValue: params.previousValue,
    newValue: params.newValue,
    detectionMethod: params.detectionMethod ?? 'manual',
    note: params.note,
  };
}

export async function updateDeviceManual(
  deviceId: string,
  input: DeviceFormInput,
): Promise<DeviceWithDetails> {
  assertValidFormInput(input);
  const db = await openDatabase();
  const now = new Date().toISOString();

  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY],
    'readwrite',
  );

  const devicesStore = tx.objectStore(STORE_DEVICES);
  const connectionsStore = tx.objectStore(STORE_CONNECTIONS);
  const historyStore = tx.objectStore(STORE_HISTORY);

  const existingDevice = (await reqPromise(devicesStore.get(deviceId))) as
    | DeviceRecord
    | undefined;
  if (!existingDevice) {
    throw new Error('Scheda dispositivo non trovata in archivio.');
  }

  const existingConnections = (await reqPromise(
    connectionsStore.index('by_deviceId').getAll(deviceId),
  )) as ConnectionRecord[];
  const rawExistingConn =
    existingConnections.find((c) => c.isActive) ?? existingConnections[0] ?? null;
  const existingConn = rawExistingConn
    ? normalizeConnectionRecord(rawExistingConn)
    : null;

  const method: DetectionMethod = input.detectionMethod ?? 'manual';
  const updatedDevice: DeviceRecord = {
    ...existingDevice,
    name: input.name.trim(),
    category: input.category,
    brand: input.brand.trim(),
    model: input.model.trim(),
    location: input.location.trim(),
    notes: input.notes.trim(),
    status: input.status,
    lastCensusAt: now,
    lastDetectionMethod: method,
    verificationOutcome:
      method === 'photo'
        ? 'Aggiornato da fotografia'
        : 'Aggiornato manualmente',
    updatedAt: now,
  };

  const connFields = buildNormalizedConnectionFields(input);
  const connectionId = existingConn?.id ?? generateUuid();
  const updatedConn: ConnectionRecord = {
    id: connectionId,
    deviceId,
    ...connFields,
    isActive: true,
    updatedAt: now,
  };

  const newHistoryEntries: HistoryRecord[] = [];
  const noteText = input.changeNote?.trim() ?? '';

  const prevIp = existingConn?.ipAddress ?? '';
  if (prevIp !== updatedConn.ipAddress) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'ip_change',
        fieldChanged: 'ipAddress',
        previousValue: prevIp || '(vuoto)',
        newValue: updatedConn.ipAddress || '(vuoto)',
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  const prevMac = existingConn?.macAddress ?? '';
  if (prevMac !== updatedConn.macAddress) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'mac_change',
        fieldChanged: 'macAddress',
        previousValue: prevMac || '(vuoto)',
        newValue: updatedConn.macAddress || '(vuoto)',
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  const prevMacType = existingConn?.macType ?? 'unknown';
  if (prevMacType !== updatedConn.macType) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'mac_type_change',
        fieldChanged: 'macType',
        previousValue: MAC_TYPE_LABELS[prevMacType],
        newValue: MAC_TYPE_LABELS[updatedConn.macType],
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  const prevIpMode = existingConn?.ipMode ?? 'unknown';
  if (prevIpMode !== updatedConn.ipMode) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'ip_mode_change',
        fieldChanged: 'ipMode',
        previousValue: IP_MODE_LABELS[prevIpMode],
        newValue: IP_MODE_LABELS[updatedConn.ipMode],
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  const prevSsid = existingConn?.ssid ?? '';
  if (prevSsid !== updatedConn.ssid) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'ssid_change',
        fieldChanged: 'ssid',
        previousValue: prevSsid || '(vuoto)',
        newValue: updatedConn.ssid || '(vuoto)',
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  const prevBand = existingConn?.wifiBand ?? 'unknown';
  if (prevBand !== updatedConn.wifiBand) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'band_change',
        fieldChanged: 'wifiBand',
        previousValue: WIFI_BAND_LABELS[prevBand],
        newValue: WIFI_BAND_LABELS[updatedConn.wifiBand],
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  const prevChannel = existingConn?.wifiChannel ?? '';
  if (prevChannel !== updatedConn.wifiChannel) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'channel_change',
        fieldChanged: 'wifiChannel',
        previousValue: prevChannel || '(vuoto)',
        newValue: updatedConn.wifiChannel || '(vuoto)',
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  if (existingDevice.status !== updatedDevice.status) {
    newHistoryEntries.push(
      buildHistoryRecord({
        deviceId,
        connectionId,
        timestamp: now,
        eventType: 'status_change',
        fieldChanged: 'status',
        previousValue: existingDevice.status,
        newValue: updatedDevice.status,
        detectionMethod: method,
        note: noteText,
      }),
    );
  }

  const hasDescriptorChanges =
    existingDevice.name !== updatedDevice.name ||
    existingDevice.category !== updatedDevice.category ||
    existingDevice.brand !== updatedDevice.brand ||
    existingDevice.model !== updatedDevice.model ||
    existingDevice.location !== updatedDevice.location ||
    existingDevice.notes !== updatedDevice.notes ||
    (existingConn?.connectionStatus ?? '') !== updatedConn.connectionStatus ||
    (existingConn?.signalStrength ?? '') !== updatedConn.signalStrength;

  if (newHistoryEntries.length === 0) {
    if (hasDescriptorChanges) {
      newHistoryEntries.push(
        buildHistoryRecord({
          deviceId,
          connectionId,
          timestamp: now,
          eventType: 'manual_update',
          fieldChanged: 'anagrafica',
          previousValue: existingDevice.name,
          newValue: updatedDevice.name,
          detectionMethod: method,
          note:
            noteText ||
            (method === 'photo'
              ? 'Verifica dati da fotografia'
              : 'Aggiornamento dati scheda'),
        }),
      );
    } else {
      newHistoryEntries.push(
        buildHistoryRecord({
          deviceId,
          connectionId,
          timestamp: now,
          eventType: 'periodic_check',
          fieldChanged: 'verifica',
          previousValue: '',
          newValue: 'Dati confermati senza variazioni',
          detectionMethod: method,
          note:
            noteText ||
            (method === 'photo'
              ? 'Verifica periodica da fotografia'
              : 'Verifica periodica manuale'),
        }),
      );
    }
  }

  devicesStore.put(updatedDevice);
  connectionsStore.put(updatedConn);
  for (const entry of newHistoryEntries) {
    historyStore.put(entry);
  }

  const allHistory = (await reqPromise(
    historyStore.index('by_deviceId').getAll(deviceId),
  )) as HistoryRecord[];

  await txPromise(tx);

  return {
    device: updatedDevice,
    connection: updatedConn,
    history: allHistory.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
  };
}

export async function setDeviceStatus(
  deviceId: string,
  nextStatus: DeviceStatus,
  note?: string,
): Promise<DeviceWithDetails> {
  const db = await openDatabase();
  const now = new Date().toISOString();
  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY],
    'readwrite',
  );

  const devicesStore = tx.objectStore(STORE_DEVICES);
  const connectionsStore = tx.objectStore(STORE_CONNECTIONS);
  const historyStore = tx.objectStore(STORE_HISTORY);

  const existing = (await reqPromise(devicesStore.get(deviceId))) as
    | DeviceRecord
    | undefined;
  if (!existing) {
    throw new Error('Scheda dispositivo non trovata in archivio.');
  }

  const updated: DeviceRecord = {
    ...existing,
    status: nextStatus,
    updatedAt: now,
  };
  devicesStore.put(updated);

  if (existing.status !== nextStatus) {
    const defaultNote =
      nextStatus === 'inactive'
        ? 'Dispositivo segnato come non più utilizzato'
        : nextStatus === 'active'
          ? 'Dispositivo riattivato'
          : 'Stato impostato su Da verificare';
    const entry = buildHistoryRecord({
      deviceId,
      connectionId: null,
      timestamp: now,
      eventType: 'status_change',
      fieldChanged: 'status',
      previousValue: existing.status,
      newValue: nextStatus,
      note: note?.trim() || defaultNote,
    });
    historyStore.put(entry);
  }

  const connections = (await reqPromise(
    connectionsStore.index('by_deviceId').getAll(deviceId),
  )) as ConnectionRecord[];
  const history = (await reqPromise(
    historyStore.index('by_deviceId').getAll(deviceId),
  )) as HistoryRecord[];

  await txPromise(tx);

  const rawConn = connections.find((c) => c.isActive) ?? connections[0] ?? null;
  return {
    device: updated,
    connection: rawConn ? normalizeConnectionRecord(rawConn) : null,
    history: history.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
  };
}

export async function markDeviceInactive(
  deviceId: string,
  note = 'Dispositivo segnato come non più utilizzato',
): Promise<DeviceWithDetails> {
  return setDeviceStatus(deviceId, 'inactive', note);
}

export async function reactivateDevice(
  deviceId: string,
  note = 'Dispositivo riattivato',
): Promise<DeviceWithDetails> {
  return setDeviceStatus(deviceId, 'active', note);
}

/**
 * Regola 8: registra un dispositivo sostitutivo creando una nuova scheda
 * con nuovo codice DEV-xxxxxx e, su conferma, segnando la precedente come "Non più utilizzato".
 */
export async function replaceDevice(
  oldDeviceId: string,
  newInput: DeviceFormInput,
  options?: {
    markOldInactive?: boolean;
    replacementNote?: string;
  },
): Promise<{ created: DeviceWithDetails; previous: DeviceWithDetails }> {
  assertValidFormInput(newInput);
  const db = await openDatabase();
  const now = new Date().toISOString();

  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY, STORE_SETTINGS],
    'readwrite',
  );

  const settingsStore = tx.objectStore(STORE_SETTINGS);
  const devicesStore = tx.objectStore(STORE_DEVICES);
  const connectionsStore = tx.objectStore(STORE_CONNECTIONS);
  const historyStore = tx.objectStore(STORE_HISTORY);

  const oldDevice = (await reqPromise(devicesStore.get(oldDeviceId))) as
    | DeviceRecord
    | undefined;
  if (!oldDevice) {
    throw new Error('Scheda precedente da sostituire non trovata in archivio.');
  }

  const currentSettings =
    ((await reqPromise(settingsStore.get('meta'))) as
      | ArchiveSettingsRecord
      | undefined) ?? createDefaultSettings();

  const nextNumber = currentSettings.lastDeviceNumber + 1;
  const nextSettings: ArchiveSettingsRecord = {
    ...currentSettings,
    lastDeviceNumber: nextNumber,
  };
  const newCode = formatDeviceCode(nextNumber);

  const extraNote = options?.replacementNote?.trim()
    ? ` (${options.replacementNote.trim()})`
    : '';

  const { device, connection, historyEntry } = buildNewDeviceRecords({
    input: newInput,
    code: newCode,
    now,
    overrideNote: `Sostituisce ${oldDevice.code}${extraNote}`,
  });

  settingsStore.put(nextSettings);
  devicesStore.put(device);
  connectionsStore.put(connection);
  historyStore.put(historyEntry);

  const shouldDeactivateOld = options?.markOldInactive ?? true;
  let updatedOldDevice = oldDevice;

  if (shouldDeactivateOld) {
    updatedOldDevice = {
      ...oldDevice,
      status: 'inactive',
      updatedAt: now,
    };
    devicesStore.put(updatedOldDevice);

    if (oldDevice.status !== 'inactive') {
      historyStore.put(
        buildHistoryRecord({
          deviceId: oldDeviceId,
          connectionId: null,
          timestamp: now,
          eventType: 'status_change',
          fieldChanged: 'status',
          previousValue: oldDevice.status,
          newValue: 'inactive',
          detectionMethod: newInput.detectionMethod ?? 'manual',
          note: `Sostituito da ${newCode}${extraNote}`,
        }),
      );
    }
  }

  const oldConnections = (await reqPromise(
    connectionsStore.index('by_deviceId').getAll(oldDeviceId),
  )) as ConnectionRecord[];
  const oldHistory = (await reqPromise(
    historyStore.index('by_deviceId').getAll(oldDeviceId),
  )) as HistoryRecord[];

  await txPromise(tx);

  const rawOldConn =
    oldConnections.find((c) => c.isActive) ?? oldConnections[0] ?? null;

  return {
    created: {
      device,
      connection,
      history: [historyEntry],
    },
    previous: {
      device: updatedOldDevice,
      connection: rawOldConn ? normalizeConnectionRecord(rawOldConn) : null,
      history: oldHistory.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    },
  };
}

/**
 * Elimina manualmente la scheda, le relative connessioni e lo storico.
 * Il contatore lastDeviceNumber NON viene toccato (Fase 1.2 / 1.3).
 */
export async function deleteDevice(deviceId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY],
    'readwrite',
  );

  const devicesStore = tx.objectStore(STORE_DEVICES);
  const connectionsStore = tx.objectStore(STORE_CONNECTIONS);
  const historyStore = tx.objectStore(STORE_HISTORY);

  const connKeys = (await reqPromise(
    connectionsStore.index('by_deviceId').getAllKeys(deviceId),
  )) as IDBValidKey[];
  for (const key of connKeys) {
    connectionsStore.delete(key);
  }

  const histKeys = (await reqPromise(
    historyStore.index('by_deviceId').getAllKeys(deviceId),
  )) as IDBValidKey[];
  for (const key of histKeys) {
    historyStore.delete(key);
  }

  devicesStore.delete(deviceId);
  await txPromise(tx);
}

export async function clearArchive(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY, STORE_SETTINGS],
    'readwrite',
  );
  tx.objectStore(STORE_DEVICES).clear();
  tx.objectStore(STORE_CONNECTIONS).clear();
  tx.objectStore(STORE_HISTORY).clear();
  tx.objectStore(STORE_SETTINGS).clear();
  await txPromise(tx);
}

function parseDeviceSequenceNumber(code: string): number {
  const match = code.match(/^DEV-(\d+)$/i);
  if (!match) return 0;
  return Number.parseInt(match[1], 10) || 0;
}

function computeHighestDeviceNumber(
  devices: DeviceRecord[],
  declaredMax: number,
): number {
  let max = Math.max(0, declaredMax);
  for (const dev of devices) {
    const num = parseDeviceSequenceNumber(dev.code);
    if (num > max) max = num;
  }
  return max;
}

export async function exportRawArchive(): Promise<RawArchiveData> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY, STORE_SETTINGS],
    'readwrite',
  );

  const settingsStore = tx.objectStore(STORE_SETTINGS);
  let settings = (await reqPromise(
    settingsStore.get('meta'),
  )) as ArchiveSettingsRecord | undefined;
  if (!settings) {
    settings = createDefaultSettings();
    settingsStore.put(settings);
  }

  const dispositivi = (await reqPromise(
    tx.objectStore(STORE_DEVICES).getAll(),
  )) as DeviceRecord[];
  const rawConns = (await reqPromise(
    tx.objectStore(STORE_CONNECTIONS).getAll(),
  )) as ConnectionRecord[];
  const storico = (await reqPromise(
    tx.objectStore(STORE_HISTORY).getAll(),
  )) as HistoryRecord[];

  await txPromise(tx);

  return {
    dispositivi,
    connessioni: rawConns.map(normalizeConnectionRecord),
    storico,
    impostazioni_archivio: settings,
  };
}

export async function recordLastBackupTimestamp(
  isoTimestamp = new Date().toISOString(),
): Promise<ArchiveSettingsRecord> {
  const db = await openDatabase();
  const tx = db.transaction([STORE_SETTINGS], 'readwrite');
  const settingsStore = tx.objectStore(STORE_SETTINGS);

  const current =
    ((await reqPromise(settingsStore.get('meta'))) as
      | ArchiveSettingsRecord
      | undefined) ?? createDefaultSettings();

  const updated: ArchiveSettingsRecord = {
    ...current,
    lastBackupAt: isoTimestamp,
  };
  settingsStore.put(updated);
  await txPromise(tx);
  return updated;
}

export async function updateLocalPinHash(
  pinHash: string | null,
): Promise<ArchiveSettingsRecord> {
  const db = await openDatabase();
  const tx = db.transaction([STORE_SETTINGS], 'readwrite');
  const settingsStore = tx.objectStore(STORE_SETTINGS);

  const current =
    ((await reqPromise(settingsStore.get('meta'))) as
      | ArchiveSettingsRecord
      | undefined) ?? createDefaultSettings();

  const updated: ArchiveSettingsRecord = {
    ...current,
    pinHash,
  };
  settingsStore.put(updated);
  await txPromise(tx);
  return updated;
}

/**
 * Fase 1.5 - Ripristino integrale: conserva una copia temporanea in memoria
 * prima di sostituire i 3 cassetti dati, mantenendo l'identità e il PIN locali.
 */
export async function importArchiveReplace(
  backup: WifiBackupFile,
): Promise<ImportSummary> {
  // Copia temporanea di sicurezza in memoria prima di toccare IndexedDB
  const safetySnapshot = await exportRawArchive();
  if (!safetySnapshot.impostazioni_archivio) {
    throw new Error('Impossibile leggere lo stato iniziale dell’archivio.');
  }

  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY, STORE_SETTINGS],
    'readwrite',
  );

  const devicesStore = tx.objectStore(STORE_DEVICES);
  const connectionsStore = tx.objectStore(STORE_CONNECTIONS);
  const historyStore = tx.objectStore(STORE_HISTORY);
  const settingsStore = tx.objectStore(STORE_SETTINGS);

  const currentSettings =
    ((await reqPromise(settingsStore.get('meta'))) as
      | ArchiveSettingsRecord
      | undefined) ?? createDefaultSettings();

  const nextDeviceNumber = computeHighestDeviceNumber(
    backup.payload.dispositivi,
    backup.payload.impostazioni_archivio.lastDeviceNumber,
  );

  devicesStore.clear();
  connectionsStore.clear();
  historyStore.clear();

  for (const dev of backup.payload.dispositivi) {
    devicesStore.put(dev);
  }
  for (const conn of backup.payload.connessioni) {
    connectionsStore.put(normalizeConnectionRecord(conn));
  }
  for (const hist of backup.payload.storico) {
    historyStore.put(hist);
  }

  const nextSettings: ArchiveSettingsRecord = {
    ...currentSettings,
    schemaVersion: 1,
    lastDeviceNumber: nextDeviceNumber,
  };
  settingsStore.put(nextSettings);

  await txPromise(tx);

  return {
    mode: 'replace',
    executedAt: new Date().toISOString(),
    sourceInstanceLabel: backup.header.sourceInstanceLabel,
    exportedAt: backup.header.exportedAt,
    integrityVerified: true,
    devicesAdded: backup.payload.dispositivi.length,
    devicesUpdated: 0,
    devicesSkippedOlder: 0,
    historyAdded: backup.payload.storico.length,
    nextDeviceNumber,
    totalDevicesAfter: backup.payload.dispositivi.length,
    conflicts: [],
  };
}

/**
 * Fase 1.5 - Unisci e aggiorna senza duplicati:
 * riconosce le schede tramite UUID permanente, aggiorna le più recenti,
 * unisce lo storico senza duplicati e allinea il contatore DEV-xxxxxx al massimo.
 */
export async function importArchiveMerge(
  backup: WifiBackupFile,
): Promise<ImportSummary> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_DEVICES, STORE_CONNECTIONS, STORE_HISTORY, STORE_SETTINGS],
    'readwrite',
  );

  const devicesStore = tx.objectStore(STORE_DEVICES);
  const connectionsStore = tx.objectStore(STORE_CONNECTIONS);
  const historyStore = tx.objectStore(STORE_HISTORY);
  const settingsStore = tx.objectStore(STORE_SETTINGS);

  const localSettings =
    ((await reqPromise(settingsStore.get('meta'))) as
      | ArchiveSettingsRecord
      | undefined) ?? createDefaultSettings();

  const localDevices = (await reqPromise(
    devicesStore.getAll(),
  )) as DeviceRecord[];
  const localConnections = (await reqPromise(
    connectionsStore.getAll(),
  )) as ConnectionRecord[];
  const localHistory = (await reqPromise(
    historyStore.getAll(),
  )) as HistoryRecord[];

  const localDevById = new Map<string, DeviceRecord>();
  const usedCodeToDevId = new Map<string, string>();
  for (const dev of localDevices) {
    localDevById.set(dev.id, dev);
    usedCodeToDevId.set(dev.code, dev.id);
  }

  const localConnsByDevId = new Map<string, ConnectionRecord[]>();
  for (const conn of localConnections) {
    const list = localConnsByDevId.get(conn.deviceId) ?? [];
    list.push(conn);
    localConnsByDevId.set(conn.deviceId, list);
  }

  const incomingConnsByDevId = new Map<string, ConnectionRecord[]>();
  for (const conn of backup.payload.connessioni) {
    const list = incomingConnsByDevId.get(conn.deviceId) ?? [];
    list.push(normalizeConnectionRecord(conn));
    incomingConnsByDevId.set(conn.deviceId, list);
  }

  const localHistoryIds = new Set(localHistory.map((h) => h.id));

  let highestNumber = Math.max(
    computeHighestDeviceNumber(localDevices, localSettings.lastDeviceNumber),
    computeHighestDeviceNumber(
      backup.payload.dispositivi,
      backup.payload.impostazioni_archivio.lastDeviceNumber,
    ),
  );

  let devicesAdded = 0;
  let devicesUpdated = 0;
  let devicesSkippedOlder = 0;
  let historyAdded = 0;
  const conflicts: ImportConflictItem[] = [];

  for (const inDev of backup.payload.dispositivi) {
    const existingDev = localDevById.get(inDev.id);
    const inConns = incomingConnsByDevId.get(inDev.id) ?? [];

    if (!existingDev) {
      let targetCode = inDev.code;
      const codeOwnerId = usedCodeToDevId.get(inDev.code);
      if (codeOwnerId && codeOwnerId !== inDev.id) {
        highestNumber += 1;
        targetCode = formatDeviceCode(highestNumber);
        conflicts.push({
          deviceId: inDev.id,
          deviceCode: targetCode,
          deviceName: inDev.name,
          reason: `Codice ${inDev.code} già assegnato localmente ad altra scheda: riassegnato a ${targetCode}.`,
        });
      }

      usedCodeToDevId.set(targetCode, inDev.id);
      devicesStore.put({ ...inDev, code: targetCode });
      for (const conn of inConns) {
        connectionsStore.put(conn);
      }
      devicesAdded += 1;
      continue;
    }

    const inTime = new Date(inDev.updatedAt).getTime();
    const localTime = new Date(existingDev.updatedAt).getTime();
    const incomingNewer =
      Number.isFinite(inTime) &&
      (!Number.isFinite(localTime) || inTime > localTime);

    if (incomingNewer) {
      devicesStore.put({
        ...inDev,
        code: existingDev.code,
      });

      const oldConns = localConnsByDevId.get(existingDev.id) ?? [];
      for (const oldConn of oldConns) {
        connectionsStore.delete(oldConn.id);
      }
      for (const conn of inConns) {
        connectionsStore.put(conn);
      }
      devicesUpdated += 1;
    } else {
      devicesSkippedOlder += 1;
      if (
        Number.isFinite(inTime) &&
        Number.isFinite(localTime) &&
        inTime < localTime
      ) {
        conflicts.push({
          deviceId: existingDev.id,
          deviceCode: existingDev.code,
          deviceName: existingDev.name,
          reason:
            'Mantenuta la versione locale perché aggiornata più di recente rispetto al backup.',
        });
      }
    }
  }

  for (const hist of backup.payload.storico) {
    if (!localHistoryIds.has(hist.id)) {
      historyStore.put(hist);
      localHistoryIds.add(hist.id);
      historyAdded += 1;
    }
  }

  const nextSettings: ArchiveSettingsRecord = {
    ...localSettings,
    schemaVersion: 1,
    lastDeviceNumber: highestNumber,
  };
  settingsStore.put(nextSettings);

  await txPromise(tx);

  return {
    mode: 'merge',
    executedAt: new Date().toISOString(),
    sourceInstanceLabel: backup.header.sourceInstanceLabel,
    exportedAt: backup.header.exportedAt,
    integrityVerified: true,
    devicesAdded,
    devicesUpdated,
    devicesSkippedOlder,
    historyAdded,
    nextDeviceNumber: highestNumber,
    totalDevicesAfter: localDevices.length + devicesAdded,
    conflicts,
  };
}
