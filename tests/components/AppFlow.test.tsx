import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import * as ocrEngine from '../../src/domain/ocrEngine';
import { clearArchive, resetDatabaseConnection } from '../../src/domain/storage';

describe('AppFlow — Prototipo archivio Fase 2 e Acquisizione Foto Fase 3', () => {
  beforeEach(async () => {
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

    // 6. Dismissione (Non piu utilizzato)
    await user.click(
      within(updatedDetail).getByRole('button', {
        name: /Segna non più utilizzato/i,
      }),
    );
    expect(
      await within(updatedDetail).findByText(/^Non più utilizzato$/i),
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
});
