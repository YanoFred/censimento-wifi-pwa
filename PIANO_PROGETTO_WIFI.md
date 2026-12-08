Progetto: Web app per il censimento delle connessioni Wi-Fi domestiche

**Documento di pianificazione – versione 1.9**  
**Data:** 8 dicembre 2026  
**Ultimo aggiornamento:** 08/12/2026 16:15  
**Stato:** Fasi 1, 2, 3, 4, 5 e 6 completate e approvate; **Fase 7 – Backup, sicurezza e collaudo** sviluppata e verificata (54 test Vitest su 9 file verdi), in attesa di prova manuale (backup JSON Pixel 7 → Windows 11, CSV, PIN) e approvazione utente; prossimo passo: **Fase 8 – Sottoprogetto Verifica Archivio ↔ Router (`verifica-router/`)**.

---

## 1. Scopo del progetto

Realizzare una web app personale per censire e mantenere organizzate le connessioni Wi-Fi dei dispositivi della rete domestica.

Il censimento iniziale avverrà fotografando, con lo smartphone, le schermate informative dei dispositivi. La PWA dovrà estrarre localmente i dati leggibili tramite OCR, presentarli all'utente per la verifica e, solo dopo conferma, salvarli nell'archivio.

L'obiettivo non è soltanto conservare fotografie, ma costruire un registro strutturato, ricercabile e aggiornabile nel tempo.

## 2. Ambiente hardware e piattaforma

- **Smartphone:** Google Pixel 7, Android.
- **Computer:** PC Windows 11 Pro.
- **Applicazione:** PWA (Progressive Web App), utilizzabile da smartphone e PC.
- **Repository e pubblicazione:** GitHub; si prevede di valutare GitHub Pages per la pubblicazione.
- **Costi:** obiettivo di realizzazione e utilizzo senza costi ricorrenti.
- **OCR:** elaborazione locale, senza servizi esterni a pagamento.
- **Archivio:** locale nel browser, senza database cloud nella prima versione.

La PWA sarà pubblicata tramite GitHub, ma i dati del censimento non saranno conservati nel repository né condivisi automaticamente tra dispositivi.

## 3. Decisioni progettuali approvate

### 3.1 Funzioni della prima versione

La prima versione (MVP) comprenderà:

- archivio dei dispositivi domestici;
- inserimento manuale di un dispositivo;
- acquisizione di una fotografia tramite Pixel 7;
- selezione di una fotografia dalla galleria;
- riconoscimento OCR locale dei dati;
- verifica e correzione manuale prima del salvataggio;
- ricerca e modifica delle schede;
- gestione dei duplicati e delle anomalie;
- storico delle variazioni;
- esportazione e ripristino dell'archivio.

Sono esclusi inizialmente la scansione automatica della rete, il controllo in tempo reale dei dispositivi online, la gestione di più reti remote, la sincronizzazione cloud e le statistiche avanzate.

### 3.2 Struttura approvata della scheda dispositivo – Fase 1.1

La scheda sarà organizzata in cinque gruppi.

**A. Identificazione e descrizione**
- ID interno permanente.
- Nome dispositivo.
- Categoria (PC, TV, smartphone, telecamera, stampante, router/AP, domotica, PV, prese smart, termostato Wi-Fi, Firestick, forno, condizionatore ecc.).
- Marca.
- Modello.
- Posizione fisica (stanza o zona).
- Note.

**B. Connessione di rete**
- Indirizzo MAC.
- Indirizzo IPv4.
- Nome rete Wi-Fi (SSID).
- Banda di rete (`2,4 GHz` o `5 GHz`, se nota).
- Canale Wi-Fi (se noto).
- Modalità IPv4 (DHCP o manuale).
- Stato connessione, se rilevabile.
- Intensità del segnale, se rilevabile.

Nella prima versione si parte con una connessione per scheda, mantenendo la possibilità di estendere il modello a più interfacce di rete in futuro.

**C. Dati del censimento**
- Data del primo censimento.
- Data dell'ultimo censimento.
- Metodo di rilevazione (fotografia o inserimento manuale).
- Esito della verifica.

**D. Storico**
- Conservazione delle variazioni significative, in particolare degli indirizzi IP.
- Registrazione della data della variazione.
- Registrazione del metodo di rilevazione (fotografia o inserimento manuale).

**E. Stato del dispositivo**
- Attivo.
- Non più utilizzato.
- Da verificare.

Le schede non saranno eliminate automaticamente quando un dispositivo non viene più rilevato. La cancellazione sarà un'azione manuale.

