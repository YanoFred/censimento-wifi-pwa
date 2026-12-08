import { useMemo, useRef, useState } from 'react';
import { ArchiveInfoDialog } from './components/ArchiveInfoDialog';
import { DeviceCardList } from './components/DeviceCardList';
import { DeviceDetailDialog } from './components/DeviceDetailDialog';
import { DeviceFormDialog } from './components/DeviceFormDialog';
import type { CategoryFilter, StatusFilter, ViewMode } from './components/FilterBar';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { NewCensusDialog } from './components/NewCensusDialog';
import { OnboardingView } from './components/OnboardingView';
import { DeviceTableView } from './components/DeviceTableView';
import { WIFI_BAND_LABELS } from './domain/constants';
import {
  revokeTemporaryPhoto,
  type TemporaryPhoto,
} from './domain/photoSession';
import type { DeviceFormInput, DeviceWithDetails } from './domain/types';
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
    removeDevice,
  } = useWifiArchive();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');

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

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter(({ device, connection }) => {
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
  }, [items, searchQuery, statusFilter, categoryFilter]);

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

  const handleMarkInactive = async (deviceId: string) => {
    const updated = await setInactive(deviceId);
    setFeedback(`Scheda ${updated.device.code} segnata come non più utilizzata.`);
  };

  const handleDeleteDevice = async (deviceId: string) => {
    await removeDevice(deviceId);
    setSelectedDeviceId(null);
    setFeedback('Scheda eliminata definitivamente dall’archivio locale.');
  };

  return (
    <div className="app-shell">
      <Header
        deviceCount={items.length}
        onOpenArchiveInfo={() => setArchiveInfoOpen(true)}
      />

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
        />
      ) : (
        <>
          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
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
      />

      <DeviceDetailDialog
        item={selectedItem}
        onClose={() => setSelectedDeviceId(null)}
        onEdit={handleOpenEdit}
        onUpdateWithPhoto={handleUpdateWithPhoto}
        onMarkInactive={handleMarkInactive}
        onDelete={handleDeleteDevice}
      />

      <ArchiveInfoDialog
        open={archiveInfoOpen}
        onClose={() => setArchiveInfoOpen(false)}
        settings={settings}
        counts={counts}
        storagePersisted={storagePersisted}
      />
    </div>
  );
}

export default App;
