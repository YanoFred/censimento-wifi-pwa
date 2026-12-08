import type { DeviceCategory } from '../domain/types';

const CATEGORY_COLORS: Record<DeviceCategory, { bg: string; fg: string }> = {
  pc: { bg: '#dbeafe', fg: '#1e40af' },
  tv: { bg: '#fce7f3', fg: '#9d174d' },
  smartphone: { bg: '#ccfbf1', fg: '#115e59' },
  camera: { bg: '#fef3c7', fg: '#92400e' },
  printer: { bg: '#ede9fe', fg: '#5b21b6' },
  router: { bg: '#dcfce7', fg: '#166534' },
  iot: { bg: '#ffedd5', fg: '#9a3412' },
  pv: { bg: '#fef9c3', fg: '#854d0e' },
  smart_plug: { bg: '#d1fae5', fg: '#065f46' },
  thermostat: { bg: '#fee2e2', fg: '#991b1b' },
  firestick: { bg: '#e0e7ff', fg: '#3730a3' },
  oven: { bg: '#fed7aa', fg: '#9a3412' },
  air_conditioner: { bg: '#e0f2fe', fg: '#075985' },
  other: { bg: '#e5e7eb', fg: '#374151' },
};

function CategorySvg({ category }: { category: DeviceCategory }) {
  switch (category) {
    case 'pc':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'tv':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="5" width="20" height="13" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M7 21h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'smartphone':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="7" y="2.5" width="10" height="19" rx="2" stroke="currentColor" strokeWidth="2" />
          <circle cx="12" cy="18" r="1" fill="currentColor" />
        </svg>
      );
    case 'camera':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 8h3l2-2.5h6L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle cx="12" cy="13.5" r="3" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case 'printer':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 9V3h12v6" stroke="currentColor" strokeWidth="2" />
          <rect x="3" y="9" width="18" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M7 14h10v7H7z" stroke="currentColor" strokeWidth="2" fill="none" />
        </svg>
      );
    case 'router':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="13" width="18" height="7" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M7 13V6M17 13V8M7 16.5h.01M11 16.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'iot':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
          <path
            d="M8.5 8.5a5 5 0 0 1 7 0M5.5 5.5a9.5 9.5 0 0 1 13 0M8.5 15.5a5 5 0 0 0 7 0"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'pv':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 10h14l2 9H3l2-9Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 10v9M7.5 14.5h9M12 3v3M6.5 5l1.5 1.5M17.5 5 16 6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'smart_plug':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0V8ZM12 17v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'thermostat':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="17" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'firestick':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="6" y="4" width="12" height="14" rx="2.5" stroke="currentColor" strokeWidth="2" />
          <path d="M10 18v3h4v-3M10.5 8.5l4 2.5-4 2.5v-5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case 'oven':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M3 9h18M8 6.5h.01M12 6.5h.01M16 6.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <rect x="7" y="12" width="10" height="5" rx="1" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'air_conditioner':
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="5" width="20" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M6 10h12M7 16c0 1.5-1 2.5-1 3.5M12 16c0 1.5 0 2.5 0 3.5M17 16c0 1.5 1 2.5 1 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'other':
    default:
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="2" />
          <path d="M9 12h6M12 9v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function CategoryIcon({ category }: { category: DeviceCategory }) {
  const palette = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.other;
  return (
    <span
      className="category-badge"
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      aria-hidden="true"
    >
      <CategorySvg category={category} />
    </span>
  );
}
