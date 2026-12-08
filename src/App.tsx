import { useMemo, useRef, useState } from 'react';
import { ArchiveInfoDialog } from './components/ArchiveInfoDialog';
import { DeviceCardList } from './components/DeviceCardList';
import { DeviceDetailDialog } from './components/DeviceDetailDialog';
import { DeviceFormDialog } from './components/DeviceFormDialog';
import type { CategoryFilter, StatusFilter, ViewMode } from './components/FilterBar';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { ImportBackupDialog } from './components/ImportBackupDialog';
import { NewCensusDialog } from './components/NewCensusDialog';
import { OnboardingView } from './components/OnboardingView';
import { PinLockScreen } from './components/PinLockScreen';
import { DeviceTableView } from './components/DeviceTableView';
import { computeArchiveHealth } from './domain/archiveMatcher';
import type { ImportMode, WifiBackupFile } from './domain/backup';
import { WIFI_BAND_LABELS } from './domain/constants';
import {
  getPreferredInitialViewMode,
  readSavedViewMode,
  saveViewMode,
} from './domain/pwa';
import {
  revokeTemporaryPhoto,
  type TemporaryPhoto,
} from './domain/photoSession';
import type { DeviceFormInput, DeviceWithDetails } from './domain/types';
import { usePwa } from './hooks/usePwa';
import { useWifiArchive } from './hooks/useWifiArchive';

