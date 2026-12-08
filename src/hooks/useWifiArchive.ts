import { useCallback, useEffect, useState } from 'react';
import {
  buildBackupFile,
  buildCsvExport,
  formatBackupFileName,
  formatCsvFileName,
  triggerTextDownload,
  type ImportMode,
  type ImportSummary,
  type WifiBackupFile,
} from '../domain/backup';
import {
  createDeviceManual,
  deleteDevice,
  exportRawArchive,
  importArchiveMerge,
  importArchiveReplace,
  loadArchive,
  markDeviceInactive,
  reactivateDevice,
  recordLastBackupTimestamp,
  replaceDevice,
  requestPersistentStorage,
  updateDeviceManual,
  updateLocalPinHash,
} from '../domain/storage';
import type {
  ArchiveSnapshot,
  DeviceFormInput,
  DeviceWithDetails,
} from '../domain/types';

export function useWifiArchive() {
  const [snapshot, setSnapshot] = useState<ArchiveSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const data = await loadArchive();
      setSnapshot(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossibile caricare l'archivio locale IndexedDB.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void requestPersistentStorage().then((granted) => {
      setStoragePersisted(granted);
    });
  }, [refresh]);

  const addDevice = useCallback(
    async (input: DeviceFormInput): Promise<DeviceWithDetails> => {
      const created = await createDeviceManual(input);
      await refresh();
      return created;
    },
    [refresh],
  );

  const updateDevice = useCallback(
    async (
      deviceId: string,
      input: DeviceFormInput,
    ): Promise<DeviceWithDetails> => {
      const updated = await updateDeviceManual(deviceId, input);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const setInactive = useCallback(
    async (deviceId: string, note?: string): Promise<DeviceWithDetails> => {
      const updated = await markDeviceInactive(deviceId, note);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const reactivate = useCallback(
    async (deviceId: string, note?: string): Promise<DeviceWithDetails> => {
      const updated = await reactivateDevice(deviceId, note);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const replaceExistingDevice = useCallback(
    async (
      oldDeviceId: string,
      newInput: DeviceFormInput,
      options?: { markOldInactive?: boolean; replacementNote?: string },
    ) => {
      const result = await replaceDevice(oldDeviceId, newInput, options);
      await refresh();
      return result;
    },
    [refresh],
  );

  const removeDevice = useCallback(
    async (deviceId: string): Promise<void> => {
      await deleteDevice(deviceId);
      await refresh();
    },
    [refresh],
  );

  const exportJsonBackup = useCallback(async (): Promise<string> => {
    const raw = await exportRawArchive();
    const backup = await buildBackupFile(raw);
    const filename = formatBackupFileName();
    triggerTextDownload(
      JSON.stringify(backup, null, 2),
      filename,
      'application/json;charset=utf-8',
    );
    await recordLastBackupTimestamp(backup.header.exportedAt);
    await refresh();
    return filename;
  }, [refresh]);

  const exportCsvList = useCallback((): string => {
    const currentItems = snapshot?.items ?? [];
    const csv = buildCsvExport(currentItems);
    const filename = formatCsvFileName();
    triggerTextDownload(csv, filename, 'text/csv;charset=utf-8');
    return filename;
  }, [snapshot?.items]);

  const applyBackupImport = useCallback(
    async (
      backup: WifiBackupFile,
      mode: ImportMode,
    ): Promise<ImportSummary> => {
      const summary =
        mode === 'replace'
          ? await importArchiveReplace(backup)
          : await importArchiveMerge(backup);
      await refresh();
      return summary;
    },
    [refresh],
  );

  const savePinHash = useCallback(
    async (pinHash: string | null): Promise<void> => {
      await updateLocalPinHash(pinHash);
      await refresh();
    },
    [refresh],
  );

  return {
    snapshot,
    items: snapshot?.items ?? [],
    settings: snapshot?.settings ?? null,
    counts: snapshot?.counts ?? { devices: 0, connections: 0, history: 0 },
    loading,
    error,
    storagePersisted,
    refresh,
    addDevice,
    updateDevice,
    setInactive,
    reactivate,
    replaceExistingDevice,
    removeDevice,
    exportJsonBackup,
    exportCsvList,
    applyBackupImport,
    savePinHash,
  };
}
