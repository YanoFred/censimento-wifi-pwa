import type { IpMode, MacType, WifiBand } from './types';
import {
  isLikelyRandomMac,
  isValidIpv4,
  isValidMac,
  isValidWifiChannel,
  normalizeMac,
} from './validators';

export type OcrFieldStatus = 'high' | 'doubtful' | 'missing';

export interface OcrFieldCandidate<T> {
  value: T;
  status: OcrFieldStatus;
  reason?: string;
}

export interface OcrExtractionResult {
  macAddress: OcrFieldCandidate<string>;
  macType: OcrFieldCandidate<MacType>;
  ipAddress: OcrFieldCandidate<string>;
  ssid: OcrFieldCandidate<string>;
  wifiBand: OcrFieldCandidate<WifiBand>;
  wifiChannel: OcrFieldCandidate<string>;
  ipMode: OcrFieldCandidate<IpMode>;
  signalStrength: OcrFieldCandidate<string>;
  connectionStatus: OcrFieldCandidate<string>;
  warnings: string[];
  extraMacs: string[];
  confidence: number;
  rawText: string;
}

const SENSITIVE_LINE_REGEX =
  /\b(password|passphrase|chiave|psk|wpa2?|wep|pin\s*wps)\b/i;

const HEX_AMBIGUOUS_MAP: Record<string, string> = {
  O: '0',
  Q: '0',
  I: '1',
  L: '1',
  S: '5',
  G: '6',
  Z: '2',
};

const DIGIT_AMBIGUOUS_MAP: Record<string, string> = {
  O: '0',
  Q: '0',
  I: '1',
  L: '1',
  S: '5',
  B: '8',
  Z: '2',
};

function sanitizeHexToken(token: string): { hex: string; repaired: boolean } {
  let repaired = false;
  let hex = '';
  for (const ch of token.toUpperCase()) {
    if (/^[0-9A-F]$/.test(ch)) {
      hex += ch;
    } else if (HEX_AMBIGUOUS_MAP[ch]) {
      hex += HEX_AMBIGUOUS_MAP[ch];
      repaired = true;
    } else {
      return { hex: '', repaired: false };
    }
  }
  return { hex, repaired };
}

function sanitizeDigitToken(token: string): { digits: string; repaired: boolean } {
  let repaired = false;
  let digits = '';
  for (const ch of token.toUpperCase()) {
    if (/^\d$/.test(ch)) {
      digits += ch;
    } else if (DIGIT_AMBIGUOUS_MAP[ch]) {
      digits += DIGIT_AMBIGUOUS_MAP[ch];
      repaired = true;
    } else {
      return { digits: '', repaired: false };
    }
  }
  return { digits, repaired };
}

interface MacMatch {
  mac: string;
  doubtful: boolean;
  missingSeparator: boolean;
  isBssid: boolean;
  lineIndex: number;
  contextText: string;
}