export function App() {
  const {
    items,
    settings,
    counts,
    loading,
    error,
    storagePersisted,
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
  } = useWifiArchive();

  const pwa = usePwa();

  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [importBackupOpen, setImportBackupOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [showOnlyAnomalies, setShowOnlyAnomalies] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    getPreferredInitialViewMode(
      typeof window !== 'undefined' ? window.innerWidth : undefined,
      readSavedViewMode(),
    ),
  );

  const [censusChoiceOpen, setCensusChoiceOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DeviceWithDetails | null>(null);
  const [initialPhoto, setInitialPhoto] = useState<TemporaryPhoto | null>(null);
  const pendingPhotoRef = useRef<TemporaryPhoto | null>(null);

  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [archiveInfoOpen, setArchiveInfoOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedItem = useMemo(
    () => items.find((item) => item.device.id === selectedDeviceId) ?? null,
    [items, selectedDeviceId],
  );

  const archiveHealth = useMemo(() => computeArchiveHealth(items), [items]);
  const hasAnomalies = archiveHealth.anomalyDeviceIds.size > 0;
  const activeAnomalyFilter = showOnlyAnomalies && hasAnomalies;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter(({ device, connection }) => {
      if (activeAnomalyFilter && !archiveHealth.anomalyDeviceIds.has(device.id)) {
        return false;
      }
      if (statusFilter !== 'all' && device.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && device.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        device.code,
        device.name,
        device.brand,
        device.model,
        device.location,
        device.notes,
        connection?.ipAddress ?? '',
        connection?.macAddress ?? '',
        connection?.ssid ?? '',
        connection ? WIFI_BAND_LABELS[connection.wifiBand] : '',
        connection?.wifiChannel ?? '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [
    items,
    searchQuery,
    statusFilter,
    categoryFilter,
    activeAnomalyFilter,
    archiveHealth.anomalyDeviceIds,
  ]);

  const handleOpenManualCreate = () => {
    setCensusChoiceOpen(false);
    setEditingItem(null);
    setInitialPhoto(null);
    pendingPhotoRef.current = null;
    setFormOpen(true);
  };

  const handlePhotoReadyFromChoice = (photo: TemporaryPhoto) => {
    setCensusChoiceOpen(false);
    setEditingItem(null);
    pendingPhotoRef.current = photo;
    setInitialPhoto(photo);
    setFormOpen(true);
  };

  const handleOpenEdit = (item: DeviceWithDetails) => {
    setSelectedDeviceId(null);
    setEditingItem(item);
    setInitialPhoto(null);
    pendingPhotoRef.current = null;
    setFormOpen(true);
  };

  const handleUpdateWithPhoto = (item: DeviceWithDetails) => {
    setSelectedDeviceId(null);
    setEditingItem(item);
    setInitialPhoto(null);
    pendingPhotoRef.current = null;
    setFormOpen(true);
  };

  const handleCloseForm = () => {
    if (pendingPhotoRef.current) {
      revokeTemporaryPhoto(pendingPhotoRef.current);
      pendingPhotoRef.current = null;
    }
    setInitialPhoto(null);
    setFormOpen(false);
  };

  const handleSaveForm = async (input: DeviceFormInput) => {
    if (editingItem) {
      const updated = await updateDevice(editingItem.device.id, input);
      setFeedback(`Scheda ${updated.device.code} aggiornata.`);
    } else {
      const created = await addDevice(input);
      setFeedback(`Creata scheda ${created.device.code} (${created.device.name}).`);
    }
    pendingPhotoRef.current = null;
    setInitialPhoto(null);
  };

  const handleUpdateExisting = async (
    targetItem: DeviceWithDetails,
    mergedInput: DeviceFormInput,
  ) => {
    const updated = await updateDevice(targetItem.device.id, mergedInput);
    setFeedback(
      `Scheda ${updated.device.code} (${updated.device.name}) aggiornata senza duplicati.`,
    );
    pendingPhotoRef.current = null;
    setInitialPhoto(null);
  };

  const handleReplaceDevice = async (
    oldItem: DeviceWithDetails,
    newInput: DeviceFormInput,
  ) => {
    const result = await replaceExistingDevice(oldItem.device.id, newInput, {
      markOldInactive: true,
    });
    setFeedback(
      `Creata nuova scheda ${result.created.device.code} in sostituzione di ${result.previous.device.code} (segnata "Non più utilizzato").`,
    );
    pendingPhotoRef.current = null;
    setInitialPhoto(null);
  };

  const handleMarkInactive = async (deviceId: string, note?: string) => {
    const updated = await setInactive(deviceId, note);
    setFeedback(`Scheda ${updated.device.code} segnata come non più utilizzata.`);
  };

  const handleReactivate = async (deviceId: string, note?: string) => {
    const updated = await reactivate(deviceId, note);
    setFeedback(`Scheda ${updated.device.code} riattivata.`);
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  };

  const handleInstallPwa = async () => {
    const outcome = await pwa.triggerInstall();
    if (outcome === 'accepted') {
      setFeedback('App installata sul dispositivo.');
    }
  };

  const handleExportJson = async () => {
    const filename = await exportJsonBackup();
    setFeedback(`Backup JSON esportato: ${filename}`);
  };

  const handleExportCsv = () => {
    const filename = exportCsvList();
    setFeedback(`Elenco CSV esportato: ${filename}`);
  };

  const handleConfirmImport = async (
    backup: WifiBackupFile,
    mode: ImportMode,
  ) => {
    const summary = await applyBackupImport(backup, mode);
    setFeedback(
      `Importazione completata: ${summary.devicesAdded} aggiunte, ${summary.devicesUpdated} aggiornate.`,
    );
    return summary;
  };

  const handleSavePinHash = async (pinHash: string | null) => {
    await savePinHash(pinHash);
    setPinUnlocked(true);
    setFeedback(
      pinHash
        ? 'PIN locale attivato su questo dispositivo.'
        : 'PIN locale disattivato.',
    );
  };

  if (!loading && settings?.pinHash && !pinUnlocked) {
    return (
      <div className="app-shell">
        <PinLockScreen
          storedPinHash={settings.pinHash}
          onUnlock={() => setPinUnlocked(true)}
        />
      </div>
    );
  }

  const handleDeleteDevice = async (deviceId: string) => {
    await removeDevice(deviceId);
    setSelectedDeviceId(null);
    setFeedback('Scheda eliminata definitivamente dall’archivio locale.');
  };

  return (
    <div className="app-shell">
      <Header
        deviceCount={items.length}
        isOnline={pwa.isOnline}
        canInstall={pwa.canInstallPrompt}
        isInstalled={pwa.isInstalled}
        onInstallClick={() => {
          void handleInstallPwa();
        }}
        onOpenArchiveInfo={() => setArchiveInfoOpen(true)}
      />

      {pwa.updateAvailable ? (
        <div className="pwa-banner" role="status">
          <span>È disponibile una nuova versione dell’app.</span>
          <button
            type="button"
            className="btn btn-tonal btn-sm"
            onClick={pwa.applyUpdate}
          >
            Aggiorna ora
          </button>
        </div>
      ) : null}

      {!pwa.isOnline ? (
        <div className="pwa-banner pwa-banner--offline" role="status">
          <span>
            Modalità offline attiva: puoi consultare e modificare l’archivio
            locale normalmente.
          </span>
        </div>
      ) : null}

      {feedback ? (
        <div className="toast-banner" role="status" aria-live="polite">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div className="alert-box alert-box--danger" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p aria-live="polite">Caricamento archivio locale…</p>
      ) : items.length === 0 ? (
        <OnboardingView
          onStartWithPhoto={() => setCensusChoiceOpen(true)}
          onAddFirstDeviceManual={handleOpenManualCreate}
          onImportBackup={() => setImportBackupOpen(true)}
        />
      ) : (
        <>
          {hasAnomalies ? (
            <section
              className="health-banner"
              aria-label="Controllo anomalie archivio"
            >
              <div className="health-banner-text">
                <strong>
                  Controllo archivio: {archiveHealth.anomalyDeviceIds.size}{' '}
                  {archiveHealth.anomalyDeviceIds.size === 1
                    ? 'scheda richiede attenzione'
                    : 'schede richiedono attenzione'}
                </strong>
                <span className="field-hint">
                  {[
                    archiveHealth.duplicateMacGroups.length > 0
                      ? `MAC duplicati: ${archiveHealth.duplicateMacGroups.length}`
                      : '',
                    archiveHealth.ipConflictGroups.length > 0
                      ? `Conflitti IPv4: ${archiveHealth.ipConflictGroups.length}`
                      : '',
                    archiveHealth.toVerifyItems.length > 0
                      ? `Da verificare: ${archiveHealth.toVerifyItems.length}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowOnlyAnomalies((prev) => !prev)}
              >
                {activeAnomalyFilter
                  ? 'Mostra tutti'
                  : 'Mostra solo anomalie'}
              </button>
            </section>
          ) : null}

          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
          />

          {filteredItems.length === 0 ? (
            <div className="empty-filter">
              Nessun dispositivo corrisponde ai filtri o alla ricerca impostata.
            </div>
          ) : viewMode === 'table' ? (
            <DeviceTableView
              items={filteredItems}
              onSelect={(item) => setSelectedDeviceId(item.device.id)}
            />
          ) : (
            <DeviceCardList
              items={filteredItems}
              onSelect={(item) => setSelectedDeviceId(item.device.id)}
            />
          )}
        </>
      )}

      {!loading && items.length > 0 ? (
        <div className="fab-bar">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCensusChoiceOpen(true)}
          >
            + Nuovo censimento
          </button>
        </div>
      ) : null}

      <NewCensusDialog
        open={censusChoiceOpen}
        onClose={() => setCensusChoiceOpen(false)}
        onPhotoReady={handlePhotoReadyFromChoice}
        onManual={handleOpenManualCreate}
      />

      <DeviceFormDialog
        open={formOpen}
        editingItem={editingItem}
        existingItems={items}
        initialPhoto={initialPhoto}
        onClose={handleCloseForm}
        onSubmit={handleSaveForm}
        onUpdateExisting={handleUpdateExisting}
        onReplaceDevice={handleReplaceDevice}
      />

      <DeviceDetailDialog
        item={selectedItem}
        isAnomaly={
          selectedItem
            ? archiveHealth.anomalyDeviceIds.has(selectedItem.device.id)
            : false
        }
        onClose={() => setSelectedDeviceId(null)}
        onEdit={handleOpenEdit}
        onUpdateWithPhoto={handleUpdateWithPhoto}
        onMarkInactive={handleMarkInactive}
        onReactivate={handleReactivate}
        onDelete={handleDeleteDevice}
      />

      <ArchiveInfoDialog
        open={archiveInfoOpen}
        onClose={() => setArchiveInfoOpen(false)}
        settings={settings}
        counts={counts}
        storagePersisted={storagePersisted}
        isOnline={pwa.isOnline}
        isInstalled={pwa.isInstalled}
        canInstall={pwa.canInstallPrompt}
        platform={pwa.platform}
        onInstallClick={() => {
          void handleInstallPwa();
        }}
        onExportJson={handleExportJson}
        onExportCsv={handleExportCsv}
        onOpenImport={() => {
          setArchiveInfoOpen(false);
          setImportBackupOpen(true);
        }}
        onSavePinHash={handleSavePinHash}
        onLockNow={() => {
          setArchiveInfoOpen(false);
          setPinUnlocked(false);
        }}
      />

      <ImportBackupDialog
        open={importBackupOpen}
        hasExistingDevices={items.length > 0}
        onClose={() => setImportBackupOpen(false)}
        onConfirmImport={handleConfirmImport}
      />
    </div>
  );
}

export default App;
