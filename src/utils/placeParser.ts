import { isInsideIraq } from './navigation';

export interface ParsedExternalPlace {
  lat: number;
  lng: number;
  label?: string;
  provider: 'google_maps' | 'waze' | 'coordinates';
  insideIraq: boolean;
}

function isValidCoordPair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function extractPlaceNameFromUrl(raw: string): string | undefined {
  try {
    const placeMatch = raw.match(/\/maps\/place\/([^/@?]+)/i);
    if (placeMatch?.[1]) {
      const decoded = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
      if (decoded && !/^-?\d+(\.\d+)?[, ]+-?\d+(\.\d+)?$/.test(decoded)) {
        return decoded;
      }
    }
    const labelAt = raw.match(/[?&]q=([^@&]+)@-?\d+\.\d+,-?\d+\.\d+/i);
    if (labelAt?.[1]) {
      return decodeURIComponent(labelAt[1].replace(/\+/g, ' ')).trim();
    }
  } catch {
    // Ignore URI decoding issues
  }
  return undefined;
}

/**
 * Parses pasted Google Maps URLs, Waze URLs, geo: URIs, or raw lat,lng coordinates.
 * Supports:
 * - Google Maps `@lat,lng`
 * - `?q=lat,lng` / `&query=lat,lng` / `&destination=lat,lng` / `&center=lat,lng`
 * - Waze `ll=lat,lng`
 * - Raw `lat, lng` (including Arabic comma `،` or space-separated)
 */
export function parseExternalPlaceInput(rawInput: string): ParsedExternalPlace | null {
  const input = rawInput.trim();
  if (!input) return null;

  const lower = input.toLowerCase();
  const provider: ParsedExternalPlace['provider'] =
    lower.includes('waze.com') || lower.includes('ll=')
      ? 'waze'
      : lower.includes('google.') || lower.includes('goo.gl') || lower.includes('maps')
        ? 'google_maps'
        : 'coordinates';

  const decoded = (() => {
    try {
      return decodeURIComponent(input);
    } catch {
      return input;
    }
  })();

  const patterns: RegExp[] = [
    /@(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:ll|q|query|destination|daddr|saddr|center)=(?:loc:)?(?:[^@&]+@)?(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)/i,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /^geo:(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)/i,
    /(-?\d{1,2}\.\d{3,})\s*[,،\s]\s*(-?\d{1,3}\.\d{3,})/,
  ];

  for (const regex of patterns) {
    const match = decoded.match(regex);
    if (!match) continue;
    const lat = Number.parseFloat(match[1]);
    const lng = Number.parseFloat(match[2]);
    if (!isValidCoordPair(lat, lng)) continue;

    return {
      lat,
      lng,
      label: extractPlaceNameFromUrl(input),
      provider,
      insideIraq: isInsideIraq(lat, lng),
    };
  }

  return null;
}
