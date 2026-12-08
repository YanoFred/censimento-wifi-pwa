interface HeaderProps {
  deviceCount: number;
  onOpenArchiveInfo: () => void;
}

export function Header({ deviceCount, onOpenArchiveInfo }: HeaderProps) {
  return (
    <header className="app-header">
      <div className="app-title-group">
        <h1 className="app-title">Censimento Wi-Fi</h1>
        <p className="app-subtitle">
          {deviceCount === 0
            ? 'Archivio locale vuoto'
            : deviceCount === 1
              ? '1 dispositivo censito in locale'
              : `${deviceCount} dispositivi censiti in locale`}
        </p>
      </div>

      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={onOpenArchiveInfo}
      >
        Archivio
      </button>
    </header>
  );
}
