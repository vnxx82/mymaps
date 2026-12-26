import { Download, HeartPulse, Share2 } from 'lucide-react';
import {
  CaloriesIcon,
  CheckpointFlagIcon,
  ElevationIcon,
  RunnerIcon,
  TrophyIcon,
  WalkerIcon,
} from '../ui/SportIcons';
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
} from '../../lib/geo/distance';
import { downloadTextFile, exportSessionToGpx } from '../../lib/geo/gpx';
import { MiniRouteMap } from '../map/MiniRouteMap';
import type { SavedRoute, WorkoutSession } from '../../types/domain';

interface ActivityCardProps {
  session: WorkoutSession;
  /** Rute terkait sesi (opsional) untuk nama rute, checkpoint peta, dan label. */
  linkedRoute?: SavedRoute | null;
  onOpen: () => void;
  onRecap: () => void;
}

export function ActivityCard({ session: s, linkedRoute, onOpen, onRecap }: ActivityCardProps) {
  const coords: [number, number][] = s.track.map(([lng, lat]) => [lng, lat]);

  return (
    <article
      onClick={onOpen}
      className="surface-card rounded-2xl p-4 space-y-3 cursor-pointer hover-border-accent transition"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] text-muted flex items-center gap-1 flex-wrap tabular-nums">
          <span>
            {new Date(s.startedAt).toLocaleString('id-ID', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          <span aria-hidden="true">•</span>
          <span className="inline-flex items-center gap-1">
            {s.activityType === 'run' ? (
              <RunnerIcon className="w-3.5 h-3.5" filled />
            ) : (
              <WalkerIcon className="w-3.5 h-3.5" filled />
            )}
            {linkedRoute ? linkedRoute.title : s.activityType === 'run' ? 'Lari' : 'Jalan Kaki'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {s.id.startsWith('demo-') && (
            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
              Contoh
            </span>
          )}
          {s.isSimulated && (
            <span className="px-1.5 py-0.5 rounded bg-subtle border border-hairline text-muted text-[10px] font-semibold">
              Simulasi
            </span>
          )}
        </div>
      </div>

      <div className="space-y-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          className="text-left text-base font-extrabold tracking-tight text-ink leading-snug hover:text-accent-safe transition cursor-pointer"
        >
          {s.title}
        </button>
        {s.notes && (
          <p className="text-xs text-muted line-clamp-2 leading-relaxed">{s.notes}</p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 tabular-nums">
        <div>
          <div className="text-[11px] text-muted">Jarak</div>
          <div className="text-xl font-extrabold text-ink leading-tight">
            {formatDistance(s.distanceM)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted">Pace</div>
          <div className="text-xl font-extrabold text-ink leading-tight">
            {formatPace(s.avgPaceSecPerKm)}
            <span className="text-[11px] font-medium text-muted"> /km</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted">Waktu</div>
          <div className="text-xl font-extrabold text-ink leading-tight">
            {formatDuration(s.movingDurationS)}
          </div>
        </div>
      </div>

      {/* Metrik tambahan & checkpoint dalam satu baris tenang */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted tabular-nums">
        {s.checkpointLogs.length > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-accent-safe">
            <CheckpointFlagIcon className="w-3.5 h-3.5" filled />
            {s.checkpointLogs.length} CP
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <CaloriesIcon className="w-3.5 h-3.5" />
          {s.caloriesEst} kkal
        </span>
        {s.elevationGainM != null && s.elevationGainM > 0 && (
          <span className="inline-flex items-center gap-1">
            <ElevationIcon className="w-3.5 h-3.5" />
            {formatElevation(s.elevationGainM)}
          </span>
        )}
        {s.avgHeartRateBpm != null && (
          <span className="inline-flex items-center gap-1">
            <HeartPulse className="w-3.5 h-3.5" />
            {s.avgHeartRateBpm} bpm
          </span>
        )}
        {s.rpeRating ? (
          <span className="inline-flex items-center gap-1">
            <TrophyIcon className="w-3.5 h-3.5" />
            Usaha {s.rpeRating}/5
          </span>
        ) : null}
      </div>

      {coords.length >= 2 && (
        <MiniRouteMap
          coordinates={coords}
          checkpoints={linkedRoute?.checkpoints}
          badgeText={
            linkedRoute
              ? `${linkedRoute.title}${linkedRoute.checkpoints.length > 0 ? ` • ${linkedRoute.checkpoints.length} CP` : ''}`
              : s.checkpointLogs.length > 0
              ? `${s.checkpointLogs.length} Checkpoint`
              : 'Rute GPS'
          }
          className="h-44 sm:h-52 w-full rounded-xl border border-hairline overflow-hidden"
        />
      )}

      <div className="pt-1 border-t border-hairline grid grid-cols-3 text-xs font-semibold text-muted">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          className="py-2 rounded-xl inline-flex items-center justify-center gap-1.5 hover:bg-subtle hover:text-ink transition cursor-pointer"
        >
          Detail
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRecap();
          }}
          className="py-2 rounded-xl inline-flex items-center justify-center gap-1.5 hover:bg-subtle hover:text-accent-safe transition cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
          Rekap
        </button>
        {coords.length >= 2 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              downloadTextFile(
                `${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.gpx`,
                exportSessionToGpx(s),
                'application/gpx+xml'
              );
            }}
            className="py-2 rounded-xl inline-flex items-center justify-center gap-1.5 hover:bg-subtle hover:text-accent-safe transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            GPX
          </button>
        ) : (
          <span className="py-2 text-center text-[11px] opacity-60">Manual</span>
        )}
      </div>
    </article>
  );
}
