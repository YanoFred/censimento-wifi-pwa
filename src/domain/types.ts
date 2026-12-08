export type DeviceCategory =
  | 'pc'
  | 'tv'
  | 'smartphone'
  | 'camera'
  | 'printer'
  | 'router'
  | 'iot'
  | 'pv'
  | 'smart_plug'
  | 'thermostat'
  | 'firestick'
  | 'oven'
  | 'air_conditioner'
  | 'other';

export type DeviceStatus = 'active' | 'inactive' | 'to_verify';

export type DetectionMethod = 'manual' | 'photo';

export type MacType = 'fixed' | 'random' | 'unknown';

export type IpMode = 'dhcp' | 'manual' | 'unknown';

export type WifiBand = '2.4ghz' | '5ghz' | 'unknown';

export type HistoryEventType =
  | 'first_census'
  | 'ip_change'
  | 'mac_change'
  | 'mac_type_change'
  | 'ip_mode_change'
  | 'ssid_change'
  | 'band_change'
  | 'channel_change'
  | 'status_change'
  | 'manual_update'
  | 'periodic_check';

export interface DeviceRecord {
  id: string;
  code: string;
  name: string;
  category: DeviceCategory;
  brand: string;
  model: string;
  location: string;
  notes: string;
  status: DeviceStatus;
  firstCensusAt: string;
  lastCensusAt: string;
  lastDetectionMethod: DetectionMethod;
  verificationOutcome: string;
  updatedAt: string;
}

export interface ConnectionRecord {
  id: string;
  deviceId: string;
  macAddress: string;
  macType: MacType;
  ipAddress: string;
  ssid: string;
  ipMode: IpMode;
  wifiBand: WifiBand;
  wifiChannel: string;
  connectionStatus: string;
  signalStrength: string;
  isActive: boolean;
  updatedAt: string;
}

export interface HistoryRecord {
  id: string;
  deviceId: string;
  connectionId: string | null;
  timestamp: string;
  eventType: HistoryEventType;
  fieldChanged: string;
  previousValue: string;
  newValue: string;
  detectionMethod: DetectionMethod;
  note: string;
}

export interface ArchiveSettingsRecord {
  key: 'meta';
  schemaVersion: 1;
  lastDeviceNumber: number;
  instanceId: string;
  instanceLabel: string;
  lastBackupAt: string | null;
  pinHash: string | null;
}

export interface DeviceWithDetails {
  device: DeviceRecord;
  connection: ConnectionRecord | null;
  history: HistoryRecord[];
}

export interface DeviceFormInput {
  name: string;
  category: DeviceCategory;
  brand: string;
  model: string;
  location: string;
  notes: string;
  status: DeviceStatus;
  macAddress: string;
  macType: MacType;
  ipAddress: string;
  ssid: string;
  ipMode: IpMode;
  wifiBand: WifiBand;
  wifiChannel: string;
  connectionStatus: string;
  signalStrength: string;
  detectionMethod?: DetectionMethod;
  changeNote?: string;
}

export interface ValidationConflict {
  type: 'mac_duplicate' | 'ip_conflict';
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  value: string;
  message: string;
}

export interface FormValidationErrors {
  name?: string;
  macAddress?: string;
  ipAddress?: string;
  wifiChannel?: string;
}

export interface FormValidationWarning {
  field: 'macAddress' | 'ipAddress' | 'wifiBand' | 'wifiChannel';
  code:
    | 'missing_mac'
    | 'suspicious_ipv4'
    | 'band_channel_mismatch'
    | 'band_suggested_from_channel';
  message: string;
  suggestedBand?: WifiBand;
}

export interface ArchiveSnapshot {
  settings: ArchiveSettingsRecord;
  items: DeviceWithDetails[];
  counts: {
    devices: number;
    connections: number;
    history: number;
  };
}
