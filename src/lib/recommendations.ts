import type {
  FitnessLevel,
  ProgramDay,
  TrainingGoal,
  TrainingProgram,
  WorkoutType,
} from '../types/domain';

export const GOAL_LABELS: Record<TrainingGoal, string> = {
  beginner_5k: '5K Pertama',
  fitness: 'Kebugaran & Konsistensi',
  stamina_10k: 'Stamina & 10K',
  speed_interval: 'Kecepatan & Interval',
  daily_walk: 'Jalan Sehat Harian',
};

export const LEVEL_LABELS: Record<FitnessLevel, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Mahir',
};

export const WORKOUT_TYPE_LABELS: Record<WorkoutType, string> = {
  easy: 'Lari Santai',
  walk: 'Jalan Kaki',
  interval: 'Interval',
  tempo: 'Tempo Run',
  long_run: 'Long Run',
  recovery: 'Pemulihan',
  rest: 'Istirahat',
};

export interface ProgramTemplate {
  key: string;
  title: string;
  description: string;
  goal: TrainingGoal;
  level: FitnessLevel;
  durationWeeks: number;
  daysPerWeek: number;
  tags: string[];
  basePaceSecPerKm: number;
  buildDays: (paceOffset: number) => ProgramDay[];
}

function makeDay(
  id: string,
  weekNumber: number,
  dayOfWeek: number,
  title: string,
  workoutType: WorkoutType,
  targetDistanceM: number,
  targetDurationS: number,
  targetPaceSecPerKm: number | null,
  notes: string
): ProgramDay {
  return {
    id,
    weekNumber,
    dayOfWeek,
    title,
    workoutType,
    targetDistanceM,
    targetDurationS,
    targetPaceSecPerKm,
    notes,
  };
}

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    key: 'jalan-jogging-4w',
    title: 'Mulai Jalan & Jogging 4 Minggu',
    description:
      'Transisi bertahap dari jalan cepat ke jogging 3 km tanpa berhenti. Cocok memakai rute gang & taman dekat rumah.',
    goal: 'fitness',
    level: 'beginner',
    durationWeeks: 4,
    daysPerWeek: 3,
    tags: ['Pemula', 'Jalan-Lari', 'Gang Sekitar'],
    basePaceSecPerKm: 480,
    buildDays: (offset) => {
      const days: ProgramDay[] = [];
      for (let w = 1; w <= 4; w++) {
        days.push(
          makeDay(`jj-w${w}-1`, w, 1, `Jalan Cepat + Jog ${w} km`, 'walk', (1.5 + w * 0.4) * 1000, (18 + w * 4) * 60, 540 + offset, 'Pemanasan 5 menit, selang-seling 2 menit jog / 2 menit jalan.'),
          makeDay(`jj-w${w}-3`, w, 3, 'Jogging Santai Terkontrol', 'easy', (1.8 + w * 0.5) * 1000, (20 + w * 5) * 60, 480 + offset, 'Jaga napas tetap bisa berbicara.'),
          makeDay(`jj-w${w}-6`, w, 6, 'Sesi Akhir Pekan', 'long_run', (2.2 + w * 0.6) * 1000, (25 + w * 6) * 60, 500 + offset, 'Gunakan checkpoint setiap 1 km untuk cek ritme.')
        );
      }
      return days;
    },
  },
  {
    key: 'first-5k-6w',
    title: 'Program 5K Pertama (6 Minggu)',
    description:
      'Rencana terstruktur untuk menyelesaikan lari 5 km pertamamu dengan nyaman dan bebas cedera.',
    goal: 'beginner_5k',
    level: 'beginner',
    durationWeeks: 6,
    daysPerWeek: 3,
    tags: ['Target 5K', 'Populer', '3x/Minggu'],
    basePaceSecPerKm: 420,
    buildDays: (offset) => {
      const days: ProgramDay[] = [];
      for (let w = 1; w <= 6; w++) {
        days.push(
          makeDay(`5k-w${w}-2`, w, 2, 'Easy Run Ritme Stabil', 'easy', (2.0 + w * 0.4) * 1000, (16 + w * 3) * 60, 430 + offset, 'Fokus pada langkah ringan dan konstan.'),
          makeDay(`5k-w${w}-4`, w, 4, w % 2 === 0 ? 'Progresi Ringan' : 'Interval 400 m', w % 2 === 0 ? 'tempo' : 'interval', (2.2 + w * 0.45) * 1000, (18 + w * 3) * 60, 390 + offset, 'Gunakan checkpoint interval untuk tanda mulai & selesai.'),
          makeDay(`5k-w${w}-7`, w, 7, w === 6 ? 'Uji Coba 5K Penuh!' : 'Long Run Bertahap', 'long_run', Math.min(5, 2.5 + w * 0.45) * 1000, (22 + w * 4) * 60, 440 + offset, w === 6 ? 'Mulai santai 1 km pertama, lalu stabil sampai finish!' : 'Bangun daya tahan secara santai.')
        );
      }
      return days;
    },
  },
  {
    key: 'daily-walk-4w',
    title: 'Jalan Sehat Harian (4 Minggu)',
    description:
      'Program jalan kaki ringan 4–5x per minggu untuk menjaga stamina, membakar kalori, dan memetakan rute lingkungan.',
    goal: 'daily_walk',
    level: 'beginner',
    durationWeeks: 4,
    daysPerWeek: 4,
    tags: ['Low Impact', 'Jalan Kaki', 'Santai'],
    basePaceSecPerKm: 660,
    buildDays: (offset) => {
      const days: ProgramDay[] = [];
      for (let w = 1; w <= 4; w++) {
        days.push(
          makeDay(`dw-w${w}-1`, w, 1, 'Jalan Pagi Segar', 'walk', (2.5 + w * 0.3) * 1000, (28 + w * 3) * 60, 660 + offset, 'Langkah mantap dan postur tegak.'),
          makeDay(`dw-w${w}-3`, w, 3, 'Jalan Cepat Selingan', 'walk', (2.8 + w * 0.3) * 1000, (30 + w * 3) * 60, 610 + offset, 'Percepat tempo setiap melewati checkpoint.'),
          makeDay(`dw-w${w}-5`, w, 5, 'Jalan Pemulihan Sore', 'recovery', (2.0 + w * 0.2) * 1000, (24 + w * 2) * 60, 700 + offset, 'Nikmati suasana rute sekitar.'),
          makeDay(`dw-w${w}-7`, w, 7, 'Eksplor Rute Baru', 'walk', (3.5 + w * 0.5) * 1000, (40 + w * 5) * 60, 650 + offset, 'Ukur rute gang baru dan tandai checkpoint.')
        );
      }
      return days;
    },
  },
  {
    key: 'stamina-10k-8w',
    title: 'Menuju 10K Stabil (8 Minggu)',
    description:
      'Kombinasi Easy Run, Tempo, dan Long Run mingguan untuk kamu yang sudah nyaman lari 5 km.',
    goal: 'stamina_10k',
    level: 'intermediate',
    durationWeeks: 8,
    daysPerWeek: 4,
    tags: ['Target 10K', 'Menengah', '4x/Minggu'],
    basePaceSecPerKm: 375,
    buildDays: (offset) => {
      const days: ProgramDay[] = [];
      for (let w = 1; w <= 8; w++) {
        days.push(
          makeDay(`10k-w${w}-2`, w, 2, 'Easy Run Dasar', 'easy', (4 + w * 0.35) * 1000, (28 + w * 2) * 60, 390 + offset, 'Tetap santai di zona aerobik.'),
          makeDay(`10k-w${w}-4`, w, 4, 'Tempo Run Menengah', 'tempo', (4 + w * 0.4) * 1000, (26 + w * 2) * 60, 345 + offset, 'Jaga pace stabil setelah 1 km pemanasan.'),
          makeDay(`10k-w${w}-5`, w, 5, 'Recovery Jog', 'recovery', 3500, 25 * 60, 420 + offset, 'Fokus pemulihan kaki.'),
          makeDay(`10k-w${w}-7`, w, 7, w === 8 ? 'Target 10K!' : 'Long Run Akhir Pekan', 'long_run', Math.min(10, 5.5 + w * 0.6) * 1000, (38 + w * 4) * 60, 400 + offset, 'Bawa air & tandai pos water station.')
        );
      }
      return days;
    },
  },
  {
    key: 'speed-interval-4w',
    title: 'Kecepatan & Interval Checkpoint (4 Minggu)',
    description:
      'Memanfaatkan checkpoint di sepanjang rute sebagai patokan repetisi cepat-lambat untuk meningkatkan pace.',
    goal: 'speed_interval',
    level: 'advanced',
    durationWeeks: 4,
    daysPerWeek: 4,
    tags: ['Kecepatan', 'Interval', 'Checkpoint'],
    basePaceSecPerKm: 325,
    buildDays: (offset) => {
      const days: ProgramDay[] = [];
      for (let w = 1; w <= 4; w++) {
        days.push(
          makeDay(`sp-w${w}-2`, w, 2, `Interval ${3 + w}×400m`, 'interval', (4.5 + w * 0.3) * 1000, 32 * 60, 295 + offset, 'Sprint terkendali antar checkpoint, jog ringan sebagai jeda.'),
          makeDay(`sp-w${w}-4`, w, 4, 'Tempo Berkecepatan', 'tempo', (5 + w * 0.4) * 1000, 30 * 60, 325 + offset, 'Pertahankan split per km merata.'),
          makeDay(`sp-w${w}-5`, w, 5, 'Easy Aerobic', 'easy', 4000, 28 * 60, 395 + offset, 'Jaga otot tetap segar.'),
          makeDay(`sp-w${w}-7`, w, 7, 'Long Progression Run', 'long_run', (6 + w * 0.7) * 1000, (38 + w * 4) * 60, 355 + offset, '2 km terakhir naikkan kecepatan bertahap.')
        );
      }
      return days;
    },
  },
];