### 3.3 Regole di identificazione univoca – Fase 1.2

Ogni scheda avrà:
- un codice leggibile, ad esempio `DEV-000001`;
- un identificativo tecnico univoco permanente, usato internamente.

L'identificativo non cambierà se vengono modificati nome, IP o altri dati. Gli identificativi non saranno riutilizzati dopo la cancellazione di una scheda.

Il MAC address sarà usato come principale elemento di confronto per riconoscere una specifica interfaccia di rete, ma non sarà considerato un identificativo assoluto e immutabile del dispositivo fisico.

Regole approvate:

1. **MAC già presente:** proporre l'aggiornamento della scheda esistente, senza crearne una nuova.
2. **IP cambiato e MAC invariato:** aggiornare l'IP e conservare il precedente nello storico.
3. **IP già presente con MAC diverso:** segnalare il conflitto; non unire automaticamente le schede.
4. **MAC non riconosciuto:** proporre una nuova scheda, controllando prima eventuali IP già presenti.
5. **MAC non visibile:** consentire un censimento provvisorio o l'inserimento manuale, senza inventare il dato.
6. **MAC già associato a più schede:** segnalare il conflitto.
7. **MAC privato o casuale cambiato:** non creare una nuova scheda né collegare automaticamente la rilevazione a una scheda esistente. Mostrare eventuali corrispondenze suggerite e chiedere conferma.
8. **Dispositivo sostituito:** creare una nuova scheda, salvo conferma esplicita di una sostituzione/associazione.
9. **Dispositivo dismesso:** conservare la scheda impostando lo stato “Non più utilizzato”.
10. **Cambio banda di rete o canale Wi-Fi:** se lo stesso dispositivo si collega su una banda diversa (`2,4 GHz` ↔ `5 GHz`) o su un canale diverso, aggiornare la scheda esistente registrando la variazione nello storico **senza creare una scheda duplicata**.

### 3.4 OCR e gestione delle fotografie

Il flusso concordato è:

**Fotografia → riconoscimento OCR → verifica → correzione eventuale → salvataggio.**

Non è previsto il salvataggio automatico di dati OCR non verificati. L'app dovrà controllare almeno la struttura formale degli indirizzi IP e MAC e segnalare i valori dubbi o mancanti.

L'OCR dovrà funzionare localmente, senza inviare le fotografie a servizi esterni. In fase tecnica andranno verificati il funzionamento offline, la disponibilità locale del motore OCR e l'eventuale necessità di scaricare una prima volta i relativi componenti.

**Gestione delle fotografie (Opzione A approvata):** le fotografie acquisite dalla fotocamera o selezionate dalla galleria vengono utilizzate esclusivamente in memoria temporanea locale per eseguire il riconoscimento OCR e consentire la verifica manuale dei campi. Al termine del salvataggio o in caso di annullamento, la fotografia viene scartata e non viene conservata nell'archivio locale né inclusa nei backup.

### 3.5 Struttura dell'archivio locale, esportazione e backup – Fase 1.3

È stata scelta la soluzione di archivio locale nel browser mediante **IndexedDB**, con richiesta nativa di archiviazione persistente per ridurre il rischio di svuotamento automatico da parte del sistema operativo.

Conseguenze:
- smartphone e PC avranno archivi locali distinti;
- non ci sarà sincronizzazione automatica;
- il trasferimento tra dispositivi avverrà mediante esportazione e importazione;
- dovrà essere possibile effettuare backup e ripristino.

#### Struttura approvata dell'archivio IndexedDB (4 cassetti / object store)

È stata approvata l'architettura con elenco separato delle connessioni (**Alternativa 2A**), che parte con una connessione per scheda nella prima versione ed è già predisposta per gestire più interfacce di rete in futuro senza ristrutturare il database. Nessuna fotografia viene salvata nell'archivio (**Opzione A**).

1. **`dispositivi`** *(schede anagrafiche – Gruppi A, C, E)*
   - Identificativo tecnico permanente (UUID).
   - Codice leggibile permanente (`DEV-000001`, ...), mai riutilizzato dopo una cancellazione.
   - Nome dispositivo, categoria, marca, modello, posizione fisica, note.
   - Stato (`Attivo`, `Non più utilizzato`, `Da verificare`).
   - Data del primo censimento, data dell'ultimo censimento, metodo dell'ultima rilevazione (`Fotografia` o `Manuale`), esito della verifica, data e ora dell'ultimo aggiornamento.

