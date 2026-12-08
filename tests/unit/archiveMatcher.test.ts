import { describe, expect, it } from 'vitest';
import {
  analyzeArchiveMatch,
  buildMergedUpdateInput,
  computeArchiveHealth,
} from '../../src/domain/archiveMatcher';
import type { DeviceFormInput, DeviceWithDetails } from '../../src/domain/types';

function makeDeviceItem(
  overrides: {
    id?: string;
    code?: string;
    name?: string;
    category?: DeviceWithDetails['device']['category'];
    brand?: string;
    model?: string;
    location?: string;
    status?: DeviceWithDetails['device']['status'];
    macAddress?: string;
    macType?: NonNullable<DeviceWithDetails['connection']>['macType'];
    ipAddress?: string;
    ssid?: string;
    wifiBand?: NonNullable<DeviceWithDetails['connection']>['wifiBand'];
    wifiChannel?: string;
  } = {},
): DeviceWithDetails {
  const id = overrides.id ?? 'dev-1';
  const now = '2026-12-08T10:00:00.000Z';
  return {
    device: {
      id,
      code: overrides.code ?? 'DEV-000001',
      name: overrides.name ?? 'Stampante Studio Demo',
      category: overrides.category ?? 'printer',
      brand: overrides.brand ?? 'MarcaDemo',
      model: overrides.model ?? 'ModelloX',
      location: overrides.location ?? 'Studio',
      notes: 'Nota esistente',
      status: overrides.status ?? 'active',
      firstCensusAt: now,
      lastCensusAt: now,
      lastDetectionMethod: 'manual',
      verificationOutcome: 'Verificato manualmente',
      updatedAt: now,
    },
    connection: {
      id: `conn-${id}`,
      deviceId: id,
      macAddress: overrides.macAddress ?? '00:11:22:33:44:55',
      macType: overrides.macType ?? 'fixed',
      ipAddress: overrides.ipAddress ?? '192.168.100.20',
      ssid: overrides.ssid ?? 'ReteDemo',
      ipMode: 'dhcp',
      wifiBand: overrides.wifiBand ?? '2.4ghz',
      wifiChannel: overrides.wifiChannel ?? '6',
      connectionStatus: 'Connesso',
      signalStrength: '-52 dBm',
      isActive: true,
      updatedAt: now,
    },
    history: [],
  };
}

function makeInput(overrides: Partial<DeviceFormInput> = {}): DeviceFormInput {
  return {
    name: '',
    category: 'other',
    brand: '',
    model: '',
    location: '',
    notes: '',
    status: 'active',
    macAddress: '',
    macType: 'unknown',
    ipAddress: '',
    ssid: '',
    ipMode: 'dhcp',
    wifiBand: 'unknown',
    wifiChannel: '',
    connectionStatus: '',
    signalStrength: '',
    ...overrides,
  };
}

