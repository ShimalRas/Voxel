export interface RGB {
  r: number;
  g: number;
  b: number;
}

const hexCache = new Map<string, RGB>();

export function hexToRgb01(hex: string): RGB {
  const cached = hexCache.get(hex);
  if (cached) return cached;

  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = parseInt(clean, 16);
  const rgb: RGB = {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
  hexCache.set(hex, rgb);
  return rgb;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerpColor(a: RGB, b: RGB, t: number): RGB {
  const clamped = clamp01(t);
  return {
    r: a.r + (b.r - a.r) * clamped,
    g: a.g + (b.g - a.g) * clamped,
    b: a.b + (b.b - a.b) * clamped,
  };
}

/**
 * Hypsometric tint ramp for Elevation visualization mode (normalized 0..1 height).
 */
const ELEVATION_STOPS: Array<{ t: number; rgb: RGB }> = [
  { t: 0.0, rgb: { r: 0.07, g: 0.16, b: 0.38 } },
  { t: 0.25, rgb: { r: 0.14, g: 0.48, b: 0.68 } },
  { t: 0.35, rgb: { r: 0.28, g: 0.66, b: 0.36 } },
  { t: 0.55, rgb: { r: 0.85, g: 0.78, b: 0.32 } },
  { t: 0.78, rgb: { r: 0.76, g: 0.36, b: 0.22 } },
  { t: 1.0, rgb: { r: 0.96, g: 0.97, b: 0.99 } },
];

export function elevationToRgb(normHeight: number): RGB {
  const t = clamp01(normHeight);
  for (let i = 0; i < ELEVATION_STOPS.length - 1; i++) {
    const curr = ELEVATION_STOPS[i];
    const next = ELEVATION_STOPS[i + 1];
    if (t >= curr.t && t <= next.t) {
      const localT = (t - curr.t) / (next.t - curr.t || 1);
      return lerpColor(curr.rgb, next.rgb, localT);
    }
  }
  return ELEVATION_STOPS[ELEVATION_STOPS.length - 1].rgb;
}

const TEMPERATURE_STOPS: Array<{ t: number; rgb: RGB }> = [
  { t: 0.0, rgb: { r: 0.16, g: 0.36, b: 0.84 } },
  { t: 0.25, rgb: { r: 0.18, g: 0.72, b: 0.86 } },
  { t: 0.5, rgb: { r: 0.32, g: 0.78, b: 0.42 } },
  { t: 0.75, rgb: { r: 0.94, g: 0.78, b: 0.22 } },
  { t: 1.0, rgb: { r: 0.88, g: 0.24, b: 0.16 } },
];

export function temperatureToRgb(temp: number): RGB {
  const t = clamp01(temp);
  for (let i = 0; i < TEMPERATURE_STOPS.length - 1; i++) {
    const curr = TEMPERATURE_STOPS[i];
    const next = TEMPERATURE_STOPS[i + 1];
    if (t >= curr.t && t <= next.t) {
      const localT = (t - curr.t) / (next.t - curr.t || 1);
      return lerpColor(curr.rgb, next.rgb, localT);
    }
  }
  return TEMPERATURE_STOPS[TEMPERATURE_STOPS.length - 1].rgb;
}

const HUMIDITY_STOPS: Array<{ t: number; rgb: RGB }> = [
  { t: 0.0, rgb: { r: 0.85, g: 0.68, b: 0.38 } },
  { t: 0.3, rgb: { r: 0.68, g: 0.72, b: 0.34 } },
  { t: 0.55, rgb: { r: 0.34, g: 0.74, b: 0.44 } },
  { t: 0.8, rgb: { r: 0.16, g: 0.64, b: 0.68 } },
  { t: 1.0, rgb: { r: 0.12, g: 0.36, b: 0.78 } },
];

export function humidityToRgb(humidity: number): RGB {
  const t = clamp01(humidity);
  for (let i = 0; i < HUMIDITY_STOPS.length - 1; i++) {
    const curr = HUMIDITY_STOPS[i];
    const next = HUMIDITY_STOPS[i + 1];
    if (t >= curr.t && t <= next.t) {
      const localT = (t - curr.t) / (next.t - curr.t || 1);
      return lerpColor(curr.rgb, next.rgb, localT);
    }
  }
  return HUMIDITY_STOPS[HUMIDITY_STOPS.length - 1].rgb;
}
