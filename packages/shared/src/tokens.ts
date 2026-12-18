export const colors = {
  light: {
    canvas: '#F6F8F9',
    surface: '#FFFFFF',
    tealTint: '#E6F1F2',
    ink: '#1B2430',
    inkMuted: '#475569',
    brandTeal: '#0B5D66',
    brandTealHover: '#084850',
    onBrand: '#FFFFFF',
    line: '#6E7C85',
    lineControl: '#75868C',
    aiAccent: '#A21CAF',
    aiTint: '#FAE8FF',
    danger: '#B91C1C',
    dangerTint: '#FEF2F2',
    warning: '#92400E',
    warningTint: '#FEF3C7',
    success: '#166534',
    successTint: '#F0FDF4',
  },
  dark: {
    canvas: '#0F141B',
    surface: '#18202A',
    surfaceElevated: '#202B38',
    tealTint: '#133238',
    ink: '#F1F5F9',
    inkMuted: '#A3B1C2',
    brandTeal: '#4CC3D0',
    brandTealHover: '#6DD0DB',
    onBrand: '#0F141B',
    line: '#6E7F92',
    lineControl: '#6D7F94',
    aiAccent: '#E879F9',
    aiTint: '#3B1242',
    danger: '#F87171',
    dangerTint: '#3A171B',
    warning: '#FBBF24',
    warningTint: '#332409',
    success: '#4ADE80',
    successTint: '#10301D',
  },
} as const;

export const stageTokens = {
  draft: {
    color: '#475569',
    bg: '#F1F5F9',
    darkColor: '#CBD5E1',
    darkBg: '#1E293B',
    icon: 'FileEdit',
  },
  booked: {
    color: '#1D4ED8',
    bg: '#EFF6FF',
    darkColor: '#93C5FD',
    darkBg: '#172554',
    icon: 'CalendarCheck',
  },
  assigned: {
    color: '#4338CA',
    bg: '#EEF2FF',
    darkColor: '#A5B4FC',
    darkBg: '#1E1B4B',
    icon: 'UserCheck',
  },
  en_route: {
    color: '#92400E',
    bg: '#FEF3C7',
    darkColor: '#FCD34D',
    darkBg: '#451A03',
    icon: 'Navigation',
  },
  in_progress: {
    color: '#0E7490',
    bg: '#ECFEFF',
    darkColor: '#67E8F9',
    darkBg: '#083344',
    icon: 'Wrench',
  },
  done: {
    color: '#166534',
    bg: '#F0FDF4',
    darkColor: '#86EFAC',
    darkBg: '#052E16',
    icon: 'CheckCircle2',
  },
  cancelled: {
    color: '#B91C1C',
    bg: '#FEF2F2',
    darkColor: '#FCA5A5',
    darkBg: '#450A0A',
    icon: 'XCircle',
  },
} as const;

export const typography = {
  fontFamily: {
    sans: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  },
  size: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
  },
  lineHeight: {
    xs: 16,
    sm: 20,
    base: 24,
    lg: 26,
    xl: 28,
    '2xl': 32,
    '3xl': 36,
  },
  weight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

/** 4-pt spacing scale (in px / dp). */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
} as const;

export const borders = {
  width: 1,
} as const;

export const motion = {
  fastMs: 120,
  normalMs: 200,
  pulseMs: 2000,
} as const;

export const tokens = {
  colors,
  stageTokens,
  typography,
  spacing,
  radius,
  borders,
  motion,
} as const;

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.1 contrast ratio between two hex colors (1..21). */
export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Darkens a hex color toward black until it reaches at least `minRatio`
 * against `backgroundHex` (used for custom business accents on light surfaces).
 */
export function ensureContrast(
  foregroundHex: string,
  backgroundHex: string,
  minRatio = 4.5,
): string {
  if (contrastRatio(foregroundHex, backgroundHex) >= minRatio) {
    return foregroundHex.toUpperCase();
  }
  const [r, g, b] = parseHex(foregroundHex);
  for (let step = 1; step <= 100; step++) {
    const factor = 1 - step / 100;
    const candidate = toHex(r * factor, g * factor, b * factor);
    if (contrastRatio(candidate, backgroundHex) >= minRatio) {
      return candidate;
    }
  }
  return '#000000';
}
