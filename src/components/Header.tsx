interface HeaderProps {
  deviceCount: number;
  isOnline?: boolean;
  canInstall?: boolean;
  isInstalled?: boolean;
  onInstallClick?: () => void;
  onOpenArchiveInfo: () => void;
}

export function Header({
  deviceCount,
  isOnline = true,
  canInstall = false,
  isInstalled = false,
  onInstallClick,
  onOpenArchiveInfo,
}: HeaderProps) {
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

      <div className="header-actions">
        {!isOnline ? (
          <span className="status-pill status-pill--to_verify offline-pill">
            Offline
          </span>
        ) : null}
        {canInstall && !isInstalled && onInstallClick ? (
          <button
            type="button"
            className="btn btn-tonal btn-sm"
            onClick={onInstallClick}
          >
            Installa app
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onOpenArchiveInfo}
        >
          Archivio
        </button>
      </div>
    </header>
  );
}
