import type { ReactNode, SVGProps } from 'react';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  /**
   * Versi solid (active state navigasi, badge, atau penanda peta).
   * Mengacu pada sistem ikon Strava 2024+: setiap ikon punya pasangan outline & filled.
   */
  filled?: boolean;
};

/**
 * Sistem ikon MyMaps — referensi gaya ikonografi Strava (2024+):
 * - Grid 24×24 dengan optical padding ±3px (siap untuk 16/24/32/48px).
 * - Stroke 2px semi-bold, sudut membulat (rounded join), ujung tegas (sharp/butt cap).
 * - Bentuk literal & efisien dengan lipatan 45°, elemen terpisah untuk memberi kedalaman.
 * - Satu warna (currentColor) agar kontras mengikuti tema terang/gelap.
 * - Tersedia varian outline & filled untuk ikon navigasi, aktivitas, dan penanda peta.
 */
function Svg({
  filled = false,
  children,
  ...props
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={filled ? 2.25 : 2}
      strokeLinecap="butt"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Aktivitas                                                                 */
/* -------------------------------------------------------------------------- */

/** Lari / jogging — figur pelari dalam langkah dinamis. */
export function RunnerIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <>
          <circle cx="15.8" cy="4.2" r="2.5" fill="currentColor" stroke="none" />
          <g strokeWidth={3.5} strokeLinecap="round">
            <path d="M13.3 8.6L11.4 13.4" strokeWidth={4.4} />
            <path d="M13.6 8.9L16.4 10.6l2-2" />
            <path d="M12.6 9.4L9.8 10.6 7.6 12.8" />
            <path d="M11.4 13.6l3.4 1 1.4 4.2" />
            <path d="M11.4 13.6L8.2 16l-2.7-.9" />
          </g>
        </>
      ) : (
        <>
          <circle cx="15.8" cy="4.2" r="2" />
          <path d="M13.3 8.4L11.4 13.6" />
          <path d="M13.5 8.8L16.4 10.6l2-2" />
          <path d="M12.6 9.4L9.8 10.6 7.6 12.8" />
          <path d="M11.4 13.6l3.4 1 1.4 4.4" />
          <path d="M11.4 13.6L8.2 16l-2.8-.9" />
        </>
      )}
    </Svg>
  );
}

/** Jalan kaki — langkah santai dengan tubuh lebih tegak. */
export function WalkerIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <>
          <circle cx="13.1" cy="4.2" r="2.5" fill="currentColor" stroke="none" />
          <g strokeWidth={3.5} strokeLinecap="round">
            <path d="M12.6 8.6L12 13.4" strokeWidth={4.4} />
            <path d="M12.8 8.9l2.6 1.8 1.2 2.3" />
            <path d="M12.2 9L9.6 10.6 8.2 12.8" />
            <path d="M12 13.6l2.6 2.8.8 3.4" />
            <path d="M12 13.6l-2.2 3-1.8 3" />
          </g>
        </>
      ) : (
        <>
          <circle cx="13.1" cy="4.2" r="2" />
          <path d="M12.6 8.4L12 13.6" />
          <path d="M12.8 8.8l2.6 1.8 1.2 2.4" />
          <path d="M12.2 9L9.6 10.6 8.2 12.8" />
          <path d="M12 13.6l2.6 2.8.8 3.4" />
          <path d="M12 13.6l-2.2 3-1.8 3" />
        </>
      )}
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Metrik latihan                                                            */
/* -------------------------------------------------------------------------- */

/** Pace — speedometer setengah lingkaran dengan jarum 45° dan hub terpisah. */
export function PaceIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      <path d="M3.8 16.2a8.2 8.2 0 0 1 16.4 0" strokeWidth={filled ? 3 : 2} />
      <path d="M12 15.2l4-4" />
      <circle cx="12" cy="15.4" r="1.7" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Jarak — rute berkelok 45° dengan titik start & finish. */
