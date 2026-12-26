import { describe, expect, it } from 'vitest';
import {
  instantiateProgramFromTemplate,
  recommendPrograms,
} from '../src/lib/recommendations';

describe('training recommendations', () => {
  it('ranks beginner 5K program first for matching profile', () => {
    const recs = recommendPrograms({
      goal: 'beginner_5k',
      level: 'beginner',
      daysPerWeek: 3,
      recentAvgPaceSecPerKm: 430,
    });
    expect(recs[0].template.key).toBe('first-5k-6w');
    expect(recs[0].matchScore).toBeGreaterThan(recs[1].matchScore);
  });

  it('ranks speed interval program first for advanced speed goal', () => {
    const recs = recommendPrograms({
      goal: 'speed_interval',
      level: 'advanced',
      daysPerWeek: 4,
    });
    expect(recs[0].template.key).toBe('speed-interval-4w');
  });

  it('instantiates a complete active training program from template', () => {
    const recs = recommendPrograms({
      goal: 'daily_walk',
      level: 'beginner',
      daysPerWeek: 4,
    });
    const prog = instantiateProgramFromTemplate(recs[0].template, 'user-1');
    expect(prog.isActive).toBe(true);
    expect(prog.days.length).toBeGreaterThan(0);
    expect(prog.userId).toBe('user-1');
  });

  it('menautkan rute checkpoint ke semua hari latihan (bukan hari istirahat)', () => {
    const recs = recommendPrograms({
      goal: 'beginner_5k',
      level: 'beginner',
      daysPerWeek: 3,
    });
    const template = recs[0].template;
    const baseline = instantiateProgramFromTemplate(template, 'user-1');
    const paceOverride = template.basePaceSecPerKm - 30;
    const prog = instantiateProgramFromTemplate(template, 'user-1', paceOverride, 'route-xyz');

    const trainingDays = prog.days.filter((d) => d.workoutType !== 'rest');
    const restDays = prog.days.filter((d) => d.workoutType === 'rest');
    expect(trainingDays.length).toBeGreaterThan(0);
    expect(trainingDays.every((d) => d.linkedRouteId === 'route-xyz')).toBe(true);
    expect(restDays.every((d) => d.linkedRouteId === undefined)).toBe(true);

    // Override pace menggeser target pace hari latihan relatif terhadap base pace template
    prog.days.forEach((day, idx) => {
      if (day.workoutType === 'rest') return;
      const basePace = baseline.days[idx].targetPaceSecPerKm;
      if (basePace != null) {
        expect(day.targetPaceSecPerKm).toBe(basePace - 30);
      }
    });
  });
});
