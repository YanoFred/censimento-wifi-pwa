import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  analyzeArchiveMatch,
  buildMergedUpdateInput,
} from '../domain/archiveMatcher';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  IP_MODE_LABELS,
  MAC_TYPE_LABELS,
  STATUS_LABELS,
  STATUS_OPTIONS,
  WIFI_BAND_LABELS,
  WIFI_BAND_OPTIONS,
} from '../domain/constants';
import {
  runLocalOcr,
  type OcrProgress,
  type OcrRunResult,
} from '../domain/ocrEngine';
import type { OcrFieldStatus } from '../domain/ocrParser';
import {
  revokeTemporaryPhoto,
  rotatePhotoAngle,
  type TemporaryPhoto,
} from '../domain/photoSession';
import type {
  DeviceCategory,
  DeviceFormInput,
  DeviceStatus,
  DeviceWithDetails,
  FormValidationErrors,
  IpMode,
  MacType,
  WifiBand,
} from '../domain/types';
import {
  getFormValidationWarnings,
  isLikelyRandomMac,
  isValidMac,
  normalizeMac,
  validateDeviceForm,
} from '../domain/validators';
import { MatchResolutionPanel } from './MatchResolutionPanel';
import { ModalDialog } from './ModalDialog';
import { PhotoCapturePanel } from './PhotoCapturePanel';
import { PhotoZoomDialog } from './PhotoZoomDialog';

interface DeviceFormDialogProps {
  open: boolean;
  editingItem: DeviceWithDetails | null;
  existingItems: DeviceWithDetails[];
  initialPhoto?: TemporaryPhoto | null;
  onClose: () => void;
  onSubmit: (input: DeviceFormInput) => Promise<void>;
  onUpdateExisting?: (
    targetItem: DeviceWithDetails,
    mergedInput: DeviceFormInput,
  ) => Promise<void>;
  onReplaceDevice?: (
    oldItem: DeviceWithDetails,
    newInput: DeviceFormInput,
  ) => Promise<void>;
}

function buildInitialState(editingItem: DeviceWithDetails | null): DeviceFormInput {
  if (!editingItem) {
    return {
      name: '',
      category: 'other',
      brand: '',
      model: '',
      location: '',
      notes: '',
      status: 'active',
      macAddress: '',
      macType: 'unknown',
      ipAddress: '',
      ssid: '',
      ipMode: 'dhcp',
      wifiBand: 'unknown',
      wifiChannel: '',
      connectionStatus: '',
      signalStrength: '',
      changeNote: '',
    };
  }

  const { device, connection } = editingItem;
  return {
    name: device.name,
    category: device.category,
    brand: device.brand,
    model: device.model,
    location: device.location,
    notes: device.notes,
    status: device.status,
    macAddress: connection?.macAddress ?? '',
    macType: connection?.macType ?? 'unknown',
    ipAddress: connection?.ipAddress ?? '',
    ssid: connection?.ssid ?? '',
    ipMode: connection?.ipMode ?? 'dhcp',
    wifiBand: connection?.wifiBand ?? 'unknown',
    wifiChannel: connection?.wifiChannel ?? '',
    connectionStatus: connection?.connectionStatus ?? '',
    signalStrength: connection?.signalStrength ?? '',
    changeNote: '',
  };
}

