import { describe, expect, it } from 'vitest';
import {
  findArchiveConflicts,
  formatDeviceCode,
  getFormValidationWarnings,
  inferBandFromChannel,
  isLikelyRandomMac,
  isReservedOrBroadcastMac,
  isSuspiciousLanIpv4,
  isValidIpv4,
  isValidMac,
  isValidWifiChannel,
  normalizeMac,
  validateDeviceForm,
} from '../../src/domain/validators';
import type { DeviceWithDetails } from '../../src/domain/types';

describe('validators', () => {
  it('normalizza formati MAC diversi in AA:BB:CC:DD:EE:FF', () => {
    expect(normalizeMac('aa-bb-cc-dd-ee-ff')).toBe('AA:BB:CC:DD:EE:FF');
    expect(normalizeMac('aabb.ccdd.eeff')).toBe('AA:BB:CC:DD:EE:FF');
    expect(normalizeMac('001122334455')).toBe('00:11:22:33:44:55');
    expect(normalizeMac('   ')).toBe('');
  });

  it('valida MAC e consente valore vuoto per la Regola 5', () => {
    expect(isValidMac('')).toBe(true);
    expect(isValidMac('00:11:22:33:44:55')).toBe(true);
    expect(isValidMac('00:11:22:ZZ:44:55')).toBe(false);
    expect(isValidMac('1234')).toBe(false);
  });

  it('rileva correttamente il bit di MAC privato/casuale', () => {
    expect(isLikelyRandomMac('02:11:22:33:44:55')).toBe(true);
    expect(isLikelyRandomMac('DA:A1:19:00:00:01')).toBe(true);
    expect(isLikelyRandomMac('00:11:22:33:44:55')).toBe(false);
  });

  it('valida IPv4 in modo rigoroso e consente campo vuoto', () => {
    expect(isValidIpv4('')).toBe(true);
    expect(isValidIpv4('192.168.100.15')).toBe(true);
    expect(isValidIpv4('192.168.100.256')).toBe(false);
    expect(isValidIpv4('192.168.01.15')).toBe(false);
    expect(isValidIpv4('non-un-ip')).toBe(false);
  });

  it('formatta il codice progressivo DEV-xxxxxx', () => {
    expect(formatDeviceCode(1)).toBe('DEV-000001');
    expect(formatDeviceCode(42)).toBe('DEV-000042');
  });

  it('valida il canale Wi-Fi (vuoto o intero 1–196)', () => {
    expect(isValidWifiChannel('')).toBe(true);
    expect(isValidWifiChannel('6')).toBe(true);
    expect(isValidWifiChannel('36')).toBe(true);
    expect(isValidWifiChannel('0')).toBe(false);
    expect(isValidWifiChannel('200')).toBe(false);
    expect(isValidWifiChannel('abc')).toBe(false);
  });

  it('valida i campi obbligatori del form e segnala errori chiari', () => {
    const errors = validateDeviceForm({
      name: '   ',
      macAddress: 'XYZ',
      ipAddress: '999.1.1.1',
      wifiChannel: '999',
    });
    expect(errors.name).toBeTruthy();
    expect(errors.macAddress).toBeTruthy();
    expect(errors.ipAddress).toBeTruthy();
    expect(errors.wifiChannel).toBeTruthy();
  });

  it('blocca MAC nulli o broadcast riservati come non validi per un dispositivo', () => {
    expect(isReservedOrBroadcastMac('00:00:00:00:00:00')).toBe(true);
    expect(isReservedOrBroadcastMac('ff-ff-ff-ff-ff-ff')).toBe(true);
    expect(isReservedOrBroadcastMac('00:11:22:33:44:55')).toBe(false);

    const errors = validateDeviceForm({
      name: 'Dispositivo Demo',
      macAddress: 'FF:FF:FF:FF:FF:FF',
      ipAddress: '192.168.100.10',
    });
    expect(errors.macAddress).toContain('riservato');
  });

  it('rileva IPv4 sospetti e incoerenze banda/canale Wi-Fi negli avvisi', () => {
    expect(isSuspiciousLanIpv4('255.255.255.0')).toContain('subnet mask');
    expect(isSuspiciousLanIpv4('127.0.0.1')).toContain('loopback');
    expect(isSuspiciousLanIpv4('192.168.100.50')).toBeNull();

    expect(inferBandFromChannel('6')).toBe('2.4ghz');
    expect(inferBandFromChannel('36')).toBe('5ghz');

    const warnings = getFormValidationWarnings({
      macAddress: '',
      ipAddress: '255.255.255.0',
      wifiBand: '2.4ghz',
      wifiChannel: '36',
    });
    expect(warnings.map((w) => w.code)).toEqual([
      'missing_mac',
      'suspicious_ipv4',
      'band_channel_mismatch',
    ]);
  });

  it('rileva duplicati MAC e conflitti IP senza bloccare la modifica corrente', () => {
    const existing: DeviceWithDetails[] = [
      {
        device: {
          id: 'dev-1',
          code: 'DEV-000001',
          name: 'Stampante Demo',
          category: 'printer',
          brand: 'MarcaDemo',
          model: 'M100',
          location: 'Studio',
          notes: '',
          status: 'active',
          firstCensusAt: '2026-12-08T09:00:00.000Z',
          lastCensusAt: '2026-12-08T09:00:00.000Z',
          lastDetectionMethod: 'manual',
          verificationOutcome: 'Verificato manualmente',
          updatedAt: '2026-12-08T09:00:00.000Z',
        },
        connection: {
          id: 'conn-1',
          deviceId: 'dev-1',
          macAddress: '00:11:22:33:44:55',
          macType: 'fixed',
          ipAddress: '192.168.100.50',
          ssid: 'ReteDemo',
          ipMode: 'dhcp',
          wifiBand: '2.4ghz',
          wifiChannel: '6',
          connectionStatus: '',
          signalStrength: '',
          isActive: true,
          updatedAt: '2026-12-08T09:00:00.000Z',
        },
        history: [],
      },
    ];

    const conflicts = findArchiveConflicts(
      existing,
      '00-11-22-33-44-55',
      '192.168.100.50',
    );
    expect(conflicts).toHaveLength(2);
    expect(conflicts.map((c) => c.type)).toEqual([
      'mac_duplicate',
      'ip_conflict',
    ]);

    expect(
      findArchiveConflicts(
        existing,
        '00:11:22:33:44:55',
        '192.168.100.50',
        'dev-1',
      ),
    ).toHaveLength(0);
  });
});
