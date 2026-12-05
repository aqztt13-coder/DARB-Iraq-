import type { DrivingAvatarStyle, LatLng } from '../types/darb';

export const DRIVING_AVATAR_LABELS: Record<DrivingAvatarStyle, string> = {
  arrow3d: 'سهم ثلاثي الأبعاد',
  car: 'سيارة',
  motorcycle: 'دراجة نارية',
};

/**
 * Computes compass bearing in degrees [0..360) from point A to point B (0 = North, 90 = East).
 */
export function calculateBearingDegrees(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const deg = toDeg(Math.atan2(y, x));
  return (deg + 360) % 360;
}

/**
 * Generates calm-colored 3D-styled SVG marker HTML rotated to the driver's live GPS heading.
 */
export function buildDrivingAvatarSvgHtml(
  style: DrivingAvatarStyle,
  headingDeg: number
): string {
  const safeHeading = Number.isFinite(headingDeg) ? Math.round(headingDeg) : 0;

  let innerSvg = '';

  if (style === 'car') {
    innerSvg = `
      <svg width="44" height="44" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <filter id="darbCarShadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#0F172A" flood-opacity="0.45" />
          </filter>
        </defs>
        <g filter="url(#darbCarShadow)">
          <!-- Wheels -->
          <rect x="14" y="13" width="6" height="11" rx="2" fill="#1E293B" />
          <rect x="44" y="13" width="6" height="11" rx="2" fill="#1E293B" />
          <rect x="14" y="40" width="6" height="11" rx="2" fill="#1E293B" />
          <rect x="44" y="40" width="6" height="11" rx="2" fill="#1E293B" />
          <!-- Car Body (calm slate-pearl + deep teal trim) -->
          <rect x="17" y="7" width="30" height="50" rx="11" fill="#E2E8F0" stroke="#0F172A" stroke-width="2" />
          <!-- Hood contour -->
          <path d="M21 15 Q32 10 43 15 L41 24 L23 24 Z" fill="#CBD5E1" />
          <!-- Windshield -->
          <path d="M21 22 L43 22 L41 31 L23 31 Z" fill="#0F172A" />
          <path d="M23 23 L34 23 L30 29 L23 29 Z" fill="#38BDF8" opacity="0.28" />
          <!-- Roof -->
          <rect x="22" y="31" width="20" height="14" rx="4" fill="#0D9488" />
          <!-- Rear Glass -->
          <path d="M23 45 L41 45 L39 50 L25 50 Z" fill="#1E293B" />
          <!-- Headlights & Taillights -->
          <rect x="20" y="8" width="6" height="3" rx="1.5" fill="#FDE68A" />
          <rect x="38" y="8" width="6" height="3" rx="1.5" fill="#FDE68A" />
          <rect x="20" y="53" width="6" height="2.5" rx="1" fill="#EF4444" />
          <rect x="38" y="53" width="6" height="2.5" rx="1" fill="#EF4444" />
        </g>
      </svg>
    `;
  } else if (style === 'motorcycle') {
    innerSvg = `
      <svg width="44" height="44" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <filter id="darbMotoShadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#0F172A" flood-opacity="0.45" />
          </filter>
        </defs>
        <g filter="url(#darbMotoShadow)">
          <!-- Front & Rear Tires -->
          <rect x="29" y="6" width="6" height="12" rx="3" fill="#0F172A" />
          <rect x="28.5" y="45" width="7" height="13" rx="3.5" fill="#0F172A" />
          <!-- Handlebars -->
          <path d="M18 19 L46 19" stroke="#334155" stroke-width="4" stroke-linecap="round" />
          <!-- Front Fairing -->
          <path d="M25 14 Q32 8 39 14 L37 26 L27 26 Z" fill="#0D9488" stroke="#FFFFFF" stroke-width="1.5" />
          <!-- Tank & Seat -->
          <rect x="27" y="25" width="10" height="22" rx="5" fill="#1E293B" />
          <!-- Rider Helmet -->
          <circle cx="32" cy="31" r="7.5" fill="#F8FAFC" stroke="#0F172A" stroke-width="2" />
          <path d="M26 28 Q32 24 38 28" stroke="#0D9488" stroke-width="2.5" fill="none" stroke-linecap="round" />
          <!-- Tail light -->
          <rect x="30" y="54" width="4" height="2.5" rx="1" fill="#EF4444" />
        </g>
      </svg>
    `;
  } else {
    // 3D Arrow ('arrow3d')
    innerSvg = `
      <svg width="44" height="44" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <filter id="darbArrowShadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#0F172A" flood-opacity="0.45" />
          </filter>
        </defs>
        <g filter="url(#darbArrowShadow)">
          <circle cx="32" cy="34" r="22" fill="#0F172A" fill-opacity="0.22" />
          <!-- Left lit facet -->
          <path d="M32 7 L14 50 L32 41 Z" fill="#14B8A6" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round" />
          <!-- Right shaded 3D facet -->
          <path d="M32 7 L50 50 L32 41 Z" fill="#0F766E" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round" />
          <!-- Base bevel -->
          <path d="M14 50 L32 41 L50 50 L32 45 Z" fill="#0F172A" opacity="0.45" />
        </g>
      </svg>
    `;
  }

  return `
    <div data-testid="driving-avatar-marker" data-avatar-style="${style}" data-heading="${safeHeading}" style="position:relative;width:54px;height:54px;display:flex;align-items:center;justify-content:center;">
      <div style="position:absolute;inset:3px;border-radius:9999px;background:rgba(13,148,136,0.16);border:1.5px solid rgba(13,148,136,0.32);"></div>
      <div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;transform:rotate(${safeHeading}deg);transition:transform 260ms cubic-bezier(0.16, 1, 0.3, 1);">
        ${innerSvg}
      </div>
    </div>
  `;
}