export function DeviceFormDialog({
  open,
  editingItem,
  existingItems,
  initialPhoto = null,
  onClose,
  onSubmit,
  onUpdateExisting,
  onReplaceDevice,
}: DeviceFormDialogProps) {
  const [form, setForm] = useState<DeviceFormInput>(() =>
    buildInitialState(editingItem),
  );
  const [activePhoto, setActivePhoto] = useState<TemporaryPhoto | null>(null);
  const activePhotoRef = useRef<TemporaryPhoto | null>(null);
  activePhotoRef.current = activePhoto;

  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<OcrProgress | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrRunResult | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [doubtfulFields, setDoubtfulFields] = useState<Record<string, boolean>>({});

  const [zoomOpen, setZoomOpen] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [conflictConfirmed, setConflictConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nameHintId = useId();
  const nameErrId = useId();
  const macHintId = useId();
  const macErrId = useId();
  const ipHintId = useId();
  const ipErrId = useId();
  const channelHintId = useId();
  const channelErrId = useId();
  const ssidHintId = useId();

  const resetOcrState = () => {
    setOcrBusy(false);
    setOcrProgress(null);
    setOcrResult(null);
    setOcrError(null);
    setDoubtfulFields({});
  };

  useEffect(() => {
    if (open) {
      setForm(buildInitialState(editingItem));
      setTouched({});
      setSubmitAttempted(false);
      setConflictConfirmed(false);
      setSubmitError(null);
      setSaving(false);
      setZoomOpen(false);
      resetOcrState();
      if (activePhotoRef.current && activePhotoRef.current !== initialPhoto) {
        revokeTemporaryPhoto(activePhotoRef.current);
      }
      setActivePhoto(initialPhoto);
    } else if (activePhotoRef.current) {
      revokeTemporaryPhoto(activePhotoRef.current);
      setActivePhoto(null);
      setZoomOpen(false);
      resetOcrState();
    }
  }, [open, editingItem, initialPhoto]);

  useEffect(() => {
    return () => {
      if (activePhotoRef.current) {
        revokeTemporaryPhoto(activePhotoRef.current);
      }
    };
  }, []);

  const handleSelectPhoto = (nextPhoto: TemporaryPhoto) => {
    if (activePhotoRef.current && activePhotoRef.current !== nextPhoto) {
      revokeTemporaryPhoto(activePhotoRef.current);
    }
    setActivePhoto(nextPhoto);
    resetOcrState();
  };

  const handleRemovePhoto = () => {
    revokeTemporaryPhoto(activePhotoRef.current);
    setActivePhoto(null);
    setZoomOpen(false);
    resetOcrState();
  };

  const handleRotatePhoto = (delta: 90 | -90) => {
    setActivePhoto((prev) =>
      prev ? { ...prev, rotation: rotatePhotoAngle(prev.rotation, delta) } : null,
    );
  };

  const clearDoubtful = (fieldKey: string) => {
    setDoubtfulFields((prev) => {
      if (!prev[fieldKey]) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
  };

  const handleRunOcr = async () => {
    const currentPhoto = activePhotoRef.current;
    if (!currentPhoto || ocrBusy) return;

    setOcrBusy(true);
    setOcrError(null);
    setOcrProgress({
      phase: 'preparing',
      percent: 5,
      message: 'Avvio riconoscimento OCR locale…',
    });

    try {
      const result = await runLocalOcr(currentPhoto, (progress) => {
        setOcrProgress(progress);
      });
      setOcrResult(result);

      const ext = result.extraction;
      const isDoubt = (status: OcrFieldStatus) => status === 'doubtful';

      setForm((prev) => ({
        ...prev,
        macAddress:
          ext.macAddress.status !== 'missing'
            ? ext.macAddress.value
            : prev.macAddress,
        macType:
          ext.macType.status !== 'missing' ? ext.macType.value : prev.macType,
        ipAddress:
          ext.ipAddress.status !== 'missing'
            ? ext.ipAddress.value
            : prev.ipAddress,
        ipMode:
          ext.ipMode.status !== 'missing' ? ext.ipMode.value : prev.ipMode,
        ssid: ext.ssid.status !== 'missing' ? ext.ssid.value : prev.ssid,
        wifiBand:
          ext.wifiBand.status !== 'missing'
            ? ext.wifiBand.value
            : prev.wifiBand,
        wifiChannel:
          ext.wifiChannel.status !== 'missing'
            ? ext.wifiChannel.value
            : prev.wifiChannel,
        connectionStatus:
          ext.connectionStatus.status !== 'missing'
            ? ext.connectionStatus.value
            : prev.connectionStatus,
        signalStrength:
          ext.signalStrength.status !== 'missing'
            ? ext.signalStrength.value
            : prev.signalStrength,
      }));

      setDoubtfulFields({
        macAddress: isDoubt(ext.macAddress.status),
        ipAddress: isDoubt(ext.ipAddress.status),
        ssid: isDoubt(ext.ssid.status),
        wifiChannel: isDoubt(ext.wifiChannel.status),
      });
    } catch (err) {
      setOcrError(
        err instanceof Error
          ? err.message
          : 'Errore imprevisto durante il riconoscimento OCR locale.',
      );
    } finally {
      setOcrBusy(false);
    }
  };

  const errors: FormValidationErrors = validateDeviceForm(form);
  const showNameErr = Boolean((touched.name || submitAttempted) && errors.name);
  const showMacErr = Boolean(
    (touched.macAddress || submitAttempted) && errors.macAddress,
  );
  const showIpErr = Boolean(
    (touched.ipAddress || submitAttempted) && errors.ipAddress,
  );
  const showChannelErr = Boolean(
    (touched.wifiChannel || submitAttempted) && errors.wifiChannel,
  );

  const macValidAndRandom =
    form.macAddress.trim() !== '' &&
    isValidMac(form.macAddress) &&
    isLikelyRandomMac(form.macAddress);

  const warnings = useMemo(
    () =>
      getFormValidationWarnings({
        macAddress: form.macAddress,
        ipAddress: form.ipAddress,
        wifiBand: form.wifiBand,
        wifiChannel: form.wifiChannel,
      }),
    [form.macAddress, form.ipAddress, form.wifiBand, form.wifiChannel],
  );

  const analysis = useMemo(
    () => analyzeArchiveMatch(existingItems, form, editingItem),
    [existingItems, form, editingItem],
  );

  useEffect(() => {
    setConflictConfirmed(false);
  }, [analysis.kind, analysis.normalizedMac, analysis.cleanIp, open]);

  const handleMacBlur = () => {
    setTouched((prev) => ({ ...prev, macAddress: true }));
    if (isValidMac(form.macAddress)) {
      const normalized = normalizeMac(form.macAddress);
      setForm((prev) => ({
        ...prev,
        macAddress: normalized,
        macType:
          prev.macType === 'unknown' && normalized && isLikelyRandomMac(normalized)
            ? 'random'
            : prev.macType,
      }));
    }
  };

  const handleUpdateExistingTarget = async (
    targetItem: DeviceWithDetails,
    reactivateIfInactive: boolean,
  ) => {
    setSubmitError(null);
    if (errors.macAddress || errors.ipAddress || errors.wifiChannel) {
      setSubmitAttempted(true);
      return;
    }
    if (!onUpdateExisting) return;

    setSaving(true);
    try {
      const merged = buildMergedUpdateInput(
        targetItem,
        {
          ...form,
          detectionMethod: activePhoto ? 'photo' : 'manual',
        },
        { reactivateIfInactive },
      );
      await onUpdateExisting(targetItem, merged);
      revokeTemporaryPhoto(activePhotoRef.current);
      setActivePhoto(null);
      resetOcrState();
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Errore durante l’aggiornamento della scheda esistente.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReplaceOldDevice = async (oldItem: DeviceWithDetails) => {
    setSubmitAttempted(true);
    setSubmitError(null);
    if (
      errors.name ||
      errors.macAddress ||
      errors.ipAddress ||
      errors.wifiChannel
    ) {
      return;
    }
    if (!onReplaceDevice) return;

    setSaving(true);
    try {
      await onReplaceDevice(oldItem, {
        ...form,
        detectionMethod: activePhoto ? 'photo' : 'manual',
      });
      revokeTemporaryPhoto(activePhotoRef.current);
      setActivePhoto(null);
      resetOcrState();
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Errore durante la sostituzione del dispositivo.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setSubmitError(null);

    if (
      errors.name ||
      errors.macAddress ||
      errors.ipAddress ||
      errors.wifiChannel
    ) {
      return;
    }

    if (analysis.requiresExplicitConfirmation && !conflictConfirmed) {
      setSubmitError(
        'Conferma la casella di controllo archivio qui sopra oppure usa una delle azioni guidate proposte.',
      );
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        ...form,
        detectionMethod: activePhoto ? 'photo' : 'manual',
      });
      revokeTemporaryPhoto(activePhotoRef.current);
      setActivePhoto(null);
      resetOcrState();
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Errore durante il salvataggio della scheda.',
      );
    } finally {
      setSaving(false);
    }
  };

  const title = editingItem
    ? `Modifica ${editingItem.device.code}`
    : activePhoto
      ? 'Nuovo dispositivo (da fotografia)'
      : 'Nuovo dispositivo (inserimento manuale)';

  return (
    <>
      <ModalDialog
        open={open && !zoomOpen}
        title={title}
        onClose={() => {
          handleRemovePhoto();
          onClose();
        }}
        dismissible={!saving && !ocrBusy}
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="dialog-body">
            {submitError ? (
              <div className="alert-box alert-box--danger" role="alert">
                {submitError}
              </div>
            ) : null}

            <PhotoCapturePanel
              photo={activePhoto}
              ocrBusy={ocrBusy}
              ocrProgress={ocrProgress}
              ocrResult={ocrResult}
              ocrError={ocrError}
              onSelectPhoto={handleSelectPhoto}
              onRotate={handleRotatePhoto}
              onRemove={handleRemovePhoto}
              onOpenZoom={() => setZoomOpen(true)}
              onRunOcr={handleRunOcr}
            />

            <MatchResolutionPanel
              analysis={analysis}
              warnings={warnings}
              currentStatus={form.status}
              editingItem={editingItem}
              conflictConfirmed={conflictConfirmed}
              busy={saving || ocrBusy}
              onToggleConflictConfirmed={(next) => {
                setConflictConfirmed(next);
                if (next) setSubmitError(null);
              }}
              onApplySuggestedBand={(band) =>
                setForm((prev) => ({ ...prev, wifiBand: band }))
              }
              onSetStatusToVerify={() =>
                setForm((prev) => ({ ...prev, status: 'to_verify' }))
              }
              onUpdateExisting={(targetItem, reactivateIfInactive) => {
                void handleUpdateExistingTarget(targetItem, reactivateIfInactive);
              }}
              onReplaceDevice={(oldItem) => {
                void handleReplaceOldDevice(oldItem);
              }}
            />

            {/* Gruppo A: Identificazione e descrizione */}
            <section className="form-section" aria-label="Identificazione e descrizione">
              <h2 className="form-section-title">A. Identificazione e descrizione</h2>

              <div className="field">
                <label htmlFor="dev-name">Nome dispositivo *</label>
                <span id={nameHintId} className="field-hint">
                  Nome chiaro per riconoscerlo subito (es. TV Soggiorno, Stampante Studio).
                </span>
                <input
                  id="dev-name"
                  type="text"
                  className={`input-control ${showNameErr ? 'user-invalid-fallback' : ''}`}
                  required
                  autoFocus
                  value={form.name}
                  aria-invalid={showNameErr ? 'true' : 'false'}
                  aria-describedby={showNameErr ? `${nameHintId} ${nameErrId}` : nameHintId}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  onBlur={() => setTouched((p) => ({ ...p, name: true }))}
                />
                {showNameErr ? (
                  <div id={nameErrId} className="field-error">
                    {errors.name}
                  </div>
                ) : null}
              </div>

              <div className="form-grid form-grid--2col">
                <div className="field">
                  <label htmlFor="dev-category">Categoria</label>
                  <select
                    id="dev-category"
                    className="select-control"
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        category: e.target.value as DeviceCategory,
                      }))
                    }
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="dev-status">Stato dispositivo</label>
                  <select
                    id="dev-status"
                    className="select-control"
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        status: e.target.value as DeviceStatus,
                      }))
                    }
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid form-grid--2col">
                <div className="field">
                  <label htmlFor="dev-brand">Marca</label>
                  <input
                    id="dev-brand"
                    type="text"
                    className="input-control"
                    value={form.brand}
                    onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
                  />
                </div>

                <div className="field">
                  <label htmlFor="dev-model">Modello</label>
                  <input
                    id="dev-model"
                    type="text"
                    className="input-control"
                    value={form.model}
                    onChange={(e) => setForm((p) => ({ ...p, model: e.target.value }))}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="dev-location">Posizione fisica (stanza o zona)</label>
                <input
                  id="dev-location"
                  type="text"
                  className="input-control"
                  placeholder="Es. Soggiorno, Studio, Corridoio"
                  value={form.location}
                  onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                />
              </div>

              <div className="field">
                <label htmlFor="dev-notes">Note</label>
                <textarea
                  id="dev-notes"
                  className="textarea-control"
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </div>
            </section>

            {/* Gruppo B: Connessione di rete */}
            <section className="form-section" aria-label="Connessione di rete">
              <h2 className="form-section-title">B. Connessione di rete</h2>

              <div className="form-grid form-grid--2col">
                <div className="field">
                  <label htmlFor="dev-mac">
                    Indirizzo MAC{' '}
                    {doubtfulFields.macAddress ? (
                      <span className="status-pill status-pill--to_verify">
                        Da verificare (OCR)
                      </span>
                    ) : null}
                  </label>
                  <span id={macHintId} className="field-hint">
                    Es. AA:BB:CC:DD:EE:FF. Lascia vuoto se non visibile.
                  </span>
                  <input
                    id="dev-mac"
                    type="text"
                    className={`input-control mono ${showMacErr ? 'user-invalid-fallback' : ''} ${doubtfulFields.macAddress ? 'input-control--doubtful' : ''}`}
                    value={form.macAddress}
                    aria-invalid={showMacErr ? 'true' : 'false'}
                    aria-describedby={showMacErr ? `${macHintId} ${macErrId}` : macHintId}
                    onChange={(e) => {
                      clearDoubtful('macAddress');
                      setForm((p) => ({ ...p, macAddress: e.target.value }));
                    }}
                    onBlur={handleMacBlur}
                  />
                  {showMacErr ? (
                    <div id={macErrId} className="field-error">
                      {errors.macAddress}
                    </div>
                  ) : null}
                </div>

                <div className="field">
                  <label htmlFor="dev-mac-type">Tipo di MAC</label>
                  <span className="field-hint">
                    Smartphone e PC recenti possono usare un MAC privato/casuale.
                  </span>
                  <select
                    id="dev-mac-type"
                    className="select-control"
                    value={form.macType}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, macType: e.target.value as MacType }))
                    }
                  >
                    {(Object.keys(MAC_TYPE_LABELS) as MacType[]).map((mt) => (
                      <option key={mt} value={mt}>
                        {MAC_TYPE_LABELS[mt]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {macValidAndRandom ? (
                <div className="alert-box alert-box--info">
                  Nota tecnica: questo MAC ha il bit di indirizzo localmente
                  amministrato e potrebbe essere un <strong>MAC privato/casuale</strong>.
                </div>
              ) : null}

              <div className="form-grid form-grid--2col">
                <div className="field">
                  <label htmlFor="dev-ip">
                    Indirizzo IPv4{' '}
                    {doubtfulFields.ipAddress ? (
                      <span className="status-pill status-pill--to_verify">
                        Da verificare (OCR)
                      </span>
                    ) : null}
                  </label>
                  <span id={ipHintId} className="field-hint">
                    Es. 192.168.1.50 (facoltativo).
                  </span>
                  <input
                    id="dev-ip"
                    type="text"
                    inputMode="decimal"
                    className={`input-control mono ${showIpErr ? 'user-invalid-fallback' : ''} ${doubtfulFields.ipAddress ? 'input-control--doubtful' : ''}`}
                    value={form.ipAddress}
                    aria-invalid={showIpErr ? 'true' : 'false'}
                    aria-describedby={showIpErr ? `${ipHintId} ${ipErrId}` : ipHintId}
                    onChange={(e) => {
                      clearDoubtful('ipAddress');
                      setForm((p) => ({ ...p, ipAddress: e.target.value }));
                    }}
                    onBlur={() => setTouched((p) => ({ ...p, ipAddress: true }))}
                  />
                  {showIpErr ? (
                    <div id={ipErrId} className="field-error">
                      {errors.ipAddress}
                    </div>
                  ) : null}
                </div>

                <div className="field">
                  <label htmlFor="dev-ip-mode">Modalità IPv4</label>
                  <span className="field-hint">Assegnazione automatica o fissa.</span>
                  <select
                    id="dev-ip-mode"
                    className="select-control"
                    value={form.ipMode}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, ipMode: e.target.value as IpMode }))
                    }
                  >
                    {(Object.keys(IP_MODE_LABELS) as IpMode[]).map((mode) => (
                      <option key={mode} value={mode}>
                        {IP_MODE_LABELS[mode]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid form-grid--2col">
                <div className="field">
                  <label htmlFor="dev-wifi-band">Banda di rete</label>
                  <span className="field-hint">
                    2,4 GHz o 5 GHz. Cambiare banda aggiorna questa scheda senza duplicarla.
                  </span>
                  <select
                    id="dev-wifi-band"
                    className="select-control"
                    value={form.wifiBand}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        wifiBand: e.target.value as WifiBand,
                      }))
                    }
                  >
                    {WIFI_BAND_OPTIONS.map((band) => (
                      <option key={band} value={band}>
                        {WIFI_BAND_LABELS[band]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="dev-wifi-channel">
                    Canale Wi-Fi{' '}
                    {doubtfulFields.wifiChannel ? (
                      <span className="status-pill status-pill--to_verify">
                        Da verificare (OCR)
                      </span>
                    ) : null}
                  </label>
                  <span id={channelHintId} className="field-hint">
                    Es. 1–13 (2,4 GHz) o 36–165 (5 GHz). Facoltativo.
                  </span>
                  <input
                    id="dev-wifi-channel"
                    type="text"
                    inputMode="numeric"
                    className={`input-control mono ${showChannelErr ? 'user-invalid-fallback' : ''} ${doubtfulFields.wifiChannel ? 'input-control--doubtful' : ''}`}
                    value={form.wifiChannel}
                    aria-invalid={showChannelErr ? 'true' : 'false'}
                    aria-describedby={
                      showChannelErr
                        ? `${channelHintId} ${channelErrId}`
                        : channelHintId
                    }
                    onChange={(e) => {
                      clearDoubtful('wifiChannel');
                      setForm((p) => ({ ...p, wifiChannel: e.target.value }));
                    }}
                    onBlur={() =>
                      setTouched((p) => ({ ...p, wifiChannel: true }))
                    }
                  />
                  {showChannelErr ? (
                    <div id={channelErrId} className="field-error">
                      {errors.wifiChannel}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="field">
                <label htmlFor="dev-ssid">
                  Nome rete Wi-Fi (SSID){' '}
                  {doubtfulFields.ssid ? (
                    <span className="status-pill status-pill--to_verify">
                      Da verificare (OCR)
                    </span>
                  ) : null}
                </label>
                <span id={ssidHintId} className="field-hint">
                  Solo il nome della rete: per sicurezza non vengono mai salvate password Wi-Fi.
                </span>
                <input
                  id="dev-ssid"
                  type="text"
                  className={`input-control ${doubtfulFields.ssid ? 'input-control--doubtful' : ''}`}
                  aria-describedby={ssidHintId}
                  value={form.ssid}
                  onChange={(e) => {
                    clearDoubtful('ssid');
                    setForm((p) => ({ ...p, ssid: e.target.value }));
                  }}
                />
              </div>

              <div className="form-grid form-grid--2col">
                <div className="field">
                  <label htmlFor="dev-conn-status">Stato connessione (se noto)</label>
                  <input
                    id="dev-conn-status"
                    type="text"
                    className="input-control"
                    placeholder="Es. Connesso"
                    value={form.connectionStatus}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, connectionStatus: e.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="dev-signal">Intensità segnale (se nota)</label>
                  <input
                    id="dev-signal"
                    type="text"
                    className="input-control"
                    placeholder="Es. Ottimo / -54 dBm"
                    value={form.signalStrength}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, signalStrength: e.target.value }))
                    }
                  />
                </div>
              </div>
            </section>

            {editingItem ? (
              <div className="field">
                <label htmlFor="dev-change-note">Nota per lo storico (opzionale)</label>
                <input
                  id="dev-change-note"
                  type="text"
                  className="input-control"
                  placeholder="Es. IPv4 cambiato dopo riavvio router"
                  value={form.changeNote ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, changeNote: e.target.value }))
                  }
                />
              </div>
            ) : null}
          </div>

          <div className="dialog-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                handleRemovePhoto();
                onClose();
              }}
              disabled={saving || ocrBusy}
            >
              Annulla
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || ocrBusy}
            >
              {saving
                ? 'Salvataggio…'
                : editingItem
                  ? 'Salva modifiche'
                  : 'Salva dispositivo'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <PhotoZoomDialog
        open={open && zoomOpen}
        photo={activePhoto}
        onRotate={handleRotatePhoto}
        onClose={() => setZoomOpen(false)}
      />
    </>
  );
}