2. **`connessioni`** *(dati di rete – Gruppo B)*
   - Identificativo tecnico della connessione e collegamento alla scheda in `dispositivi`.
   - Indirizzo MAC normalizzato (`AA:BB:CC:DD:EE:FF`) oppure assente/vuoto se non visibile (Regola 5 della Fase 1.2).
   - Tipo di MAC (`Fisso`, `Privato/Casuale`, `Sconosciuto`).
   - Indirizzo IPv4, SSID (nome rete Wi-Fi; **nessun campo per la password Wi-Fi**), banda di rete (`2,4 GHz` / `5 GHz` / `Non nota`), canale Wi-Fi, modalità IPv4 (`DHCP`, `Manuale`, `Sconosciuta`), stato connessione e intensità del segnale se rilevabili.
   - Flag di connessione attiva e data/ora dell'ultimo aggiornamento.
   - Indici rapidi **non bloccanti** su MAC e IP, per supportare ricerche veloci e il rilevamento di duplicati o conflitti (Regole 1–7 della Fase 1.2).

3. **`storico`** *(registro cronologico solo in aggiunta – Gruppo D)*
   - Identificativo evento e collegamento alla scheda dispositivo (e alla connessione interessata).
   - Data e ora della variazione.
   - Tipo di evento (es. primo censimento, cambio IP, cambio MAC, cambio SSID, cambio stato, verifica periodica).
   - Campo modificato, valore precedente e nuovo valore.
   - Metodo di rilevazione (`Fotografia` o `Manuale`) ed eventuale nota breve.

4. **`impostazioni_archivio`** *(metadati tecnici di sistema)*
   - Versione dello schema dati (per garantire la compatibilità nei futuri aggiornamenti e ripristini).
   - Contatore progressivo `ultimo_numero_scheda` (non torna mai indietro nemmeno in caso di cancellazione, garantendo il non riutilizzo dei codici `DEV-xxxxxx`).
   - Identificativo dell'istanza locale (es. Pixel 7 o PC Windows 11) e data dell'ultimo backup effettuato.
   - Spazio predisposto per i parametri di accesso protetto (da definire nella fase dedicata).

#### Formati approvati per esportazione e backup

- **JSON unico puro (Alternativa 1A):** formato principale unico per il backup completo (tutti i 4 cassetti, storico incluso, es. `wifi_backup_AAAA-MM-GG.json`), il ripristino e il trasferimento tra Pixel 7 e PC Windows 11, senza fotografie né archivi ZIP.
- **CSV (Alternativa 1A):** esportazione tabellare piatta (dati scheda + connessione attiva, es. `wifi_elenco_AAAA-MM-GG.csv`), formattata per Excel in italiano (codifica UTF-8 con BOM e separatore `;`), destinata solo alla consultazione e non sufficiente da sola a ripristinare l'intero archivio.

Il trasferimento potrà avvenire, a scelta dell'utente, tramite cavo USB, Google Drive o altro sistema di trasferimento file. L'app non dovrà dipendere da un servizio cloud.

#### Flussi approvati di esportazione, importazione, verifica integrità e ripristino – Fase 1.5

- **Verifica automatica dell'integrità del backup:**
  - In esportazione, l'app inserisce nel file JSON un'intestazione con `versione_schema`, data/ora, dispositivo di origine, conteggio degli elementi e una **impronta digitale automatica (checksum SHA-256)** calcolata sull'intero contenuto.
  - Prima di modificare qualsiasi dato locale durante l'importazione, l'app esegue **4 controlli automatici bloccanti**: (1) file JSON valido e non troncato, (2) versione dello schema compatibile, (3) coerenza dei collegamenti interni tra i 4 cassetti (`dispositivi`, `connessioni`, `storico`, `impostazioni_archivio`), (4) corrispondenza esatta del checksum SHA-256. In caso di errore o file alterato, l'importazione viene bloccata senza toccare l'archivio locale.
- **Modalità di importazione (Alternativa 2A):** superati i controlli di integrità, l'app mostra un riepilogo di anteprima del backup e consente di scegliere esplicitamente tra:
  1. **Sostituisci tutto (Ripristino integrale):** sostituisce interamente l'archivio locale dopo aver salvato una copia temporanea interna di sicurezza fino al completamento dell'operazione.
  2. **Unisci e aggiorna senza duplicati:** riconosce le schede tramite UUID permanente, aggiunge le schede nuove, aggiorna quelle più recenti confrontando la data/ora dell'ultimo aggiornamento (segnalando eventuali conflitti da confermare), unisce le voci di storico senza duplicati e allinea il contatore `ultimo_numero_scheda` (`DEV-xxxxxx`) al valore più alto.