describe('archiveMatcher — 10 regole di identificazione univoca', () => {
  it('Regole 1, 2 e 10: riconosce MAC esistente e calcola diff IPv4, banda e canale', () => {
    const existing = [makeDeviceItem()];
    const analysis = analyzeArchiveMatch(
      existing,
      makeInput({
        macAddress: '00-11-22-33-44-55',
        ipAddress: '192.168.100.45',
        wifiBand: '5ghz',
        wifiChannel: '36',
      }),
      null,
    );

    expect(analysis.kind).toBe('existing_mac_single');
    expect(analysis.triggeredRules).toEqual(expect.arrayContaining([1, 2, 10]));
    expect(analysis.matchedItem?.device.code).toBe('DEV-000001');
    expect(analysis.matchedDiffs.map((d) => d.field)).toEqual(
      expect.arrayContaining(['ipAddress', 'wifiBand', 'wifiChannel']),
    );
    expect(analysis.requiresExplicitConfirmation).toBe(true);
  });

  it('Regola 3: segnala conflitto IPv4 con MAC diverso senza unire automaticamente', () => {
    const existing = [makeDeviceItem()];
    const analysis = analyzeArchiveMatch(
      existing,
      makeInput({
        name: 'Decoder Nuovo Demo',
        macAddress: '00:BB:CC:DD:EE:02',
        macType: 'fixed',
        ipAddress: '192.168.100.20',
      }),
      null,
    );

    expect(analysis.kind).toBe('ip_conflict_different_mac');
    expect(analysis.severity).toBe('danger');
    expect(analysis.triggeredRules).toEqual(expect.arrayContaining([3, 4, 8]));
    expect(analysis.ipConflictItems).toHaveLength(1);
    expect(analysis.requiresExplicitConfirmation).toBe(true);
  });

  it('Regola 4: propone nuova scheda quando MAC e IPv4 sono nuovi', () => {
    const existing = [makeDeviceItem()];
    const analysis = analyzeArchiveMatch(
      existing,
      makeInput({
        name: 'Termostato Ingresso Demo',
        macAddress: '00:11:22:33:44:99',
        macType: 'fixed',
        ipAddress: '192.168.100.99',
      }),
      null,
    );

    expect(analysis.kind).toBe('new_device');
    expect(analysis.triggeredRules).toEqual([4]);
    expect(analysis.requiresExplicitConfirmation).toBe(false);
  });

  it('Regola 5: consente censimento provvisorio senza MAC senza bloccare', () => {
    const existing = [makeDeviceItem()];
    const analysis = analyzeArchiveMatch(
      existing,
      makeInput({
        name: 'Sensore Corridoio Demo',
        macAddress: '',
        ipAddress: '192.168.100.77',
      }),
      null,
    );

    expect(analysis.kind).toBe('missing_mac_provisional');
    expect(analysis.triggeredRules).toEqual([5]);
    expect(analysis.requiresExplicitConfirmation).toBe(false);
  });

  it('Regola 6: rileva conflitto quando lo stesso MAC è già associato a più schede', () => {
    const existing = [
      makeDeviceItem({ id: 'dev-1', code: 'DEV-000001' }),
      makeDeviceItem({ id: 'dev-2', code: 'DEV-000002', name: 'Copia Demo' }),
    ];
    const analysis = analyzeArchiveMatch(
      existing,
      makeInput({ macAddress: '00:11:22:33:44:55' }),
      null,
    );

    expect(analysis.kind).toBe('existing_mac_multiple');
    expect(analysis.severity).toBe('danger');
    expect(analysis.triggeredRules).toContain(6);
    expect(analysis.duplicateMacItems).toHaveLength(2);
    expect(analysis.requiresExplicitConfirmation).toBe(true);
  });

  it('Regola 7: per MAC privato/casuale cambiato propone corrispondenze suggerite senza collegare in automatico', () => {
    const existing = [
      makeDeviceItem({
        id: 'dev-phone',
        code: 'DEV-000003',
        name: 'Smartphone Demo',
        category: 'smartphone',
        macAddress: '02:AA:BB:CC:DD:01',
        macType: 'random',
        ipAddress: '192.168.100.60',
      }),
    ];

    const withSuggestion = analyzeArchiveMatch(
      existing,
      makeInput({
        macAddress: '06:AA:BB:CC:DD:02',
        ipAddress: '192.168.100.60',
        ssid: 'ReteDemo',
      }),
      null,
    );

    expect(withSuggestion.kind).toBe('random_mac_suggestions');
    expect(withSuggestion.triggeredRules).toContain(7);
    expect(withSuggestion.suggestedMatches).toHaveLength(1);
    expect(withSuggestion.suggestedMatches[0].item.device.code).toBe(
      'DEV-000003',
    );
    expect(withSuggestion.requiresExplicitConfirmation).toBe(true);

    const withoutSuggestion = analyzeArchiveMatch(
      [makeDeviceItem()],
      makeInput({
        name: 'Tablet Ospite',
        macAddress: '06:99:88:77:66:55',
        ipAddress: '192.168.100.150',
      }),
      null,
    );

    expect(withoutSuggestion.kind).toBe('random_mac_new');
    expect(withoutSuggestion.triggeredRules).toEqual([7, 4]);
    expect(withoutSuggestion.requiresExplicitConfirmation).toBe(false);
  });

  it('Regola 8: in modifica di un MAC fisso propone flusso dispositivo sostituito', () => {
    const existingItem = makeDeviceItem();
    const analysis = analyzeArchiveMatch(
      [existingItem],
      makeInput({
        name: 'Stampante Studio Demo',
        macAddress: '00:11:22:33:44:AA',
        macType: 'fixed',
        ipAddress: '192.168.100.20',
      }),
      existingItem,
    );

    expect(analysis.kind).toBe('mac_changed_on_edit');
    expect(analysis.triggeredRules).toContain(8);
  });

  it('Regola 9: segnala riattivazione se torna un MAC dismesso ed evita falsi conflitti IPv4 dai dismessi', () => {
    const inactiveItem = makeDeviceItem({
      status: 'inactive',
      macAddress: '00:11:22:33:44:55',
      ipAddress: '192.168.100.33',
    });

    const returningMac = analyzeArchiveMatch(
      [inactiveItem],
      makeInput({
        macAddress: '00:11:22:33:44:55',
        ipAddress: '192.168.100.44',
      }),
      null,
    );
    expect(returningMac.kind).toBe('existing_mac_single');
    expect(returningMac.triggeredRules).toEqual(
      expect.arrayContaining([1, 2, 9]),
    );

    const reusedIp = analyzeArchiveMatch(
      [inactiveItem],
      makeInput({
        name: 'TV Nuova Demo',
        macAddress: '00:AA:BB:CC:DD:99',
        macType: 'fixed',
        ipAddress: '192.168.100.33',
      }),
      null,
    );
    expect(reusedIp.kind).toBe('new_device');
    expect(reusedIp.ipConflictItems).toHaveLength(0);
    expect(reusedIp.inactiveIpMatches).toHaveLength(1);
  });

  it('buildMergedUpdateInput non sovrascrive nome, marca, stanza e note esistenti con campi vuoti OCR', () => {
    const existing = makeDeviceItem({
      status: 'inactive',
      brand: 'MarcaOriginale',
      location: 'Salotto',
    });

    const merged = buildMergedUpdateInput(
      existing,
      makeInput({
        ipAddress: '192.168.100.88',
        wifiBand: '5ghz',
        wifiChannel: '44',
        detectionMethod: 'photo',
      }),
      { reactivateIfInactive: true },
    );

    expect(merged.name).toBe('Stampante Studio Demo');
    expect(merged.brand).toBe('MarcaOriginale');
    expect(merged.location).toBe('Salotto');
    expect(merged.notes).toBe('Nota esistente');
    expect(merged.category).toBe('printer');
    expect(merged.status).toBe('active');
    expect(merged.ipAddress).toBe('192.168.100.88');
    expect(merged.wifiBand).toBe('5ghz');
    expect(merged.wifiChannel).toBe('44');
    expect(merged.detectionMethod).toBe('photo');
  });

  it('computeArchiveHealth rileva MAC duplicati, conflitti IPv4 attivi e schede Da verificare', () => {
    const items = [
      makeDeviceItem({
        id: 'd1',
        code: 'DEV-000001',
        macAddress: '00:11:22:33:44:55',
        ipAddress: '192.168.100.10',
        status: 'active',
      }),
      makeDeviceItem({
        id: 'd2',
        code: 'DEV-000002',
        macAddress: '00:11:22:33:44:55',
        ipAddress: '192.168.100.20',
        status: 'active',
      }),
      makeDeviceItem({
        id: 'd3',
        code: 'DEV-000003',
        macAddress: '00:11:22:33:44:66',
        ipAddress: '192.168.100.20',
        status: 'to_verify',
      }),
      makeDeviceItem({
        id: 'd4',
        code: 'DEV-000004',
        macAddress: '00:11:22:33:44:77',
        ipAddress: '192.168.100.20',
        status: 'inactive',
      }),
    ];

    const health = computeArchiveHealth(items);
    expect(health.duplicateMacGroups).toHaveLength(1);
    expect(health.ipConflictGroups).toHaveLength(1);
    expect(health.ipConflictGroups[0].items.map((i) => i.device.id)).toEqual([
      'd2',
      'd3',
    ]);
    expect(health.toVerifyItems.map((i) => i.device.id)).toEqual(['d3']);
    expect(health.anomalyDeviceIds.has('d4')).toBe(false);
  });
});
