import { useCallback, useEffect, useState } from 'react';
import {
  createDeviceManual,
  deleteDevice,
  loadArchive,
  markDeviceInactive,
  reactivateDevice,
  replaceDevice,
  requestPersistentStorage,
  updateDeviceManual,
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
  };
}
