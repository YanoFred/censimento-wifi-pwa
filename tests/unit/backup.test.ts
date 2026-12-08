import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildBackupFile,
  buildCsvExport,
  buildImportReportText,
  validateBackupJson,
} from '../../src/domain/backup';
import {
  clearArchive,
  createDeviceManual,
  exportRawArchive,
  importArchiveMerge,
  importArchiveReplace,
  loadArchive,
  resetDatabaseConnection,
  updateDeviceManual,
  updateLocalPinHash,
} from '../../src/domain/storage';
import type { DeviceFormInput } from '../../src/domain/types';

function makeInput(overrides: Partial<DeviceFormInput> = {}): DeviceFormInput {
  return {
    name: 'Stampante Studio Demo',
    category: 'printer',
    brand: 'MarcaDemo',
    model: 'P200',
    location: 'Studio',
    notes: 'Nota di prova',
    status: 'active',
    macAddress: '00:11:22:33:44:55',
    macType: 'fixed',
    ipAddress: '192.168.100.40',
    ssid: 'ReteCasaDemo',
    ipMode: 'dhcp',
    wifiBand: '2.4ghz',
    wifiChannel: '6',
    connectionStatus: 'Connesso',
    signalStrength: '-50 dBm',
    ...overrides,
  };
}

describe('backup — JSON SHA-256, 4 controlli bloccanti, Sostituisci/Unisci e CSV', () => {
  beforeEach(async () => {
    resetDatabaseConnection();
    await clearArchive();
  });

  it('esporta backup JSON completo senza pinHash e supera tutti e 4 i controlli di integrità', async () => {
    await createDeviceManual(makeInput());
    await updateLocalPinHash('v1:saltdemo:hashdemo');

    const raw = await exportRawArchive();
    const backup = await buildBackupFile(raw);

    expect(backup.header.app).toBe('wifi-census-pwa');
    expect(backup.header.schemaVersion).toBe(1);
    expect(backup.header.counts.devices).toBe(1);
    expect(backup.header.checksumSha256).toHaveLength(64);
    expect(backup.payload.impostazioni_archivio.pinHash).toBeNull();

    const validation = await validateBackupJson(JSON.stringify(backup));
    expect(validation.valid).toBe(true);
    expect(validation.checks.every((c) => c.passed)).toBe(true);
  });

  it('blocca importazione su JSON troncato, schema non compatibile, collegamenti orfani o SHA-256 alterato', async () => {
    await createDeviceManual(makeInput());
    const backup = await buildBackupFile(await exportRawArchive());

    const truncated = await validateBackupJson('{"header":');
    expect(truncated.valid).toBe(false);
    expect(truncated.checks[0].passed).toBe(false);

    const wrongSchema = {
      ...backup,
      header: { ...backup.header, schemaVersion: 99 },
    };
    const resSchema = await validateBackupJson(JSON.stringify(wrongSchema));
    expect(resSchema.valid).toBe(false);
    expect(resSchema.checks[1].passed).toBe(false);

    const orphanConn = {
      ...backup,
      payload: {
        ...backup.payload,
        connessioni: [
          { ...backup.payload.connessioni[0], deviceId: 'id-inesistente' },
        ],
      },
    };
    const resOrphan = await validateBackupJson(JSON.stringify(orphanConn));
    expect(resOrphan.valid).toBe(false);
    expect(resOrphan.checks[2].passed).toBe(false);

    const tampered = {
      ...backup,
      payload: {
        ...backup.payload,
        dispositivi: [
          {
            ...backup.payload.dispositivi[0],
            name: 'Nome Alterato Manualmente',
          },
        ],
      },
    };
    const resTampered = await validateBackupJson(JSON.stringify(tampered));
    expect(resTampered.valid).toBe(false);
    expect(resTampered.checks[3].passed).toBe(false);
  });

  it('ripristina integralmente (Sostituisci tutto) e unisce senza duplicati (Unisci) preservando il PIN locale', async () => {
    const dev1 = await createDeviceManual(makeInput());
    const dev2 = await createDeviceManual(
      makeInput({
        name: 'Smart TV Soggiorno Demo',
        category: 'tv',
        macAddress: '00:11:22:33:44:66',
        ipAddress: '192.168.100.60',
      }),
    );

    const backupA = await buildBackupFile(await exportRawArchive());

    // Simula un altro dispositivo con un PIN locale proprio e una versione modificata più recente di dev1
    await clearArchive();
    await updateLocalPinHash('v1:localsalt:localdigest');

    const replaceSummary = await importArchiveReplace(backupA);
    expect(replaceSummary.mode).toBe('replace');
    expect(replaceSummary.devicesAdded).toBe(2);

    // Verifica che il PIN locale sul dispositivo destinatario sia stato preservato
    const afterReplace = await loadArchive();
    expect(afterReplace.settings.pinHash).toBe('v1:localsalt:localdigest');
    expect(afterReplace.counts.devices).toBe(2);

    // Modifica dev1 e crea dev3 su questo archivio per poi esportare backupB
    await new Promise((r) => setTimeout(r, 15));
    await updateDeviceManual(
      dev1.device.id,
      makeInput({ ipAddress: '192.168.100.99' }),
    );
    await createDeviceManual(
      makeInput({
        name: 'Termostato Ingresso Demo',
        category: 'thermostat',
        macAddress: '00:11:22:33:44:77',
        ipAddress: '192.168.100.70',
      }),
    );
    const backupB = await buildBackupFile(await exportRawArchive());

    // Ripristina backupA (stato iniziale con 2 schede) e poi applica UNISCI con backupB
    await importArchiveReplace(backupA);
    const mergeSummary = await importArchiveMerge(backupB);

    expect(mergeSummary.mode).toBe('merge');
    expect(mergeSummary.devicesAdded).toBe(1);
    expect(mergeSummary.devicesUpdated).toBe(1);
    expect(mergeSummary.nextDeviceNumber).toBe(3);
    expect(mergeSummary.totalDevicesAfter).toBe(3);

    const mergedArchive = await loadArchive();
    const mergedDev1 = mergedArchive.items.find(
      (item) => item.device.id === dev1.device.id,
    );
    const mergedDev2 = mergedArchive.items.find(
      (item) => item.device.id === dev2.device.id,
    );
    expect(mergedDev1?.connection?.ipAddress).toBe('192.168.100.99');
    expect(mergedDev2?.device.code).toBe('DEV-000002');
    expect(mergedArchive.settings.lastDeviceNumber).toBe(3);

    const reportText = buildImportReportText(mergeSummary);
    expect(reportText).toContain('Unisci e aggiorna senza duplicati');
    expect(reportText).toContain('SUPERATI');
  });

  it('esporta CSV per Excel italiano (UTF-8 BOM, separatore ;) senza alcuna colonna password', async () => {
    await createDeviceManual(makeInput());
    const loaded = await loadArchive();
    const csv = buildCsvExport(loaded.items);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Codice scheda;Nome dispositivo;Categoria');
    expect(csv).toContain('DEV-000001;Stampante Studio Demo');
    expect(csv.toLowerCase()).not.toContain('password');
  });
});
