import type {
  DeviceCategory,
  DeviceStatus,
  HistoryEventType,
  IpMode,
  MacType,
  WifiBand,
} from './types';

export const APP_VERSION = '0.7.0';

export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  pc: 'PC / Notebook',
  tv: 'Smart TV / Media',
  smartphone: 'Smartphone / Tablet',
  camera: 'Telecamera',
  printer: 'Stampante',
  router: 'Router / Access Point',
  iot: 'Domotica / IoT',
  pv: 'PV',
  smart_plug: 'Prese Smart',
  thermostat: 'Termostato WiFi',
  firestick: 'Firestick',
  oven: 'Forno',
  air_conditioner: 'Condizionatore',
  other: 'Altro dispositivo',
};

export const STATUS_LABELS: Record<DeviceStatus, string> = {
  active: 'Attivo',
  to_verify: 'Da verificare',
  inactive: 'Non più utilizzato',
};

export const MAC_TYPE_LABELS: Record<MacType, string> = {
  fixed: 'Fisso (hardware)',
  random: 'Privato / Casuale',
  unknown: 'Non noto',
};

export const IP_MODE_LABELS: Record<IpMode, string> = {
  dhcp: 'DHCP (automatico)',
  manual: 'Manuale (statico)',
  unknown: 'Non noto',
};

export const WIFI_BAND_LABELS: Record<WifiBand, string> = {
  unknown: 'Non nota',
  '2.4ghz': '2,4 GHz',
  '5ghz': '5 GHz',
};

export const WIFI_BAND_OPTIONS: WifiBand[] = ['unknown', '2.4ghz', '5ghz'];

export const HISTORY_EVENT_LABELS: Record<HistoryEventType, string> = {
  first_census: 'Primo censimento',
  ip_change: 'Cambio indirizzo IPv4',
  mac_change: 'Cambio indirizzo MAC',
  mac_type_change: 'Cambio tipo MAC',
  ip_mode_change: 'Cambio modalità IPv4',
  ssid_change: 'Cambio rete Wi-Fi (SSID)',
  band_change: 'Cambio banda di rete',
  channel_change: 'Cambio canale Wi-Fi',
  status_change: 'Cambio stato',
  manual_update: 'Aggiornamento manuale',
  periodic_check: 'Verifica periodica',
};

export const CATEGORY_OPTIONS: DeviceCategory[] = [
  'pc',
  'smartphone',
  'tv',
  'firestick',
  'camera',
  'printer',
  'router',
  'iot',
  'pv',
  'smart_plug',
  'thermostat',
  'oven',
  'air_conditioner',
  'other',
];

export const STATUS_OPTIONS: DeviceStatus[] = [
  'active',
  'to_verify',
  'inactive',
];