export function DistanceIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      <circle
        cx="5.6"
        cy="18.4"
        r={filled ? 2.6 : 2.3}
        fill={filled ? 'currentColor' : 'none'}
        stroke={filled ? 'none' : 'currentColor'}
      />
      <circle
        cx="18.4"
        cy="5.6"
        r={filled ? 2.6 : 2.3}
        fill={filled ? 'currentColor' : 'none'}
        stroke={filled ? 'none' : 'currentColor'}
      />
      <path d="M7.9 18.4h3.1l3-3V10l2.9-2.9" />
    </Svg>
  );
}

/** Durasi — stopwatch dengan mahkota dan tombol samping 45°. */
export function StopwatchIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      <circle cx="12" cy="14.2" r="7.3" />
      <path d="M9.5 3h5" />
      <path d="M12 3v3.9" />
      <path d="M17.4 8.9l1.8-1.8" />
      <path d="M12 14.2l3.2-3.2" />
      <circle cx="12" cy="14.2" r="1.5" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Kalori — api dengan lidah api dalam (cutout pada versi filled). */
const FLAME_OUTER =
  'M12.2 3c.6 2.6 4.8 4.6 4.8 9.2a5 5 0 0 1-10 0c0-1.5.5-2.8 1.5-3.9.2 1.3.8 2.1 1.7 2.5-.3-3 .6-5.6 2-7.8z';
const FLAME_INNER = 'M12 14.1c.9 1.3 1.9 2 1.9 3.3a1.9 1.9 0 0 1-3.8 0c0-1.3 1-2 1.9-3.3z';

export function CaloriesIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d={`${FLAME_OUTER} ${FLAME_INNER}`}
          fill="currentColor"
          stroke="none"
        />
      ) : (
        <>
          <path d={FLAME_OUTER} />
          <path d={FLAME_INNER} />
        </>
      )}
    </Svg>
  );
}

/** Elevasi — dua puncak dengan lereng tegas. */
export function ElevationIcon({ filled = false, ...props }: IconProps) {
  const d = 'M2.8 19.5 8.8 8.5l3.6 6 3-4.3 5.8 9.3H2.8z';
  return (
    <Svg filled={filled} {...props}>
      <path d={d} fill={filled ? 'currentColor' : 'none'} />
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Navigasi & peta                                                           */
/* -------------------------------------------------------------------------- */

/** Peta lipat 3 panel ala tab Maps Strava. Versi filled memakai 3 panel terpisah. */
export function MapFoldIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <>
          <path d="M3.4 7.3 8.4 5.2v11.7l-5 2.1V7.3z" fill="currentColor" stroke="none" />
          <path d="M10 5.2l4.3 1.8v11.7L10 16.9V5.2z" fill="currentColor" stroke="none" />
          <path d="M15.9 7l4.7-2v11.7l-4.7 2V7z" fill="currentColor" stroke="none" />
        </>
      ) : (
        <>
          <path d="M3 7l6.2-2.6L15 7l6-2.6v12.6L15 19.6 8.9 17 3 19.6V7z" />
          <path d="M9.2 4.4V17" />
          <path d="M15 7v12.6" />
        </>
      )}
    </Svg>
  );
}

/** Tombol Rekam — target konsentris ala tombol Record Strava. */
export function RecordTargetIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <circle
        cx="12"
        cy="12"
        r={filled ? 4.2 : 3.4}
        fill="currentColor"
        stroke="none"
      />
    </Svg>
  );
}

/** Checkpoint — bendera dengan ujung taji 45°. */
export function CheckpointFlagIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      <path d="M5.8 21V3.4" />
      <path
        d="M5.8 4.4h12l-3 4.4 3 4.4h-12V4.4z"
        fill={filled ? 'currentColor' : 'none'}
      />
    </Svg>
  );
}

