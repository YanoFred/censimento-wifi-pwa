import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import * as ocrEngine from '../../src/domain/ocrEngine';
import { clearArchive, resetDatabaseConnection } from '../../src/domain/storage';

describe('AppFlow — Prototipo archivio Fase 2 e Acquisizione Foto Fase 3', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    resetDatabaseConnection();
    await clearArchive();
  });

  it('gestisce onboarding, inserimento manuale, ricerca, vista tabella, modifica con storico, dismissione ed eliminazione senza riutilizzo DEV', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Onboarding iniziale (inserimento manuale)
    const firstBtn = await screen.findByRole('button', {
      name: /Inserisci manualmente/i,
    });
    await user.click(firstBtn);

    // 2. Inserimento primo dispositivo
    const formDialog = await screen.findByRole('dialog');
    await user.type(
      within(formDialog).getByLabelText(/Nome dispositivo/i),
      'Stampante Studio Demo',
    );
    await user.selectOptions(
      within(formDialog).getByLabelText(/Categoria/i),
      'printer',
    );
    await user.type(
      within(formDialog).getByLabelText(/Indirizzo MAC/i),
      '00-11-22-33-44-55',
    );
    await user.type(
      within(formDialog).getByLabelText(/Indirizzo IPv4/i),
      '192.168.100.30',
    );
    await user.selectOptions(
      within(formDialog).getByLabelText(/Banda di rete/i),
      '5ghz',
    );
    await user.type(
      within(formDialog).getByLabelText(/Canale Wi-Fi/i),
      '36',
    );
    await user.type(
      within(formDialog).getByLabelText(/Nome rete Wi-Fi/i),
      'ReteDemo',
    );
    await user.click(
      within(formDialog).getByRole('button', { name: /Salva dispositivo/i }),
    );

    // Verifica card creata con DEV-000001, MAC normalizzato e banda/canale
    expect(await screen.findByText('Stampante Studio Demo')).toBeInTheDocument();
    expect(screen.getByText('DEV-000001')).toBeInTheDocument();
    expect(screen.getByText('00:11:22:33:44:55')).toBeInTheDocument();
    expect(screen.getByText('5 GHz · Ch. 36')).toBeInTheDocument();

    // 3. Passaggio a vista tabella e ritorno a card
    await user.click(screen.getByRole('button', { name: /^Tabella$/i }));
    expect(
      screen.getByRole('region', { name: /Tabella dispositivi Wi-Fi/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Card$/i }));

    // 4. Ricerca testuale
    const searchInput = screen.getByLabelText(/Cerca per nome/i);
    await user.type(searchInput, 'inesistente');
    expect(
      screen.getByText(/Nessun dispositivo corrisponde/i),
    ).toBeInTheDocument();
    await user.clear(searchInput);

    // 5. Apertura dettaglio e modifica IP
    await user.click(
      screen.getByRole('button', { name: /Stampante Studio Demo/i }),
    );
    const detailDialog = await screen.findByRole('dialog');
    await user.click(
      within(detailDialog).getByRole('button', { name: /Modifica dati/i }),
    );

    const editDialog = await screen.findByRole('dialog');
    const ipInput = within(editDialog).getByLabelText(/Indirizzo IPv4/i);
    await user.clear(ipInput);
    await user.type(ipInput, '192.168.100.45');
    await user.click(
      within(editDialog).getByRole('button', { name: /Salva modifiche/i }),
    );

    // Riapre dettaglio e verifica storico cambio IPv4
    await user.click(
      await screen.findByRole('button', { name: /Stampante Studio Demo/i }),
    );
    const updatedDetail = await screen.findByRole('dialog');
    expect(
      within(updatedDetail).getByText(/Cambio indirizzo IPv4/i),
    ).toBeInTheDocument();
    expect(
      within(updatedDetail).getAllByText('192.168.100.45').length,
    ).toBeGreaterThanOrEqual(2);

    // 6. Dismissione guidata con motivo opzionale e riattivazione (Regola 9)
    await user.click(
      within(updatedDetail).getByRole('button', {
        name: /Segna non più utilizzato/i,
      }),
    );
    await user.type(
      within(updatedDetail).getByLabelText(/Motivo dismissione/i),
      'Apparato scollegato',
    );
    await user.click(
      within(updatedDetail).getByRole('button', {
        name: /Conferma dismissione/i,
      }),
    );
    await waitFor(() => {
      expect(
        within(updatedDetail).getAllByText(/^Non più utilizzato$/i).length,
      ).toBeGreaterThanOrEqual(2);
    });
    expect(
      within(updatedDetail).getByRole('button', {
        name: /Riattiva dispositivo/i,
      }),
    ).toBeInTheDocument();

    // 7. Eliminazione con conferma
    await user.click(
      within(updatedDetail).getByRole('button', { name: /Elimina scheda/i }),
    );
    const confirmDialog = await screen.findByRole('dialog');
    await user.click(
      within(confirmDialog).getByRole('button', {
        name: /Conferma eliminazione/i,
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Inserisci manualmente/i }),
      ).toBeInTheDocument();
    });

    // 8. Nuovo inserimento deve ottenere DEV-000002 (DEV-000001 non riutilizzato)
    await user.click(
      screen.getByRole('button', { name: /Inserisci manualmente/i }),
    );
    const secondForm = await screen.findByRole('dialog');
    await user.type(
      within(secondForm).getByLabelText(/Nome dispositivo/i),
      'TV Salotto Demo',
    );
    await user.click(
      within(secondForm).getByRole('button', { name: /Salva dispositivo/i }),
    );

    expect(await screen.findByText('TV Salotto Demo')).toBeInTheDocument();
    expect(screen.getByText('DEV-000002')).toBeInTheDocument();
  }, 15000);

  it('acquisisce una fotografia temporanea, consente rotazione/zoom e la scarta al salvataggio (Opzione A)', async () => {
    const createSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:temp-gallery-photo');
    const revokeSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    const user = userEvent.setup();
    render(<App />);

    // Avvio flusso foto da onboarding
    await user.click(
      await screen.findByRole('button', { name: /Censisci da fotografia/i }),
    );
    const choiceDialog = await screen.findByRole('dialog');
    const galleryInput = within(choiceDialog).getByTestId(
      'quick-gallery-input',
    ) as HTMLInputElement;

    const fakeImage = new File(['fake-jpeg-bytes'], 'schermata-wifi.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(galleryInput, fakeImage);

    // Form aperto con anteprima temporanea visibile
    const formDialog = await screen.findByRole('dialog');
    expect(
      within(formDialog).getByText(/schermata-wifi\.jpg/i),
    ).toBeInTheDocument();
    expect(
      within(formDialog).getByText(/Foto solo temporanea/i),
    ).toBeInTheDocument();

    // Rotazione e apertura zoom
    await user.click(
      within(formDialog).getByRole('button', { name: /Ruota \+90°/i }),
    );
    await user.click(
      within(formDialog).getByRole('button', { name: /^Ingrandisci$/i }),
    );

    const zoomDialog = await screen.findByRole('dialog');
    expect(
      within(zoomDialog).getByText(/Ingrandimento fotografia temporanea/i),
    ).toBeInTheDocument();
    await user.click(
      within(zoomDialog).getByRole('button', { name: /Chiudi anteprima/i }),
    );

    // Compilazione e salvataggio
    const reopenedForm = await screen.findByRole('dialog');
    await user.type(
      within(reopenedForm).getByLabelText(/Nome dispositivo/i),
      'Termostato Ingresso Demo',
    );
    await user.selectOptions(
      within(reopenedForm).getByLabelText(/Categoria/i),
      'thermostat',
    );
    await user.click(
      within(reopenedForm).getByRole('button', { name: /Salva dispositivo/i }),
    );

    expect(
      await screen.findByText('Termostato Ingresso Demo'),
    ).toBeInTheDocument();

    // Verifica che la memoria temporanea della foto sia stata liberata al salvataggio
    expect(revokeSpy).toHaveBeenCalledWith('blob:temp-gallery-photo');

    // Verifica che nel dettaglio la rilevazione risulti "Fotografia (OCR)" / "Fotografia"
    await user.click(
      screen.getByRole('button', { name: /Termostato Ingresso Demo/i }),
    );
    const detailDialog = await screen.findByRole('dialog');
    expect(
      within(detailDialog).getByText(/Verificato da fotografia/i),
    ).toBeInTheDocument();

    createSpy.mockRestore();
    revokeSpy.mockRestore();
  }, 15000);

  it('esegue OCR locale da foto temporanea, precompila i campi da verificare senza salvare in automatico e salva solo dopo conferma', async () => {
    const createSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:temp-ocr-photo');
    const revokeSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    const ocrSpy = vi.spyOn(ocrEngine, 'runLocalOcr').mockResolvedValue({
      invertedDarkMode: true,
      extraction: {
        macAddress: {
          value: '00:11:22:53:44:55',
          status: 'doubtful',
          reason: 'Caratteri ambigui corretti.',
        },
        macType: { value: 'fixed', status: 'high' },
        ipAddress: { value: '192.168.100.66', status: 'high' },
        ssid: { value: 'ReteOcrDemo', status: 'high' },
        wifiBand: { value: '5ghz', status: 'high' },
        wifiChannel: { value: '36', status: 'high' },
        ipMode: { value: 'dhcp', status: 'high' },
        signalStrength: { value: '-55 dBm', status: 'high' },
        connectionStatus: { value: 'Connesso', status: 'high' },
        warnings: ['MAC 00:11:22:53:44:55: verifica caratteri ambigui.'],
        extraMacs: [],
        confidence: 78,
        rawText: 'SSID: ReteOcrDemo\nIPv4: 192.168.100.66',
      },
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /Censisci da fotografia/i }),
    );
    const choiceDialog = await screen.findByRole('dialog');
    const galleryInput = within(choiceDialog).getByTestId(
      'quick-gallery-input',
    ) as HTMLInputElement;

    const fakeShot = new File(['img-bytes'], 'pixel-wifi.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(galleryInput, fakeShot);

    const formDialog = await screen.findByRole('dialog');
    await user.click(
      within(formDialog).getByRole('button', {
        name: /Avvia riconoscimento OCR locale/i,
      }),
    );

    expect(
      await within(formDialog).findByText(/Riepilogo lettura OCR locale/i),
    ).toBeInTheDocument();
    expect(
      within(formDialog).getByText(/Schermata scura rilevata/i),
    ).toBeInTheDocument();
    expect(within(formDialog).getByText(/Da verificare \(OCR\)/i)).toBeInTheDocument();

    // Verifica precompilazione nei campi del form senza salvataggio automatico
    expect(
      (within(formDialog).getByLabelText(/Indirizzo MAC/i) as HTMLInputElement)
        .value,
    ).toBe('00:11:22:53:44:55');
    expect(
      (within(formDialog).getByLabelText(/Indirizzo IPv4/i) as HTMLInputElement)
        .value,
    ).toBe('192.168.100.66');
    expect(
      (within(formDialog).getByLabelText(/Nome rete Wi-Fi/i) as HTMLInputElement)
        .value,
    ).toBe('ReteOcrDemo');
    expect(
      (within(formDialog).getByLabelText(/Canale Wi-Fi/i) as HTMLInputElement)
        .value,
    ).toBe('36');

    // L'utente verifica, inserisce il nome e conferma il salvataggio
    await user.type(
      within(formDialog).getByLabelText(/Nome dispositivo/i),
      'Firestick Salotto Demo',
    );
    await user.selectOptions(
      within(formDialog).getByLabelText(/Categoria/i),
      'firestick',
    );
    await user.click(
      within(formDialog).getByRole('button', { name: /Salva dispositivo/i }),
    );

    expect(
      await screen.findByText('Firestick Salotto Demo'),
    ).toBeInTheDocument();
    expect(screen.getByText('5 GHz · Ch. 36')).toBeInTheDocument();
    expect(revokeSpy).toHaveBeenCalledWith('blob:temp-ocr-photo');

    ocrSpy.mockRestore();
    createSpy.mockRestore();
    revokeSpy.mockRestore();
  }, 15000);

  it('aggiorna una scheda esistente per MAC uguale senza creare duplicati (Regole 1, 2, 10)', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Primo censimento
    await user.click(
      await screen.findByRole('button', { name: /Inserisci manualmente/i }),
    );
    const firstForm = await screen.findByRole('dialog');
    await user.type(
      within(firstForm).getByLabelText(/Nome dispositivo/i),
      'Smart TV Salotto Demo',
    );
    await user.type(
      within(firstForm).getByLabelText(/Indirizzo MAC/i),
      '00:11:22:33:44:55',
    );
    await user.type(
      within(firstForm).getByLabelText(/Indirizzo IPv4/i),
      '192.168.100.10',
    );
    await user.selectOptions(
      within(firstForm).getByLabelText(/Banda di rete/i),
      '2.4ghz',
    );
    await user.type(within(firstForm).getByLabelText(/Canale Wi-Fi/i), '6');
    await user.click(
      within(firstForm).getByRole('button', { name: /Salva dispositivo/i }),
    );
    await waitFor(
      () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(await screen.findByText('DEV-000001')).toBeInTheDocument();

    // Nuovo censimento con stesso MAC ma nuovo IPv4, banda 5 GHz e canale 44 (nome lasciato vuoto)
    await user.click(
      screen.getByRole('button', { name: /\+ Nuovo censimento/i }),
    );
    const choiceDialog = await screen.findByRole('dialog');
    await user.click(
      within(choiceDialog).getByRole('button', {
        name: /Inserimento manuale/i,
      }),
    );
    const secondForm = await screen.findByRole('dialog');
    await user.type(
      within(secondForm).getByLabelText(/Indirizzo MAC/i),
      '00-11-22-33-44-55',
    );
    await user.type(
      within(secondForm).getByLabelText(/Indirizzo IPv4/i),
      '192.168.100.77',
    );
    await user.selectOptions(
      within(secondForm).getByLabelText(/Banda di rete/i),
      '5ghz',
    );
    await user.type(within(secondForm).getByLabelText(/Canale Wi-Fi/i), '44');

    const updateBtn = await within(secondForm).findByRole('button', {
      name: /Aggiorna scheda DEV-000001/i,
    });
    await user.click(updateBtn);
    await waitFor(
      () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      { timeout: 3000 },
    );

    expect(await screen.findByText('192.168.100.77')).toBeInTheDocument();
    expect(screen.getByText('5 GHz · Ch. 44')).toBeInTheDocument();
    expect(screen.queryByText('DEV-000002')).not.toBeInTheDocument();
  }, 15000);

  it('gestisce MAC privato/casuale suggerito (Regola 7), sostituzione IPv4 in conflitto (Regole 3/8) e banner anomalie', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Crea smartphone con MAC privato/casuale
    await user.click(
      await screen.findByRole('button', { name: /Inserisci manualmente/i }),
    );
    const phoneForm = await screen.findByRole('dialog');
    await user.type(
      within(phoneForm).getByLabelText(/Nome dispositivo/i),
      'Smartphone Famiglia Demo',
    );
    await user.selectOptions(
      within(phoneForm).getByLabelText(/Categoria/i),
      'smartphone',
    );
    await user.type(
      within(phoneForm).getByLabelText(/Indirizzo MAC/i),
      '02:AA:BB:CC:DD:01',
    );
    await user.type(
      within(phoneForm).getByLabelText(/Indirizzo IPv4/i),
      '192.168.100.55',
    );
    await user.click(
      within(phoneForm).getByRole('button', { name: /Salva dispositivo/i }),
    );
    await waitFor(
      () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(await screen.findByText('DEV-000001')).toBeInTheDocument();

    // 2. Nuovo MAC privato cambiato sullo stesso IPv4 -> collegamento guidato a DEV-000001
    await user.click(
      screen.getByRole('button', { name: /\+ Nuovo censimento/i }),
    );
    let choiceDialog = await screen.findByRole('dialog');
    await user.click(
      within(choiceDialog).getByRole('button', {
        name: /Inserimento manuale/i,
      }),
    );
    const randomForm = await screen.findByRole('dialog');
    await user.type(
      within(randomForm).getByLabelText(/Indirizzo MAC/i),
      '06:AA:BB:CC:DD:02',
    );
    await user.type(
      within(randomForm).getByLabelText(/Indirizzo IPv4/i),
      '192.168.100.55',
    );

    const linkBtn = await within(randomForm).findByRole('button', {
      name: /Collega e aggiorna DEV-000001/i,
    });
    await user.click(linkBtn);
    await waitFor(
      () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(await screen.findByText('06:AA:BB:CC:DD:02')).toBeInTheDocument();

    // 3. Nuovo dispositivo fisso sullo stesso IPv4 -> conflitto IPv4 e sostituzione guidata (Regole 3 e 8)
    await user.click(
      screen.getByRole('button', { name: /\+ Nuovo censimento/i }),
    );
    choiceDialog = await screen.findByRole('dialog');
    await user.click(
      within(choiceDialog).getByRole('button', {
        name: /Inserimento manuale/i,
      }),
    );
    const replaceForm = await screen.findByRole('dialog');
    await user.type(
      within(replaceForm).getByLabelText(/Nome dispositivo/i),
      'Telefono Nuovo Demo',
    );
    await user.type(
      within(replaceForm).getByLabelText(/Indirizzo MAC/i),
      '00:11:22:33:44:88',
    );
    await user.type(
      within(replaceForm).getByLabelText(/Indirizzo IPv4/i),
      '192.168.100.55',
    );
    await user.click(
      within(replaceForm).getByRole('button', {
        name: /Imposta stato "Da verificare"/i,
      }),
    );
    await user.click(
      within(replaceForm).getByRole('button', {
        name: /Sostituisce DEV-000001/i,
      }),
    );
    await waitFor(
      () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      { timeout: 3000 },
    );

    expect(await screen.findByText('Telefono Nuovo Demo')).toBeInTheDocument();
    expect(screen.getByText('DEV-000002')).toBeInTheDocument();

    // Verifica banner controllo archivio per la scheda Da verificare
    expect(
      screen.getByText(/Controllo archivio: 1 scheda richiede attenzione/i),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /Mostra solo anomalie/i }),
    );
    expect(screen.getByText('Telefono Nuovo Demo')).toBeInTheDocument();
    expect(
      screen.queryByText('Smartphone Famiglia Demo'),
    ).not.toBeInTheDocument();
  }, 15000);

  it('mostra stato offline, pulsante Installa app su beforeinstallprompt e sezione PWA in Archivio', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('button', { name: /Inserisci manualmente/i });

    const promptSpy = vi.fn().mockResolvedValue(undefined);
    const installEvent = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    installEvent.prompt = promptSpy;
    installEvent.userChoice = Promise.resolve({
      outcome: 'accepted',
      platform: 'web',
    });

    act(() => {
      window.dispatchEvent(new Event('offline'));
      window.dispatchEvent(installEvent);
    });

    expect(await screen.findByText(/^Offline$/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Modalità offline attiva/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Installa app/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Archivio$/i }));
    const infoDialog = await screen.findByRole('dialog');
    expect(
      within(infoDialog).getByText(/App installabile \(PWA\) e connessione/i),
    ).toBeInTheDocument();
    expect(
      within(infoDialog).getByText(/Offline \(archivio locale attivo\)/i),
    ).toBeInTheDocument();

    await user.click(
      within(infoDialog).getByRole('button', {
        name: /Installa app sul dispositivo/i,
      }),
    );
    expect(promptSpy).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
  }, 15000);

  it('attiva e verifica il PIN locale opzionale (blocco, errore su PIN errato, sblocco e disattivazione)', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('button', { name: /Inserisci manualmente/i });
    await user.click(screen.getByRole('button', { name: /^Archivio$/i }));

    const settingsDialog = await screen.findByRole('dialog');
    await user.click(
      within(settingsDialog).getByRole('button', {
        name: /Attiva PIN locale/i,
      }),
    );

    await user.type(
      within(settingsDialog).getByLabelText(/^Nuovo PIN/i),
      '2468',
    );
    await user.type(
      within(settingsDialog).getByLabelText(/Conferma nuovo PIN/i),
      '2468',
    );
    await user.click(
      within(settingsDialog).getByRole('button', { name: /Salva PIN/i }),
    );

    expect(
      await within(settingsDialog).findByText(/Attivo \(4–6 cifre\)/i),
    ).toBeInTheDocument();

    // Blocca subito -> compare la schermata di sblocco
    await user.click(
      within(settingsDialog).getByRole('button', { name: /Blocca subito/i }),
    );
    expect(
      await screen.findByRole('heading', { name: /Archivio protetto da PIN/i }),
    ).toBeInTheDocument();

    // Tentativo errato
    const lockInput = screen.getByLabelText(/PIN locale \(4–6 cifre\)/i);
    await user.type(lockInput, '1111');
    await user.click(screen.getByRole('button', { name: /Sblocca archivio/i }));
    expect(await screen.findByText(/PIN errato/i)).toBeInTheDocument();

    // Sblocco corretto
    await user.clear(lockInput);
    await user.type(lockInput, '2468');
    await user.click(screen.getByRole('button', { name: /Sblocca archivio/i }));

    expect(
      await screen.findByRole('button', { name: /Inserisci manualmente/i }),
    ).toBeInTheDocument();

    // Disattiva PIN
    await user.click(screen.getByRole('button', { name: /^Archivio$/i }));
    const reopenedSettings = await screen.findByRole('dialog');
    await user.click(
      within(reopenedSettings).getByRole('button', { name: /Disattiva PIN/i }),
    );
    await user.type(
      within(reopenedSettings).getByLabelText(/PIN attuale/i),
      '2468',
    );
    await user.click(
      within(reopenedSettings).getByRole('button', {
        name: /Conferma disattivazione/i,
      }),
    );

    expect(
      await within(reopenedSettings).findByText(/^Disattivato$/i),
    ).toBeInTheDocument();
  }, 15000);

  it('blocca un backup JSON alterato (SHA-256) e importa un backup valido in modalità Unisci', async () => {
    const { buildBackupFile } = await import('../../src/domain/backup');
    const { createDeviceManual, exportRawArchive } = await import(
      '../../src/domain/storage'
    );

    await createDeviceManual({
      name: 'Router Corridoio Demo',
      category: 'router',
      brand: 'MarcaDemo',
      model: 'R10',
      location: 'Corridoio',
      notes: '',
      status: 'active',
      macAddress: '00:11:22:33:44:10',
      macType: 'fixed',
      ipAddress: '192.168.100.1',
      ssid: 'ReteCasaDemo',
      ipMode: 'manual',
      wifiBand: '5ghz',
      wifiChannel: '36',
      connectionStatus: 'Connesso',
      signalStrength: '',
    });
    const validBackup = await buildBackupFile(await exportRawArchive());
    await clearArchive();

    const user = userEvent.setup();
    render(<App />);

    // Avvio importazione dalla schermata di Benvenuto
    await user.click(
      await screen.findByRole('button', { name: /Importa backup JSON/i }),
    );
    const importDialog = await screen.findByRole('dialog');
    const fileInput = within(importDialog).getByTestId(
      'import-json-input',
    ) as HTMLInputElement;

    // 1. File manomesso (SHA-256 non valido) -> bloccato
    const tamperedBackup = {
      ...validBackup,
      payload: {
        ...validBackup.payload,
        dispositivi: [
          {
            ...validBackup.payload.dispositivi[0],
            name: 'Router Manomesso',
          },
        ],
      },
    };
    const badFile = new File([JSON.stringify(tamperedBackup)], 'bad.json', {
      type: 'application/json',
    });
    await user.upload(fileInput, badFile);

    expect(
      await within(importDialog).findByText(/Checksum SHA-256 non corrispondente/i),
    ).toBeInTheDocument();
    expect(
      within(importDialog).queryByRole('button', { name: /Avvia importazione/i }),
    ).not.toBeInTheDocument();

    // 2. File valido -> 4 controlli verdi e importazione completata
    const goodFile = new File([JSON.stringify(validBackup)], 'good.json', {
      type: 'application/json',
    });
    await user.upload(fileInput, goodFile);

    await user.click(
      await within(importDialog).findByLabelText(/Unisci e aggiorna senza duplicati/i),
    );

    const startBtn = await within(importDialog).findByRole('button', {
      name: /Avvia importazione/i,
    });
    await user.click(startBtn);

    expect(
      await within(importDialog).findByRole('heading', {
        name: /Importazione completata/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(importDialog).getByRole('button', {
        name: /Scarica resoconto \(\.txt\)/i,
      }),
    ).toBeInTheDocument();

    await user.click(
      within(importDialog).getByRole('button', { name: /^Chiudi$/i }),
    );
    expect(await screen.findByText('Router Corridoio Demo')).toBeInTheDocument();
  }, 15000);
});