function extractMacCandidates(lines: string[]): MacMatch[] {
  const results: MacMatch[] = [];
  const seen = new Set<string>();

  const strictColonOrDash = /\b([0-9A-Fa-f]{2}(?:[:-][0-9A-Fa-f]{2}){5})\b/g;
  const tolerantSixGroups =
    /\b([0-9A-Za-z]{2}(?:[:\-.;,][0-9A-Za-z]{2}){5})\b/g;
  const ciscoDotRegex = /\b([0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4})\b/g;
  const collapsedSepRegex =
    /\b([0-9A-Za-z]{2,6}(?:[:\-.;,][0-9A-Za-z]{2,6}){2,4})\b/g;

  lines.forEach((line, lineIndex) => {
    const prevLine = lineIndex > 0 ? lines[lineIndex - 1] : '';
    const nextLine = lineIndex + 1 < lines.length ? lines[lineIndex + 1] : '';
    const lineHasLabel = /\b(mac|bssid|fisico|physical|casuale|random\w*)\b/i.test(
      line,
    );
    const contextText = lineHasLabel
      ? `${line} ${nextLine}`.trim()
      : `${prevLine} ${line} ${nextLine}`.trim();
    const isBssid = /\bbssid\b/i.test(contextText);

    for (const m of line.matchAll(strictColonOrDash)) {
      const mac = normalizeMac(m[1]);
      if (isValidMac(mac) && !seen.has(`${mac}-${lineIndex}`)) {
        seen.add(`${mac}-${lineIndex}`);
        results.push({
          mac,
          doubtful: false,
          missingSeparator: false,
          isBssid,
          lineIndex,
          contextText,
        });
      }
    }

    for (const m of line.matchAll(ciscoDotRegex)) {
      const mac = normalizeMac(m[1]);
      if (isValidMac(mac) && !seen.has(`${mac}-${lineIndex}`)) {
        seen.add(`${mac}-${lineIndex}`);
        results.push({
          mac,
          doubtful: false,
          missingSeparator: false,
          isBssid,
          lineIndex,
          contextText,
        });
      }
    }

    for (const m of line.matchAll(tolerantSixGroups)) {
      const raw = m[1];
      const hasOddSep = /[.;,]/.test(raw);
      const parts = raw.split(/[:\-.;,]/);
      if (parts.length !== 6) continue;

      let repairedAny = hasOddSep;
      const cleanParts: string[] = [];
      let valid = true;

      for (const part of parts) {
        const res = sanitizeHexToken(part);
        if (!res.hex || res.hex.length !== 2) {
          valid = false;
          break;
        }
        if (res.repaired) repairedAny = true;
        cleanParts.push(res.hex);
      }

      if (!valid) continue;
      const mac = cleanParts.join(':');
      if (
        repairedAny &&
        isValidMac(mac) &&
        !results.some((r) => r.mac === mac && r.lineIndex === lineIndex)
      ) {
        results.push({
          mac,
          doubtful: true,
          missingSeparator: false,
          isBssid,
          lineIndex,
          contextText,
        });
      }
    }

    // Gestisce il caso in cui l'OCR salta un separatore ":" (es. 1a:2b3c:4d:5e:6f)
    for (const m of line.matchAll(collapsedSepRegex)) {
      if (isValidIpv4(m[1]) || !/[:\-;,]/.test(m[1])) continue;
      const compactRaw = m[1].replace(/[:\-.;,]/g, '');
      if (compactRaw.length !== 12) continue;

      const res = sanitizeHexToken(compactRaw);
      if (res.hex.length !== 12) continue;
      const mac = normalizeMac(res.hex);
      if (
        isValidMac(mac) &&
        !results.some((r) => r.mac === mac && r.lineIndex === lineIndex)
      ) {
        results.push({
          mac,
          doubtful: true,
          missingSeparator: true,
          isBssid,
          lineIndex,
          contextText,
        });
      }
    }
  });

  return results;
}

interface IpCandidate {
  ip: string;
  score: number;
  doubtful: boolean;
}

