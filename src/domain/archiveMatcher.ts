import {
  IP_MODE_LABELS,
  MAC_TYPE_LABELS,
  WIFI_BAND_LABELS,
} from './constants';
import type {
  DeviceFormInput,
  DeviceWithDetails,
  IpMode,
  MacType,
  WifiBand,
} from './types';
import {
  isLikelyRandomMac,
  isReservedOrBroadcastMac,
  isValidIpv4,
  isValidMac,
  normalizeMac,
} from './validators';

export type RuleId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface FieldDiff {
  field:
    | 'ipAddress'
    | 'macAddress'
    | 'macType'
    | 'ssid'
    | 'wifiBand'
    | 'wifiChannel'
    | 'ipMode'
    | 'connectionStatus'
    | 'signalStrength';
  label: string;
  previousValue: string;
  newValue: string;
}

export interface SuggestedMatch {
  item: DeviceWithDetails;
  score: number;
  reasons: string[];
  diffs: FieldDiff[];
}

export type MatchOutcomeKind =
  | 'existing_mac_single'
  | 'existing_mac_multiple'
  | 'random_mac_suggestions'
  | 'random_mac_new'
  | 'ip_conflict_different_mac'
  | 'mac_changed_on_edit'
  | 'missing_mac_provisional'
  | 'new_device';

export interface ArchiveMatchAnalysis {
  kind: MatchOutcomeKind;
  severity: 'info' | 'warn' | 'danger';
  triggeredRules: RuleId[];
  headline: string;
  explanation: string;
  requiresExplicitConfirmation: boolean;
  confirmationLabel: string;
  matchedItem: DeviceWithDetails | null;
  matchedDiffs: FieldDiff[];
  duplicateMacItems: DeviceWithDetails[];
  ipConflictItems: DeviceWithDetails[];
  inactiveIpMatches: DeviceWithDetails[];
  suggestedMatches: SuggestedMatch[];
  isRandomMac: boolean;
  normalizedMac: string;
  cleanIp: string;
}

export interface ArchiveHealthSummary {
  duplicateMacGroups: Array<{ mac: string; items: DeviceWithDetails[] }>;
  ipConflictGroups: Array<{ ip: string; items: DeviceWithDetails[] }>;
  toVerifyItems: DeviceWithDetails[];
  anomalyDeviceIds: Set<string>;
}

function getEffectiveMacType(
  rawMacType: MacType,
  normalizedMac: string,
): MacType {
  if (
    rawMacType === 'unknown' &&
    normalizedMac &&
    isLikelyRandomMac(normalizedMac)
  ) {
    return 'random';
  }
  return rawMacType;
}

function normalizeWords(text: string): string[] {
  return text
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9àèéìòù]+/i)
    .filter((token) => token.length >= 3);
}

function hasTextSimilarity(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (cleanA.length < 3 || cleanB.length < 3) return false;
  if (cleanA.includes(cleanB) || cleanB.includes(cleanA)) return true;

  const wordsA = normalizeWords(cleanA);
  const wordsB = new Set(normalizeWords(cleanB));
  return wordsA.some((word) => wordsB.has(word));
}

/**
 * Calcola le differenze di rete tra una scheda esistente e i dati in arrivo,
 * considerando significativi i campi valorizzati nei nuovi dati.
 */
