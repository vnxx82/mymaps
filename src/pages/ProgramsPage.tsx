import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, CheckCircle2, Play, Trash2, Circle, Pencil } from 'lucide-react';
import {
  CalendarIcon,
  CheckpointFlagIcon,
  TrophyIcon,
} from '../components/ui/SportIcons';
import { useAuthStore } from '../store/useAuthStore';
import { useDataStore } from '../store/useDataStore';
import { WORKOUT_TYPE_LABELS } from '../lib/recommendations';
import { formatDistance, formatPace } from '../lib/geo/distance';
import type { ProgramDay, TrainingProgram, WorkoutType } from '../types/domain';

const DAY_NAMES = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export function ProgramsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const { programs, routes, saveProgram, setActiveProgram, deleteProgram } = useDataStore();

  const [tab, setTab] = useState<'active' | 'builder'>(() =>
    searchParams.get('tab') === 'builder' || searchParams.get('routeId') ? 'builder' : 'active'
  );
  const [selectedWeek, setSelectedWeek] = useState(1);
  const appliedRouteRef = useRef<string | null>(null);

  // Builder state sederhana (juga dipakai untuk edit program aktif)
  const [editingProgramId, setEditingProgramId] = useState<string | null>(null);
  const [bTitle, setBTitle] = useState('');
  const [bNotes, setBNotes] = useState('');
  const [bWeeks, setBWeeks] = useState(1);
  const [bDays, setBDays] = useState<ProgramDay[]>([
    {
      id: `custom-${Date.now()}-1`,
      weekNumber: 1,
      dayOfWeek: 1,
      title: 'Latihan Pagi',
      workoutType: 'easy',
      targetDistanceM: 3000,
      targetDurationS: 1200,
      targetPaceSecPerKm: 420,
      linkedRouteId: '',
      notes: '',
    },
  ]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Alur "Pakai di Program" dari menu Peta: buka form Buat Baru & tautkan rute + checkpoint.
  useEffect(() => {
    const routeId = searchParams.get('routeId');
    const wantBuilder = searchParams.get('tab') === 'builder' || Boolean(routeId);
    if (wantBuilder) setTab('builder');
    if (!routeId) {
      if (wantBuilder) setSearchParams({ tab: 'builder' }, { replace: true });
      return;
    }
    const route = routes.find((r) => r.id === routeId);
    if (!route || appliedRouteRef.current === routeId) return;
    appliedRouteRef.current = routeId;

    setBTitle((prev) => prev.trim() || `Program ${route.title}`);
    setBDays((prev) => {
      if (prev.length === 0) {
        return [
          {
            id: `custom-${Date.now()}-1`,
            weekNumber: 1,
            dayOfWeek: 1,
            title: `Latihan ${route.title}`,
            workoutType: route.activityType === 'walk' ? 'walk' : 'easy',
            targetDistanceM: route.totalDistanceM,
            targetDurationS: route.activityType === 'walk' ? 2400 : 1500,
            targetPaceSecPerKm: route.activityType === 'walk' ? 650 : 420,
            linkedRouteId: route.id,
            notes: '',
          },
        ];
      }
      const [first, ...rest] = prev;
      return [
        {
          ...first,
          linkedRouteId: route.id,
          targetDistanceM: route.totalDistanceM,
        },
        ...rest,
      ];
    });
    setSearchParams({ tab: 'builder' }, { replace: true });
    showToast(`Rute "${route.title}" ditautkan ke sesi pertama`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, searchParams]);

  const activeProgram = programs.find((p) => p.isActive) || programs[0] || null;
  const completedCount = activeProgram
    ? activeProgram.days.filter((d) => Boolean(d.completedSessionId)).length
    : 0;
  const totalCount = activeProgram?.days.length || 0;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  useEffect(() => {
    setSelectedWeek(1);
  }, [activeProgram?.id]);

  const handleActivateProgram = async (p: TrainingProgram) => {
    if (!user) return;
    await setActiveProgram(p.id, user.id, Boolean(user.isLocalDemo));
    setSelectedWeek(1);
    showToast(`Program "${p.title}" diaktifkan`);
  };

  const addBuilderDay = () => {
    setBDays((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}-${prev.length + 1}`,
        weekNumber: Math.min(bWeeks, Math.ceil((prev.length + 1) / 3)),
        dayOfWeek: ((prev.length * 2) % 7) + 1,
        title: `Sesi ${prev.length + 1}`,
        workoutType: 'easy',
        targetDistanceM: 3000,
        targetDurationS: 1500,
        targetPaceSecPerKm: 420,
        linkedRouteId: '',
        notes: '',
      },
    ]);
  };

  const resetBuilder = () => {
    setEditingProgramId(null);
    setBTitle('');
    setBNotes('');
    setBWeeks(1);
    setBDays([
      {
        id: `custom-${Date.now()}-1`,
        weekNumber: 1,
        dayOfWeek: 1,
        title: 'Latihan Pagi',
        workoutType: 'easy',
        targetDistanceM: 3000,
        targetDurationS: 1200,
        targetPaceSecPerKm: 420,
        linkedRouteId: '',
        notes: '',
      },
    ]);
  };

  const handleStartEditProgram = (p: TrainingProgram) => {
    setEditingProgramId(p.id);
    setBTitle(p.title);
    setBNotes(p.description || '');
    setBWeeks(Math.max(1, p.durationWeeks));
    setBDays(p.days.map((d) => ({ ...d })));
    setTab('builder');
  };

  const handleToggleDayManual = async (day: ProgramDay) => {
    if (!user || !activeProgram) return;
    const isDone = Boolean(day.completedSessionId);
    const updated: TrainingProgram = {
      ...activeProgram,
      days: activeProgram.days.map((d) =>
        d.id === day.id
          ? { ...d, completedSessionId: isDone ? null : `manual-${Date.now()}` }
          : d
      ),
    };
    await saveProgram(updated, Boolean(user.isLocalDemo));
    showToast(isDone ? 'Status selesai dibatalkan' : `"${day.title}" ditandai selesai`);
  };

  const handleSaveCustomProgram = async () => {
    if (!user) return;
    if (!bTitle.trim()) {
      showToast('Isi nama program terlebih dahulu');
      return;
    }
    if (bDays.length === 0) {
      showToast('Tambahkan minimal 1 sesi latihan');
      return;
    }
    const now = new Date().toISOString();
    const existing = editingProgramId
      ? programs.find((p) => p.id === editingProgramId) || null
      : null;
    const prog: TrainingProgram = {
      id: existing ? existing.id : crypto.randomUUID(),
      userId: user.id,
      title: bTitle.trim(),
      description: bNotes.trim(),
      goal: existing?.goal ?? 'fitness',
      level: existing?.level ?? 'beginner',
      durationWeeks: bWeeks,
      days: bDays,
      isActive: existing ? existing.isActive : true,
      startDate: existing?.startDate ?? now.slice(0, 10),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await saveProgram(prog, Boolean(user.isLocalDemo));
    if (!existing) {
      await setActiveProgram(prog.id, user.id, Boolean(user.isLocalDemo));
    }
    resetBuilder();
    setSelectedWeek(1);
    setTab('active');
    showToast(existing ? 'Perubahan program disimpan' : 'Program disimpan & diaktifkan');
  };

  const weekDays = activeProgram
    ? activeProgram.days.filter((d) => d.weekNumber === selectedWeek)
    : [];

  return (
    <div className="max-w-2xl mx-auto px-4 py-5 pb-8 space-y-4">
      <h1 className="text-xl font-extrabold tracking-tight">Program</h1>

      {toast && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2 rounded-full bg-accent text-white text-xs font-semibold shadow-lg pointer-events-none"
        >
          {toast}
        </div>
      )}

      {/* 2 Tab Sederhana */}
      <div
        role="group"
        aria-label="Menu program latihan"
        className="grid grid-cols-2 gap-1 p-1 rounded-full bg-subtle border border-hairline"
      >
        <button
          type="button"
          aria-pressed={tab === 'active'}
          onClick={() => setTab('active')}
          className={`btn-press flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
            tab === 'active' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
          }`}
        >
          <CalendarIcon filled={tab === 'active'} className="w-4 h-4" />
          Program Aktif
        </button>
        <button
          type="button"
          aria-pressed={tab === 'builder'}
          onClick={() => setTab('builder')}
          className={`btn-press flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
            tab === 'builder' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
          }`}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {editingProgramId ? 'Edit Program' : 'Buat Baru'}
        </button>
      </div>

      {/* TAB: PROGRAM AKTIF */}
      {tab === 'active' && (
        <div className="space-y-4">
          {!activeProgram ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-3">
              <span className="mx-auto w-12 h-12 rounded-full bg-accent-soft text-accent flex items-center justify-center">
                <TrophyIcon className="w-6 h-6" />
              </span>
              <div className="space-y-1">
                <p className="font-bold text-sm text-ink">Belum ada program</p>
                <p className="text-xs text-muted max-w-xs mx-auto">
                  Buat jadwal latihanmu sendiri dan tautkan rute dari Peta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('builder')}
                className="btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-accent text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Buat Program Pertama
              </button>
            </div>
          ) : (
            <>
              {/* Ringkasan Program Aktif */}
              <section className="surface-card rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-ink truncate">
                      {activeProgram.title}
                    </h2>
                    {activeProgram.description && (
                      <p className="text-xs text-muted mt-0.5 line-clamp-2">
                        {activeProgram.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Edit program ${activeProgram.title}`}
                      title="Edit program"
                      onClick={() => handleStartEditProgram(activeProgram)}
                      className="p-2 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus program ${activeProgram.title}`}
                      title="Hapus program"
                      onClick={() => {
                        if (confirm(`Hapus program "${activeProgram.title}"?`)) {
                          deleteProgram(activeProgram.id, Boolean(user?.isLocalDemo));
                        }
                      }}
                      className="p-2 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted tabular-nums">
                    <span>
                      {completedCount} dari {totalCount} sesi selesai
                    </span>
                    <span className="font-bold text-accent-safe">{progressPct}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Progres program aktif"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progressPct}
                    className="h-1.5 rounded-full bg-subtle overflow-hidden"
                  >
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* Filter minggu hanya tampil jika lebih dari 1 minggu */}
              {activeProgram.durationWeeks > 1 && (
                <div
                  className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  role="group"
                  aria-label="Pilih minggu program"
                >
                  {Array.from({ length: activeProgram.durationWeeks }, (_, i) => i + 1).map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={selectedWeek === w}
                      onClick={() => setSelectedWeek(w)}
                      className={`btn-press shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        selectedWeek === w
                          ? 'bg-accent text-white border-accent'
                          : 'bg-card border-hairline text-muted hover:text-ink'
                      }`}
                    >
                      Minggu {w}
                    </button>
                  ))}
                </div>
              )}

              {/* Daftar sesi dalam satu kartu agar lebih tenang */}
              {weekDays.length === 0 ? (
                <div className="surface-card rounded-2xl p-6 text-center text-xs text-muted">
                  Belum ada sesi di minggu ini.
                </div>
              ) : (
                <div className="surface-card rounded-2xl divide-y divide-hairline">
                  {weekDays.map((day) => {
                    const done = Boolean(day.completedSessionId);
                    const linked = routes.find((r) => r.id === day.linkedRouteId);
                    return (
                      <div
                        key={day.id}
                        className={`p-4 flex items-center justify-between gap-3 ${
                          done ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => handleToggleDayManual(day)}
                            aria-label={
                              done
                                ? `Batalkan status selesai ${day.title}`
                                : `Tandai selesai ${day.title}`
                            }
                            title={done ? 'Batalkan selesai' : 'Tandai selesai manual'}
                            className="shrink-0 -m-1.5 p-1.5 rounded-full cursor-pointer hover:scale-105 motion-reduce:hover:scale-100 transition"
                          >
                            {done ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 hover:text-emerald-500" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-[11px] font-semibold text-muted">
                              {DAY_NAMES[day.dayOfWeek] || `Hari ${day.dayOfWeek}`} •{' '}
                              {WORKOUT_TYPE_LABELS[day.workoutType]}
                            </div>
                            <div className="font-bold text-sm text-ink truncate">{day.title}</div>
                            <div className="text-xs text-muted tabular-nums">
                              {formatDistance(day.targetDistanceM)}
                              {day.targetPaceSecPerKm
                                ? ` • ${formatPace(day.targetPaceSecPerKm)} /km`
                                : ''}
                            </div>
                            {linked && (
                              <div className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-semibold text-accent-safe">
                                <CheckpointFlagIcon className="w-3 h-3 shrink-0" filled />
                                <span className="truncate">
                                  {linked.title} ({linked.checkpoints.length} CP)
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {!done && day.workoutType !== 'rest' && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate('/record', {
                                state: {
                                  activityType: day.workoutType === 'walk' ? 'walk' : 'run',
                                  routeId: day.linkedRouteId || undefined,
                                  programLink: {
                                    programId: activeProgram.id,
                                    programDayId: day.id,
                                    title: day.title,
                                    targetDistanceM: day.targetDistanceM,
                                    targetPaceSecPerKm: day.targetPaceSecPerKm,
                                  },
                                },
                              })
                            }
                            className="btn-press shrink-0 w-10 h-10 rounded-full bg-accent text-white flex items-center justify-center cursor-pointer"
                            title="Mulai sesi"
                            aria-label={`Mulai sesi ${day.title}`}
                          >
                            <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Program lain (hanya tampil jika user punya lebih dari 1 program) */}
          {programs.length > 1 && (
            <div className="pt-1 space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted px-1">
                Program Tersimpan ({programs.length})
              </h3>
              <div className="surface-card rounded-2xl divide-y divide-hairline">
                {programs.map((p) => {
                  const doneCount = p.days.filter((d) => Boolean(d.completedSessionId)).length;
                  const isActive = activeProgram?.id === p.id;
                  return (
                    <div
                      key={p.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-ink truncate">{p.title}</span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded-full bg-accent-soft text-accent-safe text-[10px] font-bold shrink-0">
                              Aktif
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted tabular-nums">
                          {p.durationWeeks} minggu • {doneCount}/{p.days.length} selesai
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => handleActivateProgram(p)}
                            className="btn-press px-3 py-1.5 rounded-full bg-accent-soft text-accent-safe text-xs font-bold cursor-pointer"
                          >
                            Pakai
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Hapus program ${p.title}`}
                          title="Hapus program"
                          onClick={() => {
                            if (confirm(`Hapus program "${p.title}"?`)) {
                              deleteProgram(p.id, Boolean(user?.isLocalDemo));
                              showToast(`Program "${p.title}" dihapus`);
                            }
                          }}
                          className="p-2 rounded-lg text-muted hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: BUAT BARU / EDIT */}
      {tab === 'builder' && (
        <div className="surface-card rounded-2xl p-4 space-y-4">
          {editingProgramId && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-accent-soft text-xs text-accent-safe">
              <span className="font-semibold truncate">
                Mengedit: <strong>{bTitle || 'Program'}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  resetBuilder();
                  setTab('active');
                }}
                className="font-bold underline cursor-pointer shrink-0"
              >
                Batal
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
            <div>
              <label htmlFor="builder-title" className="block text-[11px] font-semibold text-muted mb-1">
                Nama Program
              </label>
              <input
                id="builder-title"
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="Mis. Rutin Pagi 5K"
                className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm"
              />
            </div>
            <div>
              <label htmlFor="builder-weeks" className="block text-[11px] font-semibold text-muted mb-1">
                Minggu
              </label>
              <input
                id="builder-weeks"
                type="number"
                min={1}
                max={12}
                value={bWeeks}
                onChange={(e) => {
                  const nextWeeks = Math.min(12, Math.max(1, Number(e.target.value) || 1));
                  setBWeeks(nextWeeks);
                  setBDays((prev) =>
                    prev.map((d) =>
                      d.weekNumber > nextWeeks ? { ...d, weekNumber: nextWeeks } : d
                    )
                  );
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-subtle border border-hairline text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="builder-notes" className="block text-[11px] font-semibold text-muted mb-1">
              Catatan (opsional)
            </label>
            <input
              id="builder-notes"
              value={bNotes}
              onChange={(e) => setBNotes(e.target.value)}
              placeholder="Fokus atau target singkat"
              className="w-full px-3.5 py-2 rounded-xl bg-subtle border border-hairline text-xs"
            />
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
                Jadwal ({bDays.length} Sesi)
              </h2>
              <button
                type="button"
                onClick={addBuilderDay}
                className="btn-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-accent-soft text-accent-safe text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Tambah Sesi
              </button>
            </div>

            {bDays.length === 0 && (
              <p className="text-xs text-muted text-center py-4 rounded-xl bg-subtle border border-dashed border-hairline">
                Belum ada sesi. Tekan Tambah Sesi untuk mulai menyusun jadwal.
              </p>
            )}

            {bDays.map((day, idx) => (
              <div
                key={day.id}
                className="p-3.5 rounded-xl bg-subtle border border-hairline space-y-3"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-muted w-4 text-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    value={day.title}
                    onChange={(e) =>
                      setBDays((prev) =>
                        prev.map((d) => (d.id === day.id ? { ...d, title: e.target.value } : d))
                      )
                    }
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-card border border-hairline text-xs font-semibold"
                    placeholder={`Judul sesi ${idx + 1}`}
                    aria-label={`Judul sesi ${idx + 1}`}
                  />
                  <button
                    type="button"
                    aria-label={`Hapus sesi ${day.title}`}
                    title="Hapus sesi"
                    onClick={() => setBDays((prev) => prev.filter((d) => d.id !== day.id))}
                    className="p-1.5 text-muted hover:text-rose-500 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div
                  className={`grid gap-2 text-xs ${
                    bWeeks > 1 ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  {bWeeks > 1 && (
                    <select
                      aria-label="Minggu sesi"
                      value={day.weekNumber}
                      onChange={(e) =>
                        setBDays((prev) =>
                          prev.map((d) =>
                            d.id === day.id ? { ...d, weekNumber: Number(e.target.value) } : d
                          )
                        )
                      }
                      className="w-full px-2 py-2 rounded-lg bg-card border border-hairline"
                    >
                      {Array.from({ length: bWeeks }, (_, i) => i + 1).map((w) => (
                        <option key={w} value={w}>
                          Mgg {w}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    aria-label="Hari sesi"
                    value={day.dayOfWeek}
                    onChange={(e) =>
                      setBDays((prev) =>
                        prev.map((d) =>
                          d.id === day.id ? { ...d, dayOfWeek: Number(e.target.value) } : d
                        )
                      )
                    }
                    className="w-full px-2 py-2 rounded-lg bg-card border border-hairline"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((dw) => (
                      <option key={dw} value={dw}>
                        {DAY_NAMES[dw]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Tipe latihan"
                    value={day.workoutType}
                    onChange={(e) =>
                      setBDays((prev) =>
                        prev.map((d) =>
                          d.id === day.id
                            ? { ...d, workoutType: e.target.value as WorkoutType }
                            : d
                        )
                      )
                    }
                    className="w-full px-2 py-2 rounded-lg bg-card border border-hairline"
                  >
                    {(Object.keys(WORKOUT_TYPE_LABELS) as WorkoutType[]).map((wt) => (
                      <option key={wt} value={wt}>
                        {WORKOUT_TYPE_LABELS[wt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="block">
                    <span className="block text-[10px] font-semibold text-muted mb-1">
                      Jarak (km)
                    </span>
                    <input
                      aria-label="Target jarak dalam km"
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={(day.targetDistanceM / 1000).toFixed(1)}
                      onChange={(e) =>
                        setBDays((prev) =>
                          prev.map((d) =>
                            d.id === day.id
                              ? { ...d, targetDistanceM: Math.round(Number(e.target.value) * 1000) }
                              : d
                          )
                        )
                      }
                      placeholder="km"
                      className="w-full px-2.5 py-2 rounded-lg bg-card border border-hairline tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[10px] font-semibold text-muted mb-1">
                      Pace (mnt/km)
                    </span>
                    <input
                      aria-label={`Target pace sesi ${day.title} dalam menit per km`}
                      type="number"
                      step="0.5"
                      min="3"
                      max="20"
                      value={((day.targetPaceSecPerKm || 420) / 60).toFixed(1)}
                      onChange={(e) => {
                        const mins = Math.min(20, Math.max(3, Number(e.target.value) || 7));
                        setBDays((prev) =>
                          prev.map((d) =>
                            d.id === day.id ? { ...d, targetPaceSecPerKm: Math.round(mins * 60) } : d
                          )
                        );
                      }}
                      className="w-full px-2.5 py-2 rounded-lg bg-card border border-hairline text-ink font-semibold tabular-nums"
                    />
                  </label>
                </div>

                {routes.length > 0 && (
                  <select
                    aria-label="Tautkan rute dari Peta"
                    value={day.linkedRouteId || ''}
                    onChange={(e) => {
                      const rid = e.target.value;
                      const found = routes.find((r) => r.id === rid);
                      setBDays((prev) =>
                        prev.map((d) =>
                          d.id === day.id
                            ? {
                                ...d,
                                linkedRouteId: rid || null,
                                targetDistanceM: found ? found.totalDistanceM : d.targetDistanceM,
                              }
                            : d
                        )
                      );
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-card border border-hairline text-xs"
                  >
                    <option value="">Tanpa rute (bebas)</option>
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({formatDistance(r.totalDistanceM)} • {r.checkpoints.length} CP)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSaveCustomProgram}
            className="btn-press w-full py-3 rounded-full bg-accent text-white text-sm font-bold cursor-pointer"
          >
            {editingProgramId ? 'Simpan Perubahan' : 'Simpan & Aktifkan'}
          </button>
        </div>
      )}
    </div>
  );
}
