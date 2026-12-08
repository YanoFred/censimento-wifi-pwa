interface OnboardingViewProps {
  onStartWithPhoto: () => void;
  onAddFirstDeviceManual: () => void;
  onImportBackup?: () => void;
}

export function OnboardingView({
  onStartWithPhoto,
  onAddFirstDeviceManual,
  onImportBackup,
}: OnboardingViewProps) {
  return (
    <section className="onboarding-card" aria-labelledby="onboarding-title">
      <h2 id="onboarding-title">Benvenuto nell’archivio locale Wi-Fi</h2>
      <p>
        Qui puoi tenere ordinati i dispositivi della tua rete domestica con
        codice permanente (<span className="mono">DEV-000001</span>), IPv4, MAC,
        SSID, banda, canale e storico delle variazioni.
      </p>
      <ul className="onboarding-points">
        <li>Tutti i dati restano salvati in locale nel browser (IndexedDB).</li>
        <li>
          Le fotografie servono solo in memoria temporanea per leggere i dati e
          non vengono salvate né inviate all’esterno (Opzione A).
        </li>
        <li>Non vengono mai memorizzate password Wi-Fi.</li>
      </ul>
      <div className="onboarding-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onStartWithPhoto}
        >
          Censisci da fotografia
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onAddFirstDeviceManual}
        >
          Inserisci manualmente
        </button>
        {onImportBackup ? (
          <button
            type="button"
            className="btn btn-tonal"
            onClick={onImportBackup}
          >
            Importa backup JSON
          </button>
        ) : null}
      </div>
    </section>
  );
}