export function computeMergeDiffs(
  existing: DeviceWithDetails,
  incoming: DeviceFormInput,
): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  const conn = existing.connection;

  const cleanIp = isValidIpv4(incoming.ipAddress)
    ? incoming.ipAddress.trim()
    : '';
  const prevIp = conn?.ipAddress ?? '';
  if (cleanIp && cleanIp !== prevIp) {
    diffs.push({
      field: 'ipAddress',
      label: 'Indirizzo IPv4',
      previousValue: prevIp || '(vuoto)',
      newValue: cleanIp,
    });
  }

  const normMac =
    isValidMac(incoming.macAddress) &&
    !isReservedOrBroadcastMac(incoming.macAddress)
      ? normalizeMac(incoming.macAddress)
      : '';
  const prevMac = conn?.macAddress ?? '';
  if (normMac && normMac !== prevMac) {
    diffs.push({
      field: 'macAddress',
      label: 'Indirizzo MAC',
      previousValue: prevMac || '(vuoto)',
      newValue: normMac,
    });
  }

  const incomingMacType = getEffectiveMacType(incoming.macType, normMac);
  const prevMacType: MacType = conn?.macType ?? 'unknown';
  if (incomingMacType !== 'unknown' && incomingMacType !== prevMacType) {
    diffs.push({
      field: 'macType',
      label: 'Tipo MAC',
      previousValue: MAC_TYPE_LABELS[prevMacType],
      newValue: MAC_TYPE_LABELS[incomingMacType],
    });
  }

  const cleanSsid = incoming.ssid.trim();
  const prevSsid = conn?.ssid ?? '';
  if (cleanSsid && cleanSsid !== prevSsid) {
    diffs.push({
      field: 'ssid',
      label: 'Nome rete (SSID)',
      previousValue: prevSsid || '(vuoto)',
      newValue: cleanSsid,
    });
  }

  const incomingBand: WifiBand = incoming.wifiBand ?? 'unknown';
  const prevBand: WifiBand = conn?.wifiBand ?? 'unknown';
  if (incomingBand !== 'unknown' && incomingBand !== prevBand) {
    diffs.push({
      field: 'wifiBand',
      label: 'Banda di rete',
      previousValue: WIFI_BAND_LABELS[prevBand],
      newValue: WIFI_BAND_LABELS[incomingBand],
    });
  }

  const cleanChannel = incoming.wifiChannel.trim();
  const prevChannel = conn?.wifiChannel ?? '';
  if (cleanChannel && cleanChannel !== prevChannel) {
    diffs.push({
      field: 'wifiChannel',
      label: 'Canale Wi-Fi',
      previousValue: prevChannel || '(vuoto)',
      newValue: cleanChannel,
    });
  }

  const incomingIpMode: IpMode = incoming.ipMode ?? 'unknown';
  const prevIpMode: IpMode = conn?.ipMode ?? 'unknown';
  if (incomingIpMode !== 'unknown' && incomingIpMode !== prevIpMode) {
    diffs.push({
      field: 'ipMode',
      label: 'Modalità IPv4',
      previousValue: IP_MODE_LABELS[prevIpMode],
      newValue: IP_MODE_LABELS[incomingIpMode],
    });
  }

  const cleanConnStatus = incoming.connectionStatus.trim();
  const prevConnStatus = conn?.connectionStatus ?? '';
  if (cleanConnStatus && cleanConnStatus !== prevConnStatus) {
    diffs.push({
      field: 'connectionStatus',
      label: 'Stato connessione',
      previousValue: prevConnStatus || '(vuoto)',
      newValue: cleanConnStatus,
    });
  }

  const cleanSignal = incoming.signalStrength.trim();
  const prevSignal = conn?.signalStrength ?? '';
  if (cleanSignal && cleanSignal !== prevSignal) {
    diffs.push({
      field: 'signalStrength',
      label: 'Intensità segnale',
      previousValue: prevSignal || '(vuoto)',
      newValue: cleanSignal,
    });
  }

  return diffs;
}

/**
 * Unisce in modo non distruttivo i dati rilevati in una scheda esistente:
 * i campi anagrafici o di rete vuoti nei nuovi dati non cancellano quelli già salvati.
 */