const EXCLUDED_PUBLIC_DNS = new Set(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1']);

const IP_CONTEXT_LABEL_REGEX =
  /\b(ipv4|indirizzo\s*ip|ip\s*address|ip\s+locale|mask|maschera|subnet|gateway|router|dns|broadcast|server\s*dhcp)\b/i;

function extractBestIp(lines: string[]): IpCandidate | null {
  const candidates: IpCandidate[] = [];
  const ipTokenRegex =
    /([0-9A-Za-z]{1,3}(?:\s?[.,]\s?[0-9A-Za-z]{1,3}){3})/g;

  lines.forEach((line, lineIndex) => {
    const prevLine = lineIndex > 0 ? lines[lineIndex - 1] : '';
    const lineHasLabel =
      IP_CONTEXT_LABEL_REGEX.test(line) || /^\s*ip\s*[:-]/i.test(line);
    const contextLine = lineHasLabel ? line : `${prevLine} ${line}`.trim();

    const isExcludedLine =
      /\b(mask|maschera|subnet|gateway|router|dns|broadcast|server\s*dhcp)\b/i.test(
        contextLine,
      );
    const isPreferredLine =
      /\b(ipv4|indirizzo\s*ip|ip\s*address|ip\s+locale)\b/i.test(
        contextLine,
      ) || /^\s*ip\s*[:-]/i.test(contextLine);

    for (const match of line.matchAll(ipTokenRegex)) {
      const raw = match[1];
      const hasCommaOrSpace = raw.includes(',') || /\s/.test(raw);
      const rawParts = raw.split(/\s?[.,]\s?/);
      if (rawParts.length !== 4) continue;

      let repaired = hasCommaOrSpace;
      const cleanParts: string[] = [];
      let ok = true;

      for (const part of rawParts) {
        const res = sanitizeDigitToken(part);
        if (!res.digits) {
          ok = false;
          break;
        }
        if (res.repaired) repaired = true;
        cleanParts.push(res.digits);
      }

      if (!ok) continue;
      const ip = cleanParts.join('.');
      if (!isValidIpv4(ip)) continue;
      if (
        ip.startsWith('255.') ||
        ip === '0.0.0.0' ||
        ip === '127.0.0.1' ||
        EXCLUDED_PUBLIC_DNS.has(ip)
      ) {
        continue;
      }

      if (isExcludedLine) {
        continue;
      }

      let score = 10;
      if (isPreferredLine) score += 30;
      if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) score += 15;
      if (repaired) score -= 5;

      candidates.push({ ip, score, doubtful: repaired });
    }
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

const GENERIC_NON_SSID =
  /^(connesso|connected|disconnesso|disconnected|attivo|active|sconosciuto|unknown|n\/d|nessuno|none|dhcp|statico|manuale|2[.,]4\s*ghz|5\s*ghz)$/i;

const GENERIC_HEADER_TITLES =
  /^(dettagli\s+rete|impostazioni(?:\s+di\s+rete|\s+wi-?fi)?|propriet[àa]\s+wi-?fi|connessione\s+internet|connessione\s+wi-?fi|rete\s+wi-?fi|wi-?fi|stato\s+rete|network\s+details|wi-?fi\s+settings)$/i;

const KNOWN_LABEL_START =
  /^(mac|bssid|ip|ipv4|indirizzo|gateway|mask|maschera|dns|velocit|frequenza|banda|canale|channel|sicurezza|security|stato|status|segnale|signal|connessione)/i;

function extractSsid(lines: string[]): OcrFieldCandidate<string> {
  const labelRegex =
    /^(?:SSID|Nome\s+(?:della\s+)?rete(?:\s+Wi-?Fi)?|Rete\s+Wi-?Fi|Network\s+name|Connesso\s+a|Connected\s+to)\s*[:-]?\s*(.*)$/i;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || SENSITIVE_LINE_REGEX.test(line)) continue;

    const match = line.match(labelRegex);
    if (!match) continue;

    let value = match[1].trim().replace(/^["'«»]|["'«»]$/g, '').trim();
    let doubtful = false;

    if (!value && i + 1 < lines.length) {
      const nextLine = lines[i + 1].trim();
      if (
        nextLine &&
        !SENSITIVE_LINE_REGEX.test(nextLine) &&
        !KNOWN_LABEL_START.test(nextLine)
      ) {
        value = nextLine.replace(/^["'«»]|["'«»]$/g, '').trim();
        doubtful = true;
      }
    }

    if (value && !GENERIC_NON_SSID.test(value)) {
      return {
        value,
        status: doubtful ? 'doubtful' : 'high',
        reason: doubtful
          ? 'SSID letto dalla riga successiva all’etichetta: verifica che sia esatto.'
          : undefined,
      };
    }
  }

  // Fallback: intestazione in cima alla schermata (es. TV/decoder/smartphone che mostrano il nome rete come titolo)
  const anchorIndex = lines.findIndex((l) =>
    /\b(connessione\s+internet|connesso|connessa|connected|stato|indirizzo\s*ip|indirizzo\s*mac)\b/i.test(
      l,
    ),
  );
  const searchLimit =
    anchorIndex > 0 ? Math.min(anchorIndex, 6) : Math.min(lines.length, 4);

  for (let i = 0; i < searchLimit; i += 1) {
    const candidate = lines[i]
      .trim()
      .replace(/^[|•·\-_"'«»\s]+|[|•·\-_"'«»\s]+$/g, '')
      .replace(/^(?:[a-zA-Z]\s+)(?=[A-Za-z0-9]{3,})/, '')
      .trim();
    const wordCount = candidate.split(/\s+/).length;
    if (
      candidate.length >= 3 &&
      candidate.length <= 36 &&
      wordCount <= 4 &&
      !SENSITIVE_LINE_REGEX.test(candidate) &&
      !GENERIC_NON_SSID.test(candidate) &&
      !GENERIC_HEADER_TITLES.test(candidate) &&
      !KNOWN_LABEL_START.test(candidate) &&
      !isValidIpv4(candidate) &&
      !/^([0-9A-Fa-f]{2}[:\-.;,]?){6}$/.test(candidate) &&
      /[A-Za-zÀ-ÿ]/.test(candidate)
    ) {
      return {
        value: candidate,
        status: 'doubtful',
        reason:
          'Nome rete (SSID) letto dall’intestazione della schermata: verifica che corrisponda.',
      };
    }
  }

  return { value: '', status: 'missing' };
}

function frequencyMhzToChannel(mhz: number): string {
  if (mhz >= 2412 && mhz <= 2472) {
    const offset = mhz - 2407;
    if (offset % 5 === 0) return String(offset / 5);
  }
  if (mhz === 2484) return '14';
  if (mhz >= 5180 && mhz <= 5885) {
    const ch = Math.round((mhz - 5000) / 5);
    if (isValidWifiChannel(String(ch))) return String(ch);
  }
  return '';
}

function extractBandAndChannel(
  rawText: string,
  ssidValue: string,
): {
  band: OcrFieldCandidate<WifiBand>;
  channel: OcrFieldCandidate<string>;
} {
  let band: OcrFieldCandidate<WifiBand> = { value: 'unknown', status: 'missing' };
  let channel: OcrFieldCandidate<string> = { value: '', status: 'missing' };

  if (/\b5\s*GHz\b/i.test(rawText) || /\b5\d{3}\s*MHz\b/i.test(rawText)) {
    band = { value: '5ghz', status: 'high' };
  } else if (
    /\b2[.,]4\s*GHz\b/i.test(rawText) ||
    /\b24\d{2}\s*MHz\b/i.test(rawText)
  ) {
    band = { value: '2.4ghz', status: 'high' };
  } else if (ssidValue) {
    if (/2[.,]4(?:\s*g(?:hz)?)?\b/i.test(ssidValue)) {
      band = {
        value: '2.4ghz',
        status: 'doubtful',
        reason: 'Banda 2,4 GHz dedotta dal nome rete (SSID).',
      };
    } else if (/5\s*g(?:hz)?\b/i.test(ssidValue)) {
      band = {
        value: '5ghz',
        status: 'doubtful',
        reason: 'Banda 5 GHz dedotta dal nome rete (SSID).',
      };
    }
  }

  const chMatch = rawText.match(
    /(?:Canale(?:\s+di\s+rete)?|Network\s+channel|Channel|Ch\.?)\s*[:#-]?\s*(\d{1,3})\b/i,
  );
  if (chMatch && isValidWifiChannel(chMatch[1])) {
    channel = { value: chMatch[1], status: 'high' };
  } else {
    const freqMatch = rawText.match(/\b(24\d{2}|5\d{3})\s*MHz\b/i);
    if (freqMatch) {
      const derived = frequencyMhzToChannel(Number.parseInt(freqMatch[1], 10));
      if (derived) {
        channel = {
          value: derived,
          status: 'doubtful',
          reason: `Canale ricavato dalla frequenza ${freqMatch[1]} MHz.`,
        };
      }
    }
  }

  return { band, channel };
}

/**
 * Estrae i dati Wi-Fi strutturati dal testo grezzo riconosciuto dall'OCR locale.
 * Non inventa mai dati mancanti e non estrae mai password Wi-Fi.
 */
export function parseWifiOcrText(
  rawText: string,
  confidence: number,
): OcrExtractionResult {
  const safeLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !SENSITIVE_LINE_REGEX.test(line));

  const warnings: string[] = [];

  if (confidence > 0 && confidence < 65) {
    warnings.push(
      `Qualità di lettura OCR medio-bassa (${Math.round(confidence)}%): controlla con attenzione ogni campo confrontandolo con la fotografia.`,
    );
  }

  // 1. MAC address e tipo MAC
  const macMatches = extractMacCandidates(safeLines);
  const preferredMac =
    macMatches.find((m) => !m.isBssid) ?? macMatches[0] ?? null;

  let macAddress: OcrFieldCandidate<string> = { value: '', status: 'missing' };
  let macType: OcrFieldCandidate<MacType> = {
    value: 'unknown',
    status: 'missing',
  };

  if (preferredMac) {
    const extraNotes: string[] = [];
    let status: OcrFieldStatus = preferredMac.doubtful ? 'doubtful' : 'high';
    if (preferredMac.missingSeparator) {
      extraNotes.push(
        'Separatore mancante o carattere poco chiaro nell’OCR: verifica attentamente le coppie esadecimali.',
      );
    } else if (preferredMac.doubtful) {
      extraNotes.push(
        'Alcuni caratteri ambigui (es. O/0, I/1, S/5) sono stati corretti automaticamente.',
      );
    }
    if (preferredMac.isBssid) {
      status = 'doubtful';
      extraNotes.push(
        'Rilevato solo un BSSID: verifica che corrisponda al dispositivo e non al router/AP.',
      );
    }

    macAddress = {
      value: preferredMac.mac,
      status,
      reason: extraNotes.join(' ') || undefined,
    };

    if (extraNotes.length > 0) {
      warnings.push(`MAC ${preferredMac.mac}: ${extraNotes.join(' ')}`);
    }

    if (
      /\b(casuale|random\w*|privato|private)\b/i.test(preferredMac.contextText)
    ) {
      macType = { value: 'random', status: 'high' };
    } else if (
      /\b(dispositivo|fisso|hardware|device\s*mac)\b/i.test(
        preferredMac.contextText,
      )
    ) {
      macType = { value: 'fixed', status: 'high' };
    } else if (isLikelyRandomMac(preferredMac.mac)) {
      macType = {
        value: 'random',
        status: 'doubtful',
        reason: 'Tipo MAC dedotto dal bit locale dell’indirizzo.',
      };
    } else {
      macType = {
        value: 'fixed',
        status: 'doubtful',
        reason: 'Tipo MAC dedotto dall’indirizzo.',
      };
    }
  } else {
    warnings.push(
      'Indirizzo MAC non rilevato automaticamente: se non è visibile nella schermata puoi lasciare il campo vuoto (Regola 5).',
    );
  }

  const extraMacs = Array.from(
    new Set(
      macMatches
        .map((m) => m.mac)
        .filter((mac) => mac !== macAddress.value),
    ),
  );

  // 2. Indirizzo IPv4
  const bestIp = extractBestIp(safeLines);
  const ipAddress: OcrFieldCandidate<string> = bestIp
    ? {
        value: bestIp.ip,
        status: bestIp.doubtful ? 'doubtful' : 'high',
        reason: bestIp.doubtful
          ? 'Indirizzo IPv4 normalizzato da caratteri/punteggiatura ambigui: verifica le cifre.'
          : undefined,
      }
    : { value: '', status: 'missing' };

  if (ipAddress.status === 'doubtful' && ipAddress.reason) {
    warnings.push(`IPv4 ${ipAddress.value}: ${ipAddress.reason}`);
  } else if (ipAddress.status === 'missing') {
    warnings.push(
      'Indirizzo IPv4 non rilevato automaticamente: controlla la fotografia e inseriscilo manualmente se disponibile.',
    );
  }

  // 3. SSID
  const ssid = extractSsid(safeLines);
  if (ssid.status === 'doubtful' && ssid.reason) {
    warnings.push(ssid.reason);
  }

  // 4. Banda e Canale
  const { band: wifiBand, channel: wifiChannel } = extractBandAndChannel(
    safeLines.join('\n'),
    ssid.value,
  );

  // 5. Modalita IPv4
  const joinedSafe = safeLines.join('\n');
  let ipMode: OcrFieldCandidate<IpMode> = {
    value: 'unknown',
    status: 'missing',
  };
  if (/\bDHCP\b/i.test(joinedSafe)) {
    ipMode = { value: 'dhcp', status: 'high' };
  } else if (/\b(statico|static|manuale|manual)\b/i.test(joinedSafe)) {
    ipMode = { value: 'manual', status: 'high' };
  }

  // 6. Segnale e stato connessione
  const dbmMatch = joinedSafe.match(/(-\d{2,3}\s*dBm)/i);
  const qualMatch = joinedSafe.match(
    /(?:Intensit[àa]\s*(?:del\s*)?segnale|Segnale|Signal(?:\s*strength)?)\s*[:-]?\s*(Ottimo|Eccellente|Buono|Discreto|Debole|Excellent|Good|Fair|Weak)/i,
  );
  const signalStrength: OcrFieldCandidate<string> = dbmMatch
    ? { value: dbmMatch[1], status: 'high' }
    : qualMatch
      ? { value: qualMatch[1], status: 'high' }
      : { value: '', status: 'missing' };

  let connectionStatus: OcrFieldCandidate<string> = {
    value: '',
    status: 'missing',
  };
  if (/\b(Connesso|Connessa|Connected)\b/i.test(joinedSafe)) {
    connectionStatus = { value: 'Connesso', status: 'high' };
  } else if (/\b(Disconnesso|Disconnessa|Disconnected)\b/i.test(joinedSafe)) {
    connectionStatus = { value: 'Disconnesso', status: 'high' };
  }

  return {
    macAddress,
    macType,
    ipAddress,
    ssid,
    wifiBand,
    wifiChannel,
    ipMode,
    signalStrength,
    connectionStatus,
    warnings,
    extraMacs,
    confidence: Math.round(confidence),
    rawText,
  };
}
