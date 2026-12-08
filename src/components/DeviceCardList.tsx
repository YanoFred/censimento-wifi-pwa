import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  WIFI_BAND_LABELS,
} from '../domain/constants';
import type { DeviceWithDetails } from '../domain/types';
import { CategoryIcon } from './CategoryIcon';

interface DeviceCardListProps {
  items: DeviceWithDetails[];
  onSelect: (item: DeviceWithDetails) => void;
}

export function DeviceCardList({ items, onSelect }: DeviceCardListProps) {
  return (
    <div className="device-grid">
      {items.map((item) => {
        const { device, connection } = item;
        return (
          <button
            key={device.id}
            type="button"
            className="device-card"
            onClick={() => onSelect(item)}
          >
            <CategoryIcon category={device.category} />

            <div className="device-card-body">
              <div className="device-card-header">
                <span className="device-name">{device.name}</span>
                <span className="device-code">{device.code}</span>
              </div>

              <div className="device-meta-row">
                <span className={`status-pill status-pill--${device.status}`}>
                  {STATUS_LABELS[device.status]}
                </span>
                <span>{CATEGORY_LABELS[device.category]}</span>
                {device.location ? <span>{device.location}</span> : null}
              </div>

              <div className="device-meta-row">
                <span>
                  IPv4:{' '}
                  <strong className="mono">
                    {connection?.ipAddress || 'Non indicato'}
                  </strong>
                </span>
                <span>
                  MAC:{' '}
                  <strong className="mono">
                    {connection?.macAddress || 'Non indicato'}
                  </strong>
                </span>
                {connection?.ssid ? <span>SSID: {connection.ssid}</span> : null}
                {connection &&
                (connection.wifiBand !== 'unknown' || connection.wifiChannel) ? (
                  <span>
                    {[
                      connection.wifiBand !== 'unknown'
                        ? WIFI_BAND_LABELS[connection.wifiBand]
                        : '',
                      connection.wifiChannel
                        ? `Ch. ${connection.wifiChannel}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
