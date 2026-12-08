import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  STATUS_LABELS,
  STATUS_OPTIONS,
} from '../domain/constants';
import type { DeviceCategory, DeviceStatus } from '../domain/types';

export type StatusFilter = 'all' | DeviceStatus;
export type CategoryFilter = 'all' | DeviceCategory;
export type ViewMode = 'cards' | 'table';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (value: StatusFilter) => void;
  categoryFilter: CategoryFilter;
  onCategoryFilterChange: (value: CategoryFilter) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

export function FilterBar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  viewMode,
  onViewModeChange,
}: FilterBarProps) {
  return (
    <section className="filter-panel" aria-label="Ricerca e filtri dispositivi">
      <div className="filter-top-row">
        <div className="search-input-wrap">
          <label htmlFor="device-search" className="field-hint">
            Cerca per nome, codice DEV, IPv4, MAC, SSID, banda o stanza
          </label>
          <input
            id="device-search"
            type="search"
            className="input-control"
            placeholder="Es. Stampante, 192.168..., AA:BB..., Soggiorno"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      <div className="filter-controls-row">
        <div className="chip-group" role="group" aria-label="Filtra per stato">
          <button
            type="button"
            className="chip"
            aria-pressed={statusFilter === 'all'}
            onClick={() => onStatusFilterChange('all')}
          >
            Tutti
          </button>
          {STATUS_OPTIONS.map((status) => (
            <button
              key={status}
              type="button"
              className="chip"
              aria-pressed={statusFilter === status}
              onClick={() => onStatusFilterChange(status)}
            >
              {STATUS_LABELS[status]}
            </button>
          ))}
        </div>

        <div className="filter-right-group">
          <select
            aria-label="Filtra per categoria"
            className="select-control"
            value={categoryFilter}
            onChange={(e) =>
              onCategoryFilterChange(e.target.value as CategoryFilter)
            }
          >
            <option value="all">Tutte le categorie</option>
            {CATEGORY_OPTIONS.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <div
            className="view-toggle"
            role="group"
            aria-label="Modalità di visualizzazione"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'cards'}
              onClick={() => onViewModeChange('cards')}
            >
              Card
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              onClick={() => onViewModeChange('table')}
            >
              Tabella
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