- **Esito e resoconto (Alternativa 3A):** al termine dell'importazione viene mostrato un riepilogo dettagliato a schermo (esito integrità, schede aggiunte/aggiornate, eventuali conflitti) accompagnato da un pulsante facoltativo **"Scarica resoconto (.txt)"**.

### 3.6 Sicurezza e protezione

Sono approvate le seguenti misure:
- accesso protetto all'archivio mediante PIN locale opzionale (4–6 cifre), attivabile/disattivabile nelle Impostazioni (Alternativa 3A – Fase 1.4);
- backup periodico;
- esportazione dei dati;
- possibilità di cancellare schede;
- le fotografie vengono elaborate solo temporaneamente in locale, non vengono conservate nell'archivio né inviate a servizi esterni senza scelta esplicita;
- nessuna memorizzazione delle password Wi-Fi;
- nessun dato personale, file di backup, esportazione/dato del router o credenziale verrà mai pubblicato su GitHub (esclusione rigorosa tramite `.gitignore`; il sottoprogetto `verifica-router/` è escluso dalla pubblicazione su GitHub Pages).

### 3.7 Schermate e navigazione della PWA – Fase 1.4

L'interfaccia si ispira al modello ergonomico dell'app *Ricette*: stile **Material You** ottimizzato per Google Pixel 7, tema chiaro/scuro automatico, target touch ≥ 48×48 px, icone SVG nitide con colore distintivo per categoria e schermata guidata di benvenuto ad archivio vuoto.

Le **6 schermate/viste essenziali** dell'MVP sono:
1. **Schermata di Sblocco** (mostrata solo se il PIN locale opzionale è attivato).
2. **Benvenuto / Primo avvio** (archivio vuoto): scelte rapide per *Censisci da fotografia (OCR)*, *Inserisci manualmente* o *Importa backup JSON*.
3. **Home – Elenco Dispositivi:** barra superiore con conteggio dispositivi e pulsante Backup/Impostazioni; ricerca istantanea e filtri per Stato e Categoria; card dispositivo ad alta leggibilità; pulsante principale `+ Nuovo censimento` (fotocamera, galleria o inserimento manuale).
4. **Flusso guidato Foto → OCR → Verifica e Correzione:** scelta foto, riconoscimento locale, schermata obbligatoria di verifica con anteprima temporanea ingrandibile (scartata dopo il salvataggio o annullamento), riquadro esito delle 9 regole di controllo (Fase 1.2) e campi modificabili con evidenza dei valori dubbi.
5. **Scheda Dettaglio Dispositivo e Storico:** dati completi organizzati per gruppi (Fase 1.1), cronologia delle variazioni (es. cambi IP) e azioni rapide (*Aggiorna con fotografia*, *Modifica*, *Segna come "Non più utilizzato"*, *Elimina scheda* con conferma).
6. **Finestra Backup, Esportazione e Impostazioni:** esportazione/ripristino JSON con verifica integrità, esportazione CSV, data dell'ultimo backup, attivazione/gestione PIN locale e versione app.

Scelte di navigazione ed ergonomia approvate:
- **Stile di navigazione (Alternativa 1A):** schermata principale unica con barra superiore e finestre modali/schede a scorrimento (modello *Ricette*), senza barra fissa in basso.
- **Adattamento Pixel 7 ↔ Windows 11 (Alternativa 2A):** vista a colonna singola su Pixel 7 e selettore opzionale *Vista Card / Vista Tabella* sugli schermi ampi di Windows 11.
- **Protezione accesso (Alternativa 3A):** PIN locale opzionale (4–6 cifre) attivabile/disattivabile nelle Impostazioni.

### 3.8 Sottoprogetto collegato: Verifica Archivio ↔ Router (sviluppo separato)

È stato approvato uno sviluppo separato, non integrato nella PWA, destinato all'uso locale su **PC Windows 11** per confrontare in **sola lettura** il backup JSON della PWA con i dati rilevati dal router/rete domestica.

Obiettivi di controllo:
- individuare connessioni presenti sul router ma **non censite** nell'app (segnalando se il MAC presenta il bit di indirizzo privato/casuale);
- individuare errori di configurazione o disallineamenti (stesso MAC con IP diverso, stesso IP su MAC diverso);
- segnalare dispositivi marcati *"Non più utilizzato"* che risultano ancora connessi al router;
- elencare dispositivi censiti come *"Attivi"* ma non rilevati in quel momento dal router.

