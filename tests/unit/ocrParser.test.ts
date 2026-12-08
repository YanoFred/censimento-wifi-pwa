import { describe, expect, it } from 'vitest';
import { parseWifiOcrText } from '../../src/domain/ocrParser';

describe('ocrParser — estrazione campi Wi-Fi su schermate diverse', () => {
  it('estrae correttamente i dati da una schermata Android / Pixel in italiano', () => {
    const androidText = `
      Dettagli rete
      SSID: ReteCasaDemo
      Stato: Connesso
      Intensità segnale: Ottimo
      Frequenza: 5 GHz
      Indirizzo IPv4: 192.168.100.42
      Indirizzo MAC casuale: 02:AA:BB:CC:DD:11
      Gateway: 192.168.100.1
      DNS 1: 8.8.8.8
      DHCP
    `;

    const res = parseWifiOcrText(androidText, 88);
    expect(res.ssid.value).toBe('ReteCasaDemo');
    expect(res.ssid.status).toBe('high');
    expect(res.ipAddress.value).toBe('192.168.100.42');
    expect(res.ipAddress.status).toBe('high');
    expect(res.macAddress.value).toBe('02:AA:BB:CC:DD:11');
    expect(res.macAddress.status).toBe('high');
    expect(res.macType.value).toBe('random');
    expect(res.wifiBand.value).toBe('5ghz');
    expect(res.ipMode.value).toBe('dhcp');
    expect(res.connectionStatus.value).toBe('Connesso');
    expect(res.signalStrength.value).toBe('Ottimo');
  });

  it('estrae i dati da una schermata Windows 11 con canale, banda e indirizzo fisico', () => {
    const winText = `
      Proprietà Wi-Fi
      SSID: UfficioDemo
      Protocollo: Wi-Fi 6
      Banda di rete: 5 GHz
      Canale di rete: 36
      Indirizzo IPv4: 192.168.100.80
      Indirizzo fisico (MAC): 00-1A-2B-3C-4D-5E
      Velocità connessione: -52 dBm
    `;

    const res = parseWifiOcrText(winText, 91);
    expect(res.ssid.value).toBe('UfficioDemo');
    expect(res.wifiBand.value).toBe('5ghz');
    expect(res.wifiChannel.value).toBe('36');
    expect(res.ipAddress.value).toBe('192.168.100.80');
    expect(res.macAddress.value).toBe('00:1A:2B:3C:4D:5E');
    expect(res.macType.value).toBe('fixed');
    expect(res.signalStrength.value).toBe('-52 dBm');
  });

  it('scarta Subnet Mask, Gateway e DNS scegliendo l’IPv4 del dispositivo', () => {
    const tvText = `
      Impostazioni di rete TV
      Nome rete: SalaDemo
      BSSID: 00:11:22:33:44:AA
      MAC dispositivo: 00:11:22:33:44:BB
      Indirizzo IP: 192.168.100.120
      Subnet Mask: 255.255.255.0
      Gateway predefinito: 192.168.100.1
      Server DNS: 1.1.1.1
      Modalità: Statico
      Frequenza: 2437 MHz
    `;

    const res = parseWifiOcrText(tvText, 85);
    expect(res.ipAddress.value).toBe('192.168.100.120');
    expect(res.macAddress.value).toBe('00:11:22:33:44:BB');
    expect(res.extraMacs).toEqual(['00:11:22:33:44:AA']);
    expect(res.ipMode.value).toBe('manual');
    expect(res.wifiBand.value).toBe('2.4ghz');
    expect(res.wifiChannel.value).toBe('6');
  });

  it('corregge caratteri OCR ambigui marcando i campi come dubbi con avviso', () => {
    const noisyText = `
      SSID: CasaDemo
      IPv4: 192,168.100.5O
      MAC: O0:1I:22:S3:44:55
    `;

    const res = parseWifiOcrText(noisyText, 58);
    expect(res.ipAddress.value).toBe('192.168.100.50');
    expect(res.ipAddress.status).toBe('doubtful');
    expect(res.macAddress.value).toBe('00:11:22:53:44:55');
    expect(res.macAddress.status).toBe('doubtful');
    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('non inventa dati mancanti e ignora sempre eventuali righe di password', () => {
    const minimalText = `
      Nome rete: SoloNomeDemo
      Password: SegretoCheNonVaMaiEstratto
      Stato: Connesso
    `;

    const res = parseWifiOcrText(minimalText, 75);
    expect(res.ssid.value).toBe('SoloNomeDemo');
    expect(res.macAddress.status).toBe('missing');
    expect(res.macAddress.value).toBe('');
    expect(res.ipAddress.status).toBe('missing');
    expect(res.ipAddress.value).toBe('');
    expect(JSON.stringify(res.warnings)).not.toContain('SegretoCheNonVaMaiEstratto');
  });

  it('gestisce schermate multi-riga senza etichetta SSID, IP sulla riga successiva e MAC con separatore mancante', () => {
    const tvMultiLineText = `
      ReteSala2,4
      Connessione Internet
      Connesso
      Indirizzo IP
      192.168.100.74
      Gateway
      192.168.100.1
      Indirizzo MAC
      1a:2b3c:4d:5e:6f
    `;

    const res = parseWifiOcrText(tvMultiLineText, 65);
    expect(res.ssid.value).toBe('ReteSala2,4');
    expect(res.ssid.status).toBe('doubtful');
    expect(res.wifiBand.value).toBe('2.4ghz');
    expect(res.ipAddress.value).toBe('192.168.100.74');
    expect(res.ipAddress.status).toBe('high');
    expect(res.macAddress.value).toBe('1A:2B:3C:4D:5E:6F');
    expect(res.macAddress.status).toBe('doubtful');
    expect(res.connectionStatus.value).toBe('Connesso');
  });

  it('gestisce schermate smartphone a 2 colonne con rumore QR, (randomizzato), Connessa e IPv6 sotto IPv4', () => {
    const twoColumnPhoneText = `
      AV
      i CasaDemo2,4
      Altri utenti possono scansionare per connettersi
      Stato Connessa
      Intensità segnale Eccellente
      Frequenza 5 GHz
      Indirizzo MAC 02:33:44:55:66:77
      (randomizzato)
      Indirizzo IP 192.168.100.16
      fe80::1234:5678:9abc:def0
    `;

    const res = parseWifiOcrText(twoColumnPhoneText, 68);
    expect(res.ssid.value).toBe('CasaDemo2,4');
    expect(res.ssid.status).toBe('doubtful');
    expect(res.connectionStatus.value).toBe('Connesso');
    expect(res.signalStrength.value).toBe('Eccellente');
    expect(res.wifiBand.value).toBe('5ghz');
    expect(res.macAddress.value).toBe('02:33:44:55:66:77');
    expect(res.macType.value).toBe('random');
    expect(res.macType.status).toBe('high');
    expect(res.ipAddress.value).toBe('192.168.100.16');
    expect(res.ipAddress.status).toBe('high');
  });
});
