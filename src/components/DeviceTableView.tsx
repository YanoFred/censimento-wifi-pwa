import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  WIFI_BAND_LABELS,
} from '../domain/constants';
import type { DeviceWithDetails } from '../domain/types';

interface DeviceTableViewProps {
  items: DeviceWithDetails[];
  onSelect: (item: DeviceWithDetails) => void;
}

export function DeviceTableView({ items, onSelect }: DeviceTableViewProps) {
  return (
    <div
      className="table-wrapper"
      role="region"
      aria-label="Tabella dispositivi Wi-Fi"
      tabIndex={0}
    >
      <table className="device-table">
        <thead>
          <tr>
            <th scope="col">Codice</th>
            <th scope="col">Dispositivo</th>
            <th scope="col">Categoria</th>
            <th scope="col">Stato</th>
            <th scope="col">IPv4</th>
            <th scope="col">MAC</th>
            <th scope="col">SSID</th>
            <th scope="col">Banda / Canale</th>
            <th scope="col">Posizione</th>
            <th scope="col">Azione</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const { device, connection } = item;
            return (
              <tr key={device.id}>
                <td className="mono">{device.code}</td>
                <td>
                  <strong>{device.name}</strong>
                </td>
                <td>{CATEGORY_LABELS[device.category]}</td>
                <td>
                  <span className={`status-pill status-pill--${device.status}`}>
                    {STATUS_LABELS[device.status]}
                  </span>
                </td>
                <td className="mono">{connection?.ipAddress || '—'}</td>
                <td className="mono">{connection?.macAddress || '—'}</td>
                <td>{connection?.ssid || '—'}</td>
                <td>
                  {connection &&
                  (connection.wifiBand !== 'unknown' || connection.wifiChannel)
                    ? [
                        connection.wifiBand !== 'unknown'
                          ? WIFI_BAND_LABELS[connection.wifiBand]
                          : '',
                        connection.wifiChannel
                          ? `Ch. ${connection.wifiChannel}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : '—'}
                </td>
                <td>{device.location || '—'}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onSelect(item)}
                  >
                    Dettagli
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