Decisioni approvate per il sottoprogetto:
- **Acquisizione dati dal router (Scelta A – Alternativa A3 + evoluzione API):** prima versione combinata che supporta sia il caricamento di dati esportati/copiati dal pannello web del router sia una scansione locale automatica da PC Windows 11. L'architettura sarà progettata in modo modulare per consentire, in uno sviluppo successivo, l'aggiunta di un modulo di **collegamento diretto automatico alle API del router** così da automatizzare l'intero controllo.
- **Collocazione e privacy (Scelta B – Alternativa B1):** sottocartella dedicata `verifica-router/` dentro `d:\Progetto Wifi`, completamente separata dal codice della PWA, esclusa dalla pubblicazione su GitHub Pages e soggetta al divieto assoluto di pubblicare dati personali, file di rete/router, backup o credenziali.
- **Tempistica nel piano (Scelta C – Alternativa C1):** inserito come **Fase 8**, da pianificare in dettaglio e sviluppare dopo il completamento del prototipo dell'archivio e del formato JSON stabile della PWA.

## 4. Flusso operativo previsto

1. L'utente apre la PWA sul Pixel 7.
2. Fotografa la schermata informativa del dispositivo oppure seleziona un'immagine dalla galleria.
3. L'OCR locale estrae i testi.
4. L'app propone i valori riconosciuti nei campi appropriati.
5. L'app esegue controlli formali e confronta i dati con l'archivio.
6. L'utente verifica e corregge i dati.
7. L'app propone di creare una nuova scheda o aggiornare una scheda esistente.
8. Dopo conferma, i dati vengono salvati e lo storico viene aggiornato quando necessario.

## 5. Piano di lavoro complessivo

### Fase 1 – Analisi e progettazione

| Fase | Descrizione Componente | Stato | Data e Ora | Note di Avanzamento |
|---|---|---|---|---|
| 1.1 | Progettazione della scheda dispositivo | **Completato e approvato** | 08/12/2026 09:03 | Scheda in 5 gruppi (A–E), adeguata rimozione archiviazione foto (Opzione A) |
| 1.2 | Regole di identificazione univoca | **Completato e approvato** | 08/12/2026 09:03 | UUID + `DEV-xxxxxx` non riutilizzabile; 9 regole confronto MAC/IP |
| 1.3 | Struttura dell'archivio locale | **Completato e approvato** | 08/12/2026 09:29 | IndexedDB a 4 cassetti (`connessioni` separato), foto temporanee (Opzione A), JSON unico + CSV |
| 1.4 | Schermate e navigazione della PWA | **Completato e approvato** | 08/12/2026 10:08 | Stile *Ricette* Material You (1A), vista tabella opzionale su PC (2A), PIN locale opzionale (3A) |
| 1.5 | Esportazione, importazione e ripristino | **Completato e approvato** | 08/12/2026 10:08 | JSON unico + CSV Excel (1A), integrità SHA-256, Sostituisci/Unisci (2A), riepilogo + log `.txt` facoltativo (3A) |

### Fase 2 – Prototipo dell'archivio

**Stato:** **Completata e approvata (`08/12/2026 11:17`).**

Attività completate nel prototipo (React + TypeScript + Vite, Material You chiaro/scuro):
- configurazione privacy (`.gitignore`, `GEMINI.md`, appunti rete locale esclusi in `local_references/note_rete_locale.md`);
- inserimento manuale guidato e validato (MAC normalizzato, rilevazione probabile MAC casuale, avvisi conflitti IP/MAC non bloccanti, nessuna password Wi-Fi);
- visualizzazione delle schede in formato Card (Pixel 7) e Tabella (PC Windows 11);
- modifica, cambio stato ("Non più utilizzato"), storico automatico delle variazioni e cancellazione con conferma (codici `DEV-xxxxxx` permanenti e mai riutilizzati);
- ricerca istantanea e filtri per stato e categoria;
- persistenza dei dati in IndexedDB (`wifi_census_db` a 4 cassetti) con richiesta di archiviazione persistente;
- verifica automatica completa (`typecheck`, `eslint`, 11 test Vitest unitari/componenti, `build`).

### Fase 3 – Acquisizione delle fotografie

**Stato:** **Completata e approvata (`08/12/2026 11:26`).**