export function buildMergedUpdateInput(
  existing: DeviceWithDetails,
  incoming: DeviceFormInput,
  options?: {
    reactivateIfInactive?: boolean;
    changeNote?: string;
  },
): DeviceFormInput {
  const { device, connection } = existing;
  const normMac =
    isValidMac(incoming.macAddress) &&
    !isReservedOrBroadcastMac(incoming.macAddress)
      ? normalizeMac(incoming.macAddress)
      : '';
  const mergedMac = normMac || connection?.macAddress || '';

  const incomingMacType = getEffectiveMacType(incoming.macType, normMac);
  const mergedMacType: MacType =
    incomingMacType !== 'unknown'
      ? incomingMacType
      : (connection?.macType ?? 'unknown');

  const mergedStatus =
    options?.reactivateIfInactive && device.status === 'inactive'
      ? 'active'
      : device.status;

  const autoNote =
    options?.changeNote?.trim() ||
    incoming.changeNote?.trim() ||
    (options?.reactivateIfInactive && device.status === 'inactive'
      ? 'Dispositivo rilevato nuovamente e riattivato'
      : 'Aggiornamento guidato scheda esistente');

  return {
    name: incoming.name.trim() || device.name,
    category: incoming.category !== 'other' ? incoming.category : device.category,
    brand: incoming.brand.trim() || device.brand,
    model: incoming.model.trim() || device.model,
    location: incoming.location.trim() || device.location,
    notes: incoming.notes.trim() || device.notes,
    status: mergedStatus,
    macAddress: mergedMac,
    macType: mergedMacType,
    ipAddress: incoming.ipAddress.trim() || connection?.ipAddress || '',
    ssid: incoming.ssid.trim() || connection?.ssid || '',
    ipMode:
      incoming.ipMode !== 'unknown'
        ? incoming.ipMode
        : (connection?.ipMode ?? 'dhcp'),
    wifiBand:
      incoming.wifiBand !== 'unknown'
        ? incoming.wifiBand
        : (connection?.wifiBand ?? 'unknown'),
    wifiChannel: incoming.wifiChannel.trim() || connection?.wifiChannel || '',
    connectionStatus:
      incoming.connectionStatus.trim() || connection?.connectionStatus || '',
    signalStrength:
      incoming.signalStrength.trim() || connection?.signalStrength || '',
    detectionMethod: incoming.detectionMethod ?? 'manual',
    changeNote: autoNote,
  };
}

function addUniqueRule(rules: RuleId[], rule: RuleId): void {
  if (!rules.includes(rule)) {
    rules.push(rule);
  }
}

/**
 * Confronta i dati del modulo con l'archivio applicando tutte le 10 regole
 * approvate nella Fase 1.2.
 */
