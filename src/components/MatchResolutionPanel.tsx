import type { ArchiveMatchAnalysis } from '../domain/archiveMatcher';
import { STATUS_LABELS, WIFI_BAND_LABELS } from '../domain/constants';
import type {
  DeviceStatus,
  DeviceWithDetails,
  FormValidationWarning,
  WifiBand,
} from '../domain/types';

interface MatchResolutionPanelProps {
  analysis: ArchiveMatchAnalysis;
  warnings: FormValidationWarning[];
  currentStatus: DeviceStatus;
  editingItem: DeviceWithDetails | null;
  conflictConfirmed: boolean;
  busy: boolean;
  onToggleConflictConfirmed: (confirmed: boolean) => void;
  onApplySuggestedBand: (band: WifiBand) => void;
  onSetStatusToVerify: () => void;
  onUpdateExisting: (
    targetItem: DeviceWithDetails,
    reactivateIfInactive: boolean,
  ) => void;
  onReplaceDevice: (oldItem: DeviceWithDetails) => void;
}

export function MatchResolutionPanel({
  analysis,
  warnings,
  currentStatus,
  editingItem,
  conflictConfirmed,
  busy,
  onToggleConflictConfirmed,
  onApplySuggestedBand,
  onSetStatusToVerify,
  onUpdateExisting,
  onReplaceDevice,
}: MatchResolutionPanelProps) {
  const showMatchPanel =
    !editingItem ||
    analysis.kind === 'existing_mac_single' ||
    analysis.kind === 'existing_mac_multiple' ||
    analysis.kind === 'ip_conflict_different_mac' ||
    analysis.kind === 'mac_changed_on_edit' ||
    analysis.inactiveIpMatches.length > 0;

  const panelClass =
    analysis.severity === 'danger'
      ? 'alert-box--danger'
      : analysis.severity === 'warn'
        ? 'alert-box--warn'
        : 'alert-box--info';

  return (
    <div className="match-panel" aria-live="polite">
      {warnings.map((warning) => {
        const boxClass =
          warning.code === 'band_channel_mismatch' ||
          warning.code === 'suspicious_ipv4'
            ? 'alert-box alert-box--warn'
            : 'alert-box alert-box--info';
        return (
          <div key={warning.code} className={boxClass} role="status">
            <span>{warning.message}</span>
            <div className="match-action-row">
              {warning.code === 'missing_mac' &&
              currentStatus !== 'to_verify' ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy}
                  onClick={onSetStatusToVerify}
                >
                  Imposta stato &quot;Da verificare&quot;
                </button>
              ) : null}
              {warning.suggestedBand ? (
                <button
                  type="button"
                  className="btn btn-tonal btn-sm"
                  disabled={busy}
                  onClick={() => onApplySuggestedBand(warning.suggestedBand!)}
                >
                  Imposta banda {WIFI_BAND_LABELS[warning.suggestedBand]}
                </button>
              ) : null}
            </div>
          </div>
        );
      })}

      {showMatchPanel ? (
        <section
          className={`alert-box ${panelClass}`}
          aria-label="Controllo archivio e regole di identificazione"
        >
          <div className="match-panel-head">
            <strong>{analysis.headline}</strong>
            {analysis.triggeredRules.length > 0 ? (
              <span className="device-code">
                {analysis.triggeredRules.map((r) => `R${r}`).join(' · ')}
              </span>
            ) : null}
          </div>

          <span>{analysis.explanation}</span>

          {analysis.kind === 'existing_mac_single' && analysis.matchedItem ? (
            <div className="match-candidate-card">
              <div className="match-candidate-head">
                <strong>
                  {analysis.matchedItem.device.code} –{' '}
                  {analysis.matchedItem.device.name}
                </strong>
                <span
                  className={`status-pill status-pill--${analysis.matchedItem.device.status}`}
                >
                  {STATUS_LABELS[analysis.matchedItem.device.status]}
                </span>
              </div>

              <div className="field-hint">
                IPv4 attuale:{' '}
                <span className="mono">
                  {analysis.matchedItem.connection?.ipAddress || 'assente'}
                </span>{' '}
                · Banda:{' '}
                {
                  WIFI_BAND_LABELS[
                    analysis.matchedItem.connection?.wifiBand ?? 'unknown'
                  ]
                }
                {analysis.matchedItem.connection?.wifiChannel
                  ? ` · Canale ${analysis.matchedItem.connection.wifiChannel}`
                  : ''}
              </div>

              {analysis.matchedDiffs.length > 0 ? (
                <ul className="match-diff-list">
                  {analysis.matchedDiffs.map((diff) => (
                    <li key={diff.field}>
                      <strong>{diff.label}:</strong>{' '}
                      <span className="mono">{diff.previousValue}</span> →{' '}
                      <span className="mono">{diff.newValue}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="field-hint">
                  Nessuna variazione di rete: verrà registrata una verifica
                  periodica mantenendo nome, stanza e note esistenti.
                </div>
              )}

              <div className="match-action-row">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    onUpdateExisting(
                      analysis.matchedItem!,
                      analysis.matchedItem!.device.status === 'inactive',
                    )
                  }
                >
                  {analysis.matchedItem.device.status === 'inactive'
                    ? `Riattiva e aggiorna ${analysis.matchedItem.device.code}`
                    : `Aggiorna scheda ${analysis.matchedItem.device.code}`}
                </button>
              </div>
            </div>
          ) : null}

          {analysis.kind === 'existing_mac_multiple' ? (
            <div className="match-candidates-stack">
              {analysis.duplicateMacItems.map((dup) => (
                <div key={dup.device.id} className="match-candidate-card">
                  <div className="match-candidate-head">
                    <strong>
                      {dup.device.code} – {dup.device.name}
                    </strong>
                    <span className={`status-pill status-pill--${dup.device.status}`}>
                      {STATUS_LABELS[dup.device.status]}
                    </span>
                  </div>
                  <div className="field-hint">
                    IPv4:{' '}
                    <span className="mono">
                      {dup.connection?.ipAddress || 'assente'}
                    </span>{' '}
                    · SSID: {dup.connection?.ssid || 'assente'}
                  </div>
                  <div className="match-action-row">
                    <button
                      type="button"
                      className="btn btn-tonal btn-sm"
                      disabled={busy}
                      onClick={() =>
                        onUpdateExisting(dup, dup.device.status === 'inactive')
                      }
                    >
                      Aggiorna {dup.device.code}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {analysis.kind === 'random_mac_suggestions' ? (
            <div className="match-candidates-stack">
              {analysis.suggestedMatches.map((cand) => (
                <div key={cand.item.device.id} className="match-candidate-card">
                  <div className="match-candidate-head">
                    <strong>
                      {cand.item.device.code} – {cand.item.device.name}
                    </strong>
                    <span
                      className={`status-pill status-pill--${cand.item.device.status}`}
                    >
                      {STATUS_LABELS[cand.item.device.status]}
                    </span>
                  </div>
                  <div className="field-hint">
                    Motivi: {cand.reasons.join(' • ')}
                  </div>
                  <div className="field-hint">
                    MAC salvato:{' '}
                    <span className="mono">
                      {cand.item.connection?.macAddress || 'assente'}
                    </span>{' '}
                    · IPv4:{' '}
                    <span className="mono">
                      {cand.item.connection?.ipAddress || 'assente'}
                    </span>
                  </div>
                  <div className="match-action-row">
                    <button
                      type="button"
                      className="btn btn-tonal btn-sm"
                      disabled={busy}
                      onClick={() =>
                        onUpdateExisting(
                          cand.item,
                          cand.item.device.status === 'inactive',
                        )
                      }
                    >
                      Collega e aggiorna {cand.item.device.code}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {analysis.ipConflictItems.length > 0 ? (
            <div className="match-candidates-stack">
              {analysis.ipConflictItems.map((conflict) => (
                <div key={conflict.device.id} className="match-candidate-card">
                  <div className="match-candidate-head">
                    <strong>
                      Conflitto IPv4 con {conflict.device.code} –{' '}
                      {conflict.device.name}
                    </strong>
                    <span
                      className={`status-pill status-pill--${conflict.device.status}`}
                    >
                      {STATUS_LABELS[conflict.device.status]}
                    </span>
                  </div>
                  <div className="field-hint">
                    MAC registrato:{' '}
                    <span className="mono">
                      {conflict.connection?.macAddress || 'assente'}
                    </span>{' '}
                    · IPv4:{' '}
                    <span className="mono">
                      {conflict.connection?.ipAddress || 'assente'}
                    </span>
                  </div>
                  {!editingItem && analysis.kind === 'ip_conflict_different_mac' ? (
                    <div className="match-action-row">
                      <button
                        type="button"
                        className="btn btn-tonal btn-sm"
                        disabled={busy}
                        onClick={() => onReplaceDevice(conflict)}
                      >
                        Sostituisce {conflict.device.code}: crea nuova scheda e
                        dismetti la precedente
                      </button>
                      {currentStatus !== 'to_verify' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy}
                          onClick={onSetStatusToVerify}
                        >
                          Imposta stato &quot;Da verificare&quot;
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {analysis.kind === 'mac_changed_on_edit' && editingItem ? (
            <div className="match-action-row">
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                disabled={busy}
                onClick={() => onReplaceDevice(editingItem)}
              >
                È un dispositivo sostituito: crea nuova scheda e dismetti{' '}
                {editingItem.device.code}
              </button>
            </div>
          ) : null}

          {analysis.inactiveIpMatches.length > 0 ? (
            <div className="field-hint">
              Nota (Regola 9): l&apos;IPv4{' '}
              <span className="mono">{analysis.cleanIp}</span> era associato in
              passato a{' '}
              {analysis.inactiveIpMatches
                .map((item) => `${item.device.code} (${item.device.name})`)
                .join(', ')}
              , ora segnato &quot;Non più utilizzato&quot; (nessun conflitto).
            </div>
          ) : null}

          {analysis.requiresExplicitConfirmation ? (
            <label className="match-confirm-row">
              <input
                type="checkbox"
                checked={conflictConfirmed}
                disabled={busy}
                onChange={(e) => onToggleConflictConfirmed(e.target.checked)}
              />
              <span>{analysis.confirmationLabel}</span>
            </label>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