Attività completate nella Fase 3 (Opzione A – solo memoria temporanea, zero dipendenze esterne):
- modulo di sessione temporanea (`src/domain/photoSession.ts`) con validazione tipo/dimensione (`<= 20 MB`), `URL.createObjectURL` e revoca immediata `URL.revokeObjectURL` al salvataggio, rimozione o annullamento;
- acquisizione tramite fotocamera (`capture="environment"` su Pixel 7) e scelta dalla galleria da onboarding, pulsante `+ Nuovo censimento` e dettaglio dispositivo (*Aggiorna con fotografia*);
- anteprima chiara `object-fit: contain`, rotazione a passi di 90° e modale di ingrandimento dedicata (`1×`, `1,5×`, `2×`) per facilitare la lettura dei dati;
- tracciamento automatico del metodo di rilevazione (`Fotografia` vs `Manuale`) in scheda e storico senza salvare immagini in IndexedDB;
- verifica automatica completa (`typecheck`, `eslint`, 18 test Vitest su 4 file, `build`).

### Fase 4 – Riconoscimento OCR locale

**Stato:** **Completata e approvata (`08/12/2026 12:12`).**

Attività completate nella Fase 4 (100% locale nel browser, zero servizi esterni a pagamento):
- adozione di `tesseract.js` (`7.0.0`) caricato dinamicamente su richiesta con modelli `ita+eng`, avanzamento in italiano, doppio passaggio automatico (`PSM.AUTO` / `PSM.SPARSE_TEXT` con polarità alternata quando necessario) e cache locale dopo il primo scaricamento;
- pre-elaborazione immagine (`src/domain/ocrPreprocessor.ts`): ingrandimento fino a 1200 px (max 2000 px), margine bianco di 32 px, rotazione utente e normalizzazione istogramma a percentili + gamma per portare a bianco puro anche sfondi scuri o colorati;
- parser intelligente (`src/domain/ocrParser.ts`): estrazione su layout singolo e multi-riga di MAC (priorità rispetto a BSSID, recupero separatore `:` mancante, rilevazione tipo MAC), IPv4 (esclusione automatica di Subnet Mask, Gateway e DNS), SSID (incluso fallback da intestazione schermata), banda (`2,4 GHz` / `5 GHz`), canale Wi-Fi, modalità IPv4, segnale e stato connessione, ignorando sempre qualsiasi riga di password/chiavi;
- gestione esplicita dei valori dubbi (correzione controllata caratteri ambigui `O/0`, `I/1`, `S/5`, segnalazione visiva *"Da verificare (OCR)"*, nessun salvataggio automatico senza conferma utente);
- test su schermate simulate di dispositivi differenti (`tests/unit/ocrParser.test.ts`), flusso UI (`tests/components/AppFlow.test.tsx`) e verifica su fotografia reale dell'utente: 25 test Vitest su 5 file verdi, `typecheck`, `lint` e `build` superati.

### Fase 5 – Controlli e aggiornamento dell'archivio

**Stato:** **Completata e approvata (`08/12/2026 14:01`).**

Attività completate nella Fase 5:
- **Validazione avanzata (`src/domain/validators.ts`):** blocco dei MAC riservati/broadcast (`00:00:00:00:00:00`, `FF:FF:FF:FF:FF:FF`), avvisi non bloccanti per IPv4 anomali (subnet mask, loopback, link-local, `.0`/`.255`), verifica coerenza banda ↔ canale Wi-Fi con suggerimento rapido di impostazione banda e avviso guidato per censimento provvisorio senza MAC (Regola 5);
- **Motore di confronto sulle 10 regole (`src/domain/archiveMatcher.ts`):** implementazione completa delle Regole 1–10 (aggiornamento scheda su MAC esistente con anteprima *Prima → Dopo* senza duplicati né sovrascrittura di campi anagrafici esistenti, rilevazione conflitto IPv4 su MAC diverso, MAC associato a più schede, corrispondenze suggerite per MAC privati/casuali con conferma esplicita, sostituzione guidata dispositivo, rilevazione ritorno di dispositivo dismesso senza falsi conflitti IPv4 dai dismessi, cambio banda/canale) e calcolo globale della salute archivio (`computeArchiveHealth`);
- **Storico automatico e gestione dismessi (`src/domain/storage.ts`, `src/hooks/useWifiArchive.ts`):** tracciamento nello storico di `mac_type_change`, `ip_mode_change` e `periodic_check` (conferma senza variazioni), sostituzione guidata `replaceDevice` con nuovo codice `DEV-xxxxxx` e dismissione della scheda precedente, dismissione con nota opzionale e riattivazione (`reactivateDevice`);
- **Interfaccia guidata (`MatchResolutionPanel.tsx`, `DeviceFormDialog.tsx`, `DeviceDetailDialog.tsx`, `App.tsx`, `global.css`):** pannello interattivo di risoluzione conflitti/duplicati e corrispondenze suggerite con spunta di conferma consapevole sui casi a rischio, riquadro inline per motivazione di dismissione e pulsante *Riattiva dispositivo*, valori di stato leggibili in italiano nello storico e banner *Controllo archivio* in Home con filtro rapido per le anomalie;
- **Verifica automatica completa:** `typecheck`, `eslint`, 40 test Vitest su 6 file (incluso `tests/unit/archiveMatcher.test.ts`) e `build` di produzione superati.

