import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearArchive,
  createDeviceManual,
  deleteDevice,
  loadArchive,
  markDeviceInactive,
  reactivateDevice,
  replaceDevice,
  resetDatabaseConnection,
  updateDeviceManual,
} from '../../src/domain/storage';
import type { DeviceFormInput } from '../../src/domain/types';

function makeSampleInput(overrides: Partial<DeviceFormInput> = {}): DeviceFormInput {
  return {
    name: 'PC Studio Demo',
    category: 'pc',
    brand: 'MarcaDemo',
    model: 'ModelX',
    location: 'Studio',
    notes: 'Scheda di prova',
    status: 'active',
    macAddress: '00-11-22-33-44-55',
    macType: 'fixed',
    ipAddress: '192.168.100.20',
    ssid: 'ReteDomesticaDemo',
    ipMode: 'dhcp',
    wifiBand: '2.4ghz',
    wifiChannel: '6',
    connectionStatus: 'Connesso',
    signalStrength: 'Ottimo',
    ...overrides,
  };
}

describe('storage IndexedDB a 4 cassetti', () => {
  beforeEach(async () => {
    resetDatabaseConnection();
    await clearArchive();
  });

  it('crea dispositivo, normalizza MAC, salva primo storico e persiste su reload', async () => {
    const created = await createDeviceManual(makeSampleInput());
    expect(created.device.code).toBe('DEV-000001');
    expect(created.connection?.macAddress).toBe('00:11:22:33:44:55');
    expect(created.history).toHaveLength(1);
    expect(created.history[0].eventType).toBe('first_census');

    resetDatabaseConnection();
    const loaded = await loadArchive();
    expect(loaded.counts.devices).toBe(1);
    expect(loaded.counts.connections).toBe(1);
    expect(loaded.counts.history).toBe(1);
    expect(loaded.settings.lastDeviceNumber).toBe(1);
    expect(loaded.items[0].device.code).toBe('DEV-000001');
  });

  it('registra variazioni IP e stato nello storico senza perdere le voci precedenti', async () => {
    const created = await createDeviceManual(makeSampleInput());

    const updated = await updateDeviceManual(
      created.device.id,
      makeSampleInput({
        ipAddress: '192.168.100.99',
        changeNote: 'Assegnazione aggiornata',
      }),
    );

    expect(updated.connection?.ipAddress).toBe('192.168.100.99');
    expect(updated.history.length).toBeGreaterThanOrEqual(2);
    const ipEvent = updated.history.find((h) => h.eventType === 'ip_change');
    expect(ipEvent).toBeDefined();
    expect(ipEvent?.previousValue).toBe('192.168.100.20');
    expect(ipEvent?.newValue).toBe('192.168.100.99');

    const inactive = await markDeviceInactive(created.device.id);
    expect(inactive.device.status).toBe('inactive');
    expect(
      inactive.history.some(
        (h) => h.eventType === 'status_change' && h.newValue === 'inactive',
      ),
    ).toBe(true);
  });

  it('aggiorna banda e canale sullo stesso dispositivo senza creare duplicati', async () => {
    const created = await createDeviceManual(makeSampleInput());

    const updated = await updateDeviceManual(
      created.device.id,
      makeSampleInput({
        wifiBand: '5ghz',
        wifiChannel: '36',
      }),
    );

    expect(updated.device.id).toBe(created.device.id);
    expect(updated.device.code).toBe('DEV-000001');
    expect(updated.connection?.wifiBand).toBe('5ghz');
    expect(updated.connection?.wifiChannel).toBe('36');
    expect(updated.history.some((h) => h.eventType === 'band_change')).toBe(true);
    expect(updated.history.some((h) => h.eventType === 'channel_change')).toBe(
      true,
    );

    const loaded = await loadArchive();
    expect(loaded.counts.devices).toBe(1);
    expect(loaded.counts.connections).toBe(1);
  });

  it('registra il metodo fotografia senza salvare alcun dato binario della foto in IndexedDB', async () => {
    const created = await createDeviceManual(
      makeSampleInput({
        detectionMethod: 'photo',
      }),
    );

    expect(created.device.lastDetectionMethod).toBe('photo');
    expect(created.device.verificationOutcome).toBe('Verificato da fotografia');
    expect(created.history[0].detectionMethod).toBe('photo');

    const serialized = JSON.stringify(created);
    expect(serialized).not.toContain('blob:');
    expect(serialized).not.toContain('data:image');
  });

  it('consente inserimento senza MAC e non riutilizza mai il codice DEV dopo eliminazione', async () => {
    const first = await createDeviceManual(
      makeSampleInput({
        name: 'Sensore Luce',
        category: 'iot',
        macAddress: '',
        ipAddress: '192.168.100.77',
      }),
    );
    expect(first.device.code).toBe('DEV-000001');
    expect(first.connection?.macAddress).toBe('');

    await deleteDevice(first.device.id);

    const second = await createDeviceManual(
      makeSampleInput({
        name: 'Smart TV Soggiorno',
        category: 'tv',
        macAddress: 'AA:BB:CC:DD:EE:01',
        ipAddress: '192.168.100.88',
      }),
    );
    expect(second.device.code).toBe('DEV-000002');

    const loaded = await loadArchive();
    expect(loaded.counts.devices).toBe(1);
    expect(loaded.settings.lastDeviceNumber).toBe(2);
  });

  it('traccia verifica periodica, cambi tipo MAC/modalità IP, riattivazione e sostituzione (Regole 8 e 9)', async () => {
    const first = await createDeviceManual(makeSampleInput());

    // Conferma senza variazioni -> evento periodic_check
    const checked = await updateDeviceManual(
      first.device.id,
      makeSampleInput({ detectionMethod: 'photo' }),
    );
    expect(checked.history.some((h) => h.eventType === 'periodic_check')).toBe(
      true,
    );

    // Cambio tipo MAC e modalità IPv4
    const updatedModes = await updateDeviceManual(
      first.device.id,
      makeSampleInput({
        macType: 'random',
        ipMode: 'manual',
      }),
    );
    expect(
      updatedModes.history.some((h) => h.eventType === 'mac_type_change'),
    ).toBe(true);
    expect(
      updatedModes.history.some((h) => h.eventType === 'ip_mode_change'),
    ).toBe(true);

    // Dismissione e riattivazione
    const inactive = await markDeviceInactive(
      first.device.id,
      'Scollegato per test',
    );
    expect(inactive.device.status).toBe('inactive');

    const reactivated = await reactivateDevice(first.device.id);
    expect(reactivated.device.status).toBe('active');

    // Sostituzione (Regola 8): crea DEV-000002 e dismette DEV-000001
    const replaced = await replaceDevice(
      first.device.id,
      makeSampleInput({
        name: 'PC Studio Nuovo Demo',
        macAddress: '00:11:22:33:44:AA',
        ipAddress: '192.168.100.20',
      }),
      { markOldInactive: true },
    );

    expect(replaced.created.device.code).toBe('DEV-000002');
    expect(replaced.previous.device.status).toBe('inactive');
    expect(replaced.created.history[0].note).toContain('DEV-000001');
  });
});