/** Pin rute / lokasi — tetesan peta dengan lubang tengah. */
export function RoutePinIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 3.9a6.7 6.7 0 0 0-6.7 6.7c0 4.4 6.7 10.4 6.7 10.4s6.7-6 6.7-10.4A6.7 6.7 0 0 0 12 3.9zm0 9.2a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"
          fill="currentColor"
          stroke="none"
        />
      ) : (
        <>
          <path d="M12 21s-6.6-5.8-6.6-10.4a6.6 6.6 0 1 1 13.2 0C18.6 15.2 12 21 12 21z" />
          <circle cx="12" cy="10.6" r="2.4" />
        </>
      )}
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Navigasi utama (outline ↔ filled saat aktif)                              */
/* -------------------------------------------------------------------------- */

export function HomeIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 3.2 2.8 10.8l1.3 1.6 1.5-1.2V20h12.8v-8.8l1.5 1.2 1.3-1.6L12 3.2zm-2.2 16.8v-5.2h4.4V20H9.8z"
          fill="currentColor"
          stroke="none"
        />
      ) : (
        <>
          <path d="M3.6 10.9 12 4l8.4 6.9" />
          <path d="M5.6 9.4V20h12.8V9.4" />
          <path d="M9.8 20v-5.4h4.4V20" />
        </>
      )}
    </Svg>
  );
}

export function CalendarIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8 2.6h2.2V5h3.6V2.6H16V5h1.6A2.4 2.4 0 0 1 20 7.4V18a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 18V7.4A2.4 2.4 0 0 1 6.4 5H8V2.6zM6 9.4h12V7.6H6v1.8zm2 2.6h2.2v2.2H8V12zm2.9 0h2.2v2.2h-2.2V12zm2.9 0H16v2.2h-2.2V12zM8 16h2.2v2.2H8V16zm2.9 0h2.2v2.2h-2.2V16z"
          fill="currentColor"
          stroke="none"
        />
      ) : (
        <>
          <rect x="3.6" y="5.2" width="16.8" height="15.3" rx="2.6" />
          <path d="M8 3.2v4" />
          <path d="M16 3.2v4" />
          <path d="M3.6 10.2h16.8" />
        </>
      )}
    </Svg>
  );
}

export function ProfileIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      {filled ? (
        <>
          <circle cx="12" cy="7.8" r="4.3" fill="currentColor" stroke="none" />
          <path d="M4.4 20.4a7.6 6.8 0 0 1 15.2 0z" fill="currentColor" stroke="none" />
        </>
      ) : (
        <>
          <circle cx="12" cy="7.8" r="3.8" />
          <path d="M4.6 20.4a7.4 6.6 0 0 1 14.8 0" />
        </>
      )}
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Pencapaian                                                                */
/* -------------------------------------------------------------------------- */

/** Streak — petir dengan lipatan tajam. */
export function StreakIcon({ filled = false, ...props }: IconProps) {
  const d = 'M13.5 2.6 5.4 13.2h5.6L9.4 21.4l9.2-11.2h-6.2l1.1-7.6z';
  return (
    <Svg filled={filled} {...props}>
      <path d={d} fill={filled ? 'currentColor' : 'none'} />
    </Svg>
  );
}

/** Piala — rekor pribadi. */
export function TrophyIcon({ filled = false, ...props }: IconProps) {
  return (
    <Svg filled={filled} {...props}>
      <path
        d="M7.4 3.8h9.2v4.8a4.6 4.6 0 0 1-9.2 0V3.8z"
        fill={filled ? 'currentColor' : 'none'}
      />
      <path d="M7.4 5.4H4.2v1.9a3.1 3.1 0 0 0 3.1 3.1" />
      <path d="M16.6 5.4h3.2v1.9a3.1 3.1 0 0 1-3.1 3.1" />
      <path d="M12 13.4v3.2" />
      <path
        d="M9.4 16.8h5.2l1 3.4H8.4l1-3.4z"
        fill={filled ? 'currentColor' : 'none'}
      />
    </Svg>
  );
}