### Fase 6 – Utilizzo su smartphone e PC

**Stato:** **Completata e approvata (`08/12/2026 16:07`).**

Attività completate nella Fase 6 (Opzione A approvata):
- **Configurazione PWA installabile (`public/manifest.webmanifest`, `public/icon.svg`, `public/icons/*.png`, `index.html`, `vite.config.ts`):** manifest italiano `standalone` con icone `192×192`, `512×512` e `maskable` per Android/Pixel 7, percorsi relativi `base: './'` compatibili sia in locale sia su GitHub Pages;
- **Service Worker offline (`public/sw.js`):** cache locale della shell applicativa e degli asset compilati, supporto aggiornamenti controllati (`SKIP_WAITING`) e caching automatico delle risorse OCR dopo il primo scaricamento;
- **Adattamento Pixel 7 ↔ Windows 11 e controlli UI (`src/domain/pwa.ts`, `src/hooks/usePwa.ts`, `Header.tsx`, `ArchiveInfoDialog.tsx`, `App.tsx`, `global.css`):** vista iniziale adattiva (*Card* su Pixel 7, *Tabella* su schermi desktop ≥ 1280 px con preferenza salvata), indicatore *Offline*, banner aggiornamento app e pulsante guidato *Installa app*;
- **Pubblicazione su GitHub Pages (`.github/workflows/deploy-pages.yml`):** repository pubblico `https://github.com/YanoFred/censimento-wifi-pwa.git` online su `https://yanofred.github.io/censimento-wifi-pwa/` con workflow automatico (solo `dist/`), potenziamento OCR locale su schermi scuri a 2 colonne e collaudo dal vivo sul Pixel 7 con salvataggio del 1° dispositivo.

### Fase 7 – Backup, sicurezza e collaudo

**Stato:** **Sviluppo completato e verificato (`08/12/2026 16:15`), in attesa di prova manuale e approvazione utente.**

Attività completate nella Fase 7 (Fasi 1.4 e 1.5 di `PIANO_PROGETTO_WIFI.md`):
- **Sicurezza e PIN locale opzionale (`src/domain/security.ts`, `PinLockScreen.tsx`, `ArchiveInfoDialog.tsx`):** calcolo SHA-256 (Web Crypto API con fallback puro FIPS 180-4), PIN opzionale 4–6 cifre salvato esclusivamente come hash salato (`v1:<salt>:<sha256>`) e mai esportato nei backup, attivazione/modifica/disattivazione, blocco immediato e schermata di sblocco;
- **Backup JSON completo con integrità SHA-256 (`src/domain/backup.ts`, `storage.ts`, `useWifiArchive.ts`):** esportazione `wifi_backup_AAAA-MM-GG.json` dei 4 cassetti senza fotografie né password Wi-Fi, aggiornamento timestamp ultimo backup, e **4 controlli automatici bloccanti** in importazione (JSON valido, schema v1 compatibile, coerenza dei collegamenti interni tra i 4 cassetti + assenza immagini, verifica esatta checksum SHA-256);
- **Ripristino integrale e unione senza duplicati (`ImportBackupDialog.tsx`, `OnboardingView.tsx`, `storage.ts`):** scelta esplicita tra *Unisci e aggiorna senza duplicati* (confronto tramite UUID permanente e `updatedAt`, unione storico e allineamento contatore `DEV-xxxxxx` al massimo) e *Sostituisci tutto (Ripristino integrale)* con copia temporanea in memoria, resoconto finale e pulsante facoltativo **Scarica resoconto (.txt)**; pulsante **Importa backup JSON** disponibile anche nella schermata di Benvenuto;
- **Esportazione CSV per Excel (`buildCsvExport`):** file `wifi_elenco_AAAA-MM-GG.csv` in UTF-8 con BOM e separatore `;` senza alcuna colonna password;
- **Verifica automatica completa:** `typecheck`, `eslint`, **54 test Vitest su 9 file** (inclusi `tests/unit/security.test.ts`, `tests/unit/backup.test.ts` e flussi UI PIN + backup in `AppFlow.test.tsx`) e `build` produzione (`v0.7.0`) superati.