export function analyzeArchiveMatch(
  items: DeviceWithDetails[],
  input: DeviceFormInput,
  editingItem: DeviceWithDetails | null,
): ArchiveMatchAnalysis {
  const excludeId = editingItem?.device.id;
  const otherItems = items.filter((item) => item.device.id !== excludeId);

  const normalizedMac =
    isValidMac(input.macAddress) && !isReservedOrBroadcastMac(input.macAddress)
      ? normalizeMac(input.macAddress)
      : '';
  const cleanIp = isValidIpv4(input.ipAddress) ? input.ipAddress.trim() : '';
  const isRandomMac = Boolean(
    normalizedMac &&
      (input.macType === 'random' ||
        (input.macType === 'unknown' && isLikelyRandomMac(normalizedMac))),
  );

  const macMatches = normalizedMac
    ? otherItems.filter((item) => item.connection?.macAddress === normalizedMac)
    : [];

  const allIpMatches = cleanIp
    ? otherItems.filter((item) => item.connection?.ipAddress === cleanIp)
    : [];

  // Regola 9: i dispositivi dismessi non generano falsi conflitti IPv4 con quelli attivi
  const ipConflictItems = allIpMatches.filter(
    (item) =>
      item.device.status !== 'inactive' &&
      (!normalizedMac || item.connection?.macAddress !== normalizedMac),
  );
  const inactiveIpMatches = allIpMatches.filter(
    (item) =>
      item.device.status === 'inactive' &&
      (!normalizedMac || item.connection?.macAddress !== normalizedMac),
  );

  // Caso 1 (Regola 6): MAC già associato a più schede
  if (macMatches.length >= 2) {
    const rules: RuleId[] = [6];
    if (ipConflictItems.length > 0) addUniqueRule(rules, 3);
    return {
      kind: 'existing_mac_multiple',
      severity: 'danger',
      triggeredRules: rules,
      headline: `Conflitto: MAC presente su ${macMatches.length} schede`,
      explanation: `L'indirizzo MAC ${normalizedMac} risulta associato a più schede in archivio. Verifica quale scheda è corretta prima di aggiornare o salvare.`,
      requiresExplicitConfirmation: true,
      confirmationLabel:
        'Confermo di voler salvare comunque nonostante questo MAC risulti su più schede.',
      matchedItem: null,
      matchedDiffs: [],
      duplicateMacItems: macMatches,
      ipConflictItems,
      inactiveIpMatches,
      suggestedMatches: [],
      isRandomMac,
      normalizedMac,
      cleanIp,
    };
  }

  // Caso 2 (Regole 1, 2, 9, 10): MAC già associato a una singola scheda
  if (macMatches.length === 1) {
    const matchedItem = macMatches[0];
    const matchedDiffs = computeMergeDiffs(matchedItem, input);
    const rules: RuleId[] = [1];

    if (matchedDiffs.some((d) => d.field === 'ipAddress')) {
      addUniqueRule(rules, 2);
    }
    if (
      matchedDiffs.some(
        (d) => d.field === 'wifiBand' || d.field === 'wifiChannel',
      )
    ) {
      addUniqueRule(rules, 10);
    }
    if (matchedItem.device.status === 'inactive') {
      addUniqueRule(rules, 9);
    }
    if (ipConflictItems.length > 0) {
      addUniqueRule(rules, 3);
    }

    const isInactive = matchedItem.device.status === 'inactive';
    const headline = isInactive
      ? `Dispositivo dismesso rilevato: ${matchedItem.device.code} (${matchedItem.device.name})`
      : `Dispositivo già censito: ${matchedItem.device.code} (${matchedItem.device.name})`;

    const explanation = isInactive
      ? `Questo MAC appartiene alla scheda ${matchedItem.device.code}, attualmente segnata "Non più utilizzato". Puoi riattivarla e aggiornarla senza creare duplicati.`
      : matchedDiffs.length > 0
        ? `Questo MAC corrisponde già a ${matchedItem.device.code}. Aggiornando la scheda esistente conserverai lo storico delle variazioni senza creare duplicati.`
        : `Questo MAC corrisponde già a ${matchedItem.device.code}. Puoi registrare una verifica periodica sulla scheda esistente invece di duplicarla.`;

    return {
      kind: 'existing_mac_single',
      severity: ipConflictItems.length > 0 || isInactive ? 'warn' : 'warn',
      triggeredRules: rules,
      headline,
      explanation,
      requiresExplicitConfirmation: true,
      confirmationLabel: editingItem
        ? `Confermo di voler mantenere questo MAC anche se è già presente su ${matchedItem.device.code}.`
        : `Confermo di voler creare una nuova scheda separata invece di aggiornare ${matchedItem.device.code}.`,
      matchedItem,
      matchedDiffs,
      duplicateMacItems: macMatches,
      ipConflictItems,
      inactiveIpMatches,
      suggestedMatches: [],
      isRandomMac,
      normalizedMac,
      cleanIp,
    };
  }

  // Caso 3: siamo in modifica di una scheda esistente
  if (editingItem) {
    const prevMac = editingItem.connection?.macAddress ?? '';
    const prevMacWasRandom =
      editingItem.connection?.macType === 'random' ||
      (prevMac ? isLikelyRandomMac(prevMac) : false);

    if (
      prevMac &&
      normalizedMac &&
      prevMac !== normalizedMac &&
      !prevMacWasRandom &&
      !isRandomMac
    ) {
      const rules: RuleId[] = [8];
      if (ipConflictItems.length > 0) addUniqueRule(rules, 3);
      return {
        kind: 'mac_changed_on_edit',
        severity: ipConflictItems.length > 0 ? 'danger' : 'warn',
        triggeredRules: rules,
        headline: 'Indirizzo MAC fisso modificato rispetto alla scheda salvata',
        explanation: `Stai sostituendo il MAC ${prevMac} con ${normalizedMac}. Se hai sostituito fisicamente l'apparato (Regola 8), crea una nuova scheda e segna questa come "Non più utilizzato".`,
        requiresExplicitConfirmation: ipConflictItems.length > 0,
        confirmationLabel:
          'Confermo di voler salvare le modifiche nonostante il conflitto IPv4 rilevato.',
        matchedItem: null,
        matchedDiffs: [],
        duplicateMacItems: [],
        ipConflictItems,
        inactiveIpMatches,
        suggestedMatches: [],
        isRandomMac,
        normalizedMac,
        cleanIp,
      };
    }

    if (ipConflictItems.length > 0) {
      return {
        kind: 'ip_conflict_different_mac',
        severity: 'danger',
        triggeredRules: [3],
        headline: `Conflitto IPv4: ${cleanIp} già assegnato ad un altro dispositivo`,
        explanation:
          "L'indirizzo IPv4 inserito risulta già associato a un altro dispositivo attivo con MAC diverso. Le schede non vengono unite automaticamente.",
        requiresExplicitConfirmation: true,
        confirmationLabel:
          'Confermo di voler salvare questo IPv4 pur essendo già presente su un altro dispositivo attivo.',
        matchedItem: null,
        matchedDiffs: [],
        duplicateMacItems: [],
        ipConflictItems,
        inactiveIpMatches,
        suggestedMatches: [],
        isRandomMac,
        normalizedMac,
        cleanIp,
      };
    }

    return {
      kind: normalizedMac ? 'new_device' : 'missing_mac_provisional',
      severity: 'info',
      triggeredRules: normalizedMac ? [] : [5],
      headline: 'Nessun conflitto rilevato in archivio',
      explanation: 'I dati sono coerenti con le altre schede salvate.',
      requiresExplicitConfirmation: false,
      confirmationLabel: '',
      matchedItem: null,
      matchedDiffs: [],
      duplicateMacItems: [],
      ipConflictItems: [],
      inactiveIpMatches,
      suggestedMatches: [],
      isRandomMac,
      normalizedMac,
      cleanIp,
    };
  }

  // Caso 4 (Regola 5): Nuovo censimento senza MAC
  if (!normalizedMac) {
    const rules: RuleId[] = [5];
    if (ipConflictItems.length > 0) addUniqueRule(rules, 3);
    return {
      kind:
        ipConflictItems.length > 0
          ? 'ip_conflict_different_mac'
          : 'missing_mac_provisional',
      severity: ipConflictItems.length > 0 ? 'danger' : 'info',
      triggeredRules: rules,
      headline:
        ipConflictItems.length > 0
          ? `Conflitto IPv4 senza MAC: ${cleanIp} già presente`
          : 'Censimento provvisorio senza MAC (Regola 5)',
      explanation:
        ipConflictItems.length > 0
          ? `Il MAC non è presente e l'IPv4 ${cleanIp} risulta già assegnato a un altro dispositivo attivo. Controlla prima di salvare.`
          : 'Puoi salvare il dispositivo anche senza indirizzo MAC senza inventare il valore.',
      requiresExplicitConfirmation: ipConflictItems.length > 0,
      confirmationLabel:
        'Confermo di voler salvare comunque nonostante il conflitto IPv4 rilevato.',
      matchedItem: null,
      matchedDiffs: [],
      duplicateMacItems: [],
      ipConflictItems,
      inactiveIpMatches,
      suggestedMatches: [],
      isRandomMac: false,
      normalizedMac: '',
      cleanIp,
    };
  }

  // Caso 5 (Regola 7): MAC privato/casuale non presente esattamente in archivio
  if (isRandomMac) {
    const candidatePool = otherItems.filter(
      (item) =>
        item.device.status !== 'inactive' ||
        (cleanIp && item.connection?.ipAddress === cleanIp),
    );

    const suggestedMatches: SuggestedMatch[] = [];
    for (const candidate of candidatePool) {
      let score = 0;
      const reasons: string[] = [];
      const conn = candidate.connection;

      if (cleanIp && conn?.ipAddress === cleanIp) {
        score += 50;
        reasons.push(`Stesso IPv4 (${cleanIp})`);
      }

      if (hasTextSimilarity(input.name, candidate.device.name)) {
        score += 35;
        reasons.push('Nome compatibile');
      }

      const candidateRandom =
        conn?.macType === 'random' ||
        Boolean(conn?.macAddress && isLikelyRandomMac(conn.macAddress));
      if (candidateRandom) {
        score += 25;
        reasons.push('Usa MAC privato/casuale');
      }

      const incomingBrandModel = `${input.brand} ${input.model}`.trim();
      const candidateBrandModel =
        `${candidate.device.brand} ${candidate.device.model}`.trim();
      if (hasTextSimilarity(incomingBrandModel, candidateBrandModel)) {
        score += 20;
        reasons.push('Marca/modello compatibili');
      }

      if (
        input.category !== 'other' &&
        candidate.device.category === input.category
      ) {
        score += 15;
        reasons.push('Stessa categoria');
      }

      if (
        input.ssid.trim() &&
        conn?.ssid &&
        conn.ssid.trim().toLowerCase() === input.ssid.trim().toLowerCase()
      ) {
        score += 15;
        reasons.push(`Stesso SSID (${conn.ssid})`);
      }

      if (
        input.location.trim() &&
        candidate.device.location &&
        candidate.device.location.trim().toLowerCase() ===
          input.location.trim().toLowerCase()
      ) {
        score += 15;
        reasons.push('Stessa stanza/posizione');
      }

      if (score >= 25) {
        suggestedMatches.push({
          item: candidate,
          score,
          reasons,
          diffs: computeMergeDiffs(candidate, input),
        });
      }
    }

    suggestedMatches.sort((a, b) => b.score - a.score);
    const topSuggestions = suggestedMatches.slice(0, 5);
    const rules: RuleId[] = [7];
    if (ipConflictItems.length > 0) addUniqueRule(rules, 3);

    if (topSuggestions.length > 0) {
      return {
        kind: 'random_mac_suggestions',
        severity: ipConflictItems.length > 0 ? 'danger' : 'warn',
        triggeredRules: rules,
        headline: 'MAC privato/casuale: possibili corrispondenze trovate',
        explanation:
          'Questo indirizzo sembra privato o casuale e potrebbe appartenere a uno dei dispositivi già censiti qui sotto. Nessuna scheda viene collegata automaticamente: scegli se collegarne una o confermare un nuovo dispositivo.',
        requiresExplicitConfirmation: true,
        confirmationLabel:
          'Confermo che si tratta di un nuovo dispositivo e non di una delle schede suggerite.',
        matchedItem: null,
        matchedDiffs: [],
        duplicateMacItems: [],
        ipConflictItems,
        inactiveIpMatches,
        suggestedMatches: topSuggestions,
        isRandomMac: true,
        normalizedMac,
        cleanIp,
      };
    }

    addUniqueRule(rules, 4);
    return {
      kind: 'random_mac_new',
      severity: ipConflictItems.length > 0 ? 'danger' : 'info',
      triggeredRules: rules,
      headline:
        ipConflictItems.length > 0
          ? `MAC privato/casuale con conflitto IPv4 (${cleanIp})`
          : 'MAC privato/casuale: nessuna corrispondenza trovata',
      explanation:
        ipConflictItems.length > 0
          ? 'Il MAC sembra privato/casuale e non corrisponde a schede esistenti, ma l’IPv4 risulta già in uso.'
          : 'Il MAC sembra privato/casuale e non ci sono schede compatibili da collegare. Puoi salvare come nuovo dispositivo.',
      requiresExplicitConfirmation: ipConflictItems.length > 0,
      confirmationLabel:
        'Confermo di voler salvare comunque nonostante il conflitto IPv4 rilevato.',
      matchedItem: null,
      matchedDiffs: [],
      duplicateMacItems: [],
      ipConflictItems,
      inactiveIpMatches,
      suggestedMatches: [],
      isRandomMac: true,
      normalizedMac,
      cleanIp,
    };
  }

  // Caso 6 (Regole 3, 4, 8): MAC fisso non trovato in archivio
  if (ipConflictItems.length > 0) {
    return {
      kind: 'ip_conflict_different_mac',
      severity: 'danger',
      triggeredRules: [3, 4, 8],
      headline: `Conflitto IPv4: ${cleanIp} già assegnato a un MAC diverso`,
      explanation:
        "Il MAC è nuovo, ma l'indirizzo IPv4 è già assegnato a un dispositivo attivo in archivio. Le schede non vengono unite automaticamente: verifica se si tratta di un dispositivo sostituito o di un conflitto.",
      requiresExplicitConfirmation: true,
      confirmationLabel:
        'Confermo di voler creare una nuova scheda mantenendo questo IPv4 in conflitto.',
      matchedItem: null,
      matchedDiffs: [],
      duplicateMacItems: [],
      ipConflictItems,
      inactiveIpMatches,
      suggestedMatches: [],
      isRandomMac: false,
      normalizedMac,
      cleanIp,
    };
  }

  return {
    kind: 'new_device',
    severity: 'info',
    triggeredRules: [4],
    headline: 'Nuovo dispositivo pronto per il salvataggio',
    explanation:
      'Né il MAC né l’IPv4 risultano associati ad altri dispositivi attivi in archivio.',
    requiresExplicitConfirmation: false,
    confirmationLabel: '',
    matchedItem: null,
    matchedDiffs: [],
    duplicateMacItems: [],
    ipConflictItems: [],
    inactiveIpMatches,
    suggestedMatches: [],
    isRandomMac: false,
    normalizedMac,
    cleanIp,
  };
}