export interface RecommendationInput {
  goal: TrainingGoal;
  level: FitnessLevel;
  daysPerWeek: number;
  recentAvgPaceSecPerKm?: number | null;
}

export interface RecommendedProgramResult {
  template: ProgramTemplate;
  matchScore: number;
  reason: string;
  suggestedPaceSecPerKm: number;
}

export function recommendPrograms(input: RecommendationInput): RecommendedProgramResult[] {
  const levelRank: Record<FitnessLevel, number> = { beginner: 1, intermediate: 2, advanced: 3 };

  const scored = PROGRAM_TEMPLATES.map((template) => {
    let score = 50;
    const reasons: string[] = [];

    if (template.goal === input.goal) {
      score += 35;
      reasons.push(`Sesuai tujuan ${GOAL_LABELS[input.goal]}`);
    }

    const levelDiff = Math.abs(levelRank[template.level] - levelRank[input.level]);
    if (levelDiff === 0) {
      score += 20;
      reasons.push(`Pas untuk level ${LEVEL_LABELS[input.level]}`);
    } else if (levelDiff === 1) {
      score += 8;
    } else {
      score -= 10;
    }

    const dayDiff = Math.abs(template.daysPerWeek - input.daysPerWeek);
    if (dayDiff === 0) {
      score += 12;
      reasons.push(`${template.daysPerWeek} hari/minggu cocok dengan jadwalmu`);
    } else if (dayDiff === 1) {
      score += 5;
    } else {
      score -= 6;
    }

    const pace = input.recentAvgPaceSecPerKm
      ? Math.round((template.basePaceSecPerKm + input.recentAvgPaceSecPerKm) / 2)
      : template.basePaceSecPerKm;

    return {
      template,
      matchScore: Math.min(99, Math.max(40, score)),
      reason: reasons.length > 0 ? reasons.join(' • ') : 'Alternatif bagus untuk variasi latihan',
      suggestedPaceSecPerKm: pace,
    };
  });

  return scored.sort((a, b) => b.matchScore - a.matchScore);
}

export function instantiateProgramFromTemplate(
  template: ProgramTemplate,
  userId: string,
  paceOverrideSecPerKm?: number,
  linkedRouteId?: string | null
): TrainingProgram {
  const offset = paceOverrideSecPerKm ? paceOverrideSecPerKm - template.basePaceSecPerKm : 0;
  const now = new Date().toISOString();
  const days = template.buildDays(Math.round(offset));
  // Rute & checkpoint dari menu Peta ditautkan ke semua sesi latihan (bukan hari istirahat).
  if (linkedRouteId) {
    for (const day of days) {
      if (day.workoutType !== 'rest') {
        day.linkedRouteId = linkedRouteId;
      }
    }
  }
  return {
    id: crypto.randomUUID(),
    userId,
    title: template.title,
    description: template.description,
    goal: template.goal,
    level: template.level,
    durationWeeks: template.durationWeeks,
    days,
    isActive: true,
    startDate: now.slice(0, 10),
    createdAt: now,
    updatedAt: now,
    synced: false,
  };
}