### Fase 8 – Sottoprogetto Verifica Archivio ↔ Router (PC Windows 11)

Da pianificare e sviluppare dopo il consolidamento del prototipo archivio/JSON (Scelta C1), nella sottocartella separata `verifica-router/` (Scelta B1, esclusa da GitHub Pages):
- lettura in sola lettura del backup JSON della PWA con verifica integrità;
- acquisizione dati router combinata: importazione/copia da pannello router + scansione locale Windows 11 (Alternativa A3);
- motore di confronto e report anomalie (connessioni non censite, rilevamento probabili MAC privati/casuali, disallineamenti IP/MAC, apparati dismessi ancora connessi);
- struttura modulare predisposta per sviluppo successivo con collegamento diretto automatico alle API del router;
- verifica rigorosa `.gitignore` e assenza totale di dati personali o credenziali pubblicati.

## 6. Criteri di accettazione del progetto

La versione utilizzabile dovrà superare almeno questi test:

- riconoscere dalla fotografia SSID, IP e MAC quando leggibili;
- segnalare caratteri ambigui e valori dubbi;
- non salvare automaticamente dati OCR non verificati;
- riconoscere una scheda già censita;
- aggiornare l'IP senza perdere lo storico;
- segnalare IP in conflitto e MAC duplicati;
- consentire il censimento manuale quando il MAC non è visibile;
- conservare i dati dopo la chiusura e riapertura dell'app;
- esportare e ripristinare l'archivio;
- trasferire i dati tra Pixel 7 e PC Windows 11;
- non richiedere servizi OCR a pagamento o un database cloud.

La qualità del riconoscimento del MAC address e l'affidabilità di esportazione/ripristino sono aspetti particolarmente importanti.

## 7. Vincoli di metodo e sviluppo

- Procedere per fasi e un micro-obiettivo alla volta.
- Non passare al micro-obiettivo successivo senza aver prima sottoposto quello corrente all'approvazione dell'utente.
- Non scrivere codice durante le fasi di analisi e progettazione.
- Usare un linguaggio chiaro, spiegando i termini tecnici.
- Non introdurre servizi a pagamento o dipendenze cloud senza una nuova approvazione esplicita.
- Mantenere le decisioni già approvate, modificandole soltanto su richiesta.
- Al termine di ogni sessione aggiornare questo documento, indicando decisioni, stato di avanzamento e attività ancora da svolgere.

## 8. Ultime operazioni recenti

- `M-10` (`08/12/2026 16:15`): Aggiornamento `PIANO_PROGETTO_WIFI.md` (v1.9) e `Registro_Operazioni.md` al termine dello sviluppo e verifica Fase 7.
- `F7-05` (`08/12/2026 16:15`): Aggiunta test `security.test.ts`, `backup.test.ts` e flussi PIN/importazione in `AppFlow.test.tsx`; verifica completa (`typecheck`, `eslint`, 54 test Vitest su 9 file verdi, `build` produzione `0.7.0`).
- `F7-04` (`08/12/2026 16:13`): Realizzazione UI Fase 7 (`PinLockScreen.tsx`, `ImportBackupDialog.tsx`, aggiornamento `ArchiveInfoDialog.tsx`, `OnboardingView.tsx`, `App.tsx`, `global.css`) e correzione reset riepilogo in `ImportBackupDialog.tsx`.
- `F7-03` (`08/12/2026 16:09`): Implementazione `exportRawArchive`, `importArchiveReplace`, `importArchiveMerge`, `recordLastBackupTimestamp`, `updateLocalPinHash` in `storage.ts` e `useWifiArchive.ts`.
- `F7-02` (`08/12/2026 16:08`): Implementazione `src/domain/backup.ts` (export JSON con SHA-256, 4 controlli bloccanti, export CSV Excel UTF-8 BOM `;`, resoconto `.txt`).

Per la cronologia completa vedere [Registro_Operazioni.md](Registro_Operazioni.md).

---

