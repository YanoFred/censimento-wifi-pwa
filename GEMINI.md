# Regole di Progetto – Censimento Wi-Fi Domestico

1. **Lingua:** interfaccia utente, spiegazioni e documentazione in **italiano**; codice, identificatori e nomi simboli in **inglese pulito**.
2. **Privacy e Sicurezza:**
   - **Zero dati reali** (indirizzi MAC/IP privati reali, nomi rete reali, modelli router dell'utente, file di backup, password) nel codice sorgente, nei test o nei commit Git.
   - **Mai memorizzare password Wi-Fi** o credenziali del router.
   - Le fotografie non vanno salvate nell'archivio IndexedDB né incluse nei backup (Opzione A).
3. **Architettura Dati (Fase 1.3):**
   - Archivio locale esclusivamente in **IndexedDB** (`wifi_census_db`) con i 4 cassetti (`dispositivi`, `connessioni`, `storico`, `impostazioni_archivio`).
   - I codici `DEV-xxxxxx` sono permanenti e `lastDeviceNumber` non viene mai decrementato.
4. **Tracciamento:** al termine di ogni intervento significativo aggiornare `PIANO_PROGETTO_WIFI.md` e appendere le operazioni svolte a `Registro_Operazioni.md` (append-only, timestamp reale di sistema `GG/MM/AAAA HH:mm`).
5. **Ambiente Windows:** su questa macchina usare sempre `npm.cmd` e `npx.cmd` invece di `npm` / `npx` (perché PowerShell blocca gli script `.ps1`).
6. **Verifica obbligatoria:** prima di dichiarare conclusa una fase di sviluppo, eseguire `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test` e `npm.cmd run build`.