/**
 * Analizza l'intero archivio per individuare anomalie globali
 * (MAC duplicati, conflitti IPv4 tra schede attive, schede "Da verificare").
 */
export function computeArchiveHealth(
  items: DeviceWithDetails[],
): ArchiveHealthSummary {
  const byMac = new Map<string, DeviceWithDetails[]>();
  const byActiveIp = new Map<string, DeviceWithDetails[]>();
  const toVerifyItems: DeviceWithDetails[] = [];
  const anomalyDeviceIds = new Set<string>();

  for (const item of items) {
    if (item.device.status === 'to_verify') {
      toVerifyItems.push(item);
      anomalyDeviceIds.add(item.device.id);
    }

    const mac = item.connection?.macAddress.trim() ?? '';
    if (mac) {
      const list = byMac.get(mac) ?? [];
      list.push(item);
      byMac.set(mac, list);
    }

    const ip = item.connection?.ipAddress.trim() ?? '';
    if (ip && item.device.status !== 'inactive') {
      const list = byActiveIp.get(ip) ?? [];
      list.push(item);
      byActiveIp.set(ip, list);
    }
  }

  const duplicateMacGroups: Array<{ mac: string; items: DeviceWithDetails[] }> =
    [];
  for (const [mac, group] of byMac.entries()) {
    if (group.length >= 2) {
      duplicateMacGroups.push({ mac, items: group });
      for (const item of group) {
        anomalyDeviceIds.add(item.device.id);
      }
    }
  }

  const ipConflictGroups: Array<{ ip: string; items: DeviceWithDetails[] }> =
    [];
  for (const [ip, group] of byActiveIp.entries()) {
    if (group.length >= 2) {
      ipConflictGroups.push({ ip, items: group });
      for (const item of group) {
        anomalyDeviceIds.add(item.device.id);
      }
    }
  }

  return {
    duplicateMacGroups,
    ipConflictGroups,
    toVerifyItems,
    anomalyDeviceIds,
  };
}
