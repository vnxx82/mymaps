import { describe, expect, it } from 'vitest';
import {
  MANEUVER_APPROACH_DISTANCE_M,
  MANEUVER_IMMEDIATE_DISTANCE_M,
  buildManeuverAnnouncement,
  formatSpokenDistance,
  nextManeuverCue,
} from '../src/lib/navigationVoice';
import type { RouteManeuver } from '../src/types/domain';

const rightTurn: RouteManeuver = {
  index: 1,
  lat: -6.1961,
  lng: 106.8297,
  instruction: 'Belok kanan',
  distanceM: 130,
  streetName: 'Jalan Melati',
  type: 'right',
};

const arriveManeuver: RouteManeuver = {
  index: 2,
  lat: -6.1965,
  lng: 106.8286,
  instruction: 'Tiba di tujuan',
  distanceM: 0,
  type: 'arrive',
};

const startManeuver: RouteManeuver = { ...rightTurn, index: 0, type: 'start' };

describe('panduan suara arah maneuver', () => {
  it('membulatkan jarak yang diucapkan dengan nyaman', () => {
    expect(formatSpokenDistance(82)).toBe('80 meter');
    expect(formatSpokenDistance(126)).toBe('150 meter');
    expect(formatSpokenDistance(1240)).toBe('1,2 kilometer');
    expect(formatSpokenDistance(0)).toBe('beberapa meter');
  });

  it('menyusun kalimat "sejauh ... belok kanan/kiri ke ..."', () => {
    expect(buildManeuverAnnouncement(rightTurn, 82)).toBe(
      'Sejauh 80 meter, belok kanan ke Jalan Melati.'
    );
    expect(buildManeuverAnnouncement(rightTurn, 20, true)).toBe(
      'Sekarang, belok kanan ke Jalan Melati.'
    );
    expect(buildManeuverAnnouncement({ ...rightTurn, type: 'left', streetName: undefined }, 60)).toBe(
      'Sejauh 60 meter, belok kiri.'
    );
    expect(buildManeuverAnnouncement({ ...rightTurn, type: 'uturn' }, 50, true)).toBe(
      'Sekarang, putar balik.'
    );
  });

  it('mengumumkan tujuan saat mendekat dan saat tiba', () => {
    expect(buildManeuverAnnouncement(arriveManeuver, 120)).toBe(
      'Sejauh 100 meter lagi, kamu akan tiba di tujuan.'
    );
    expect(buildManeuverAnnouncement(arriveManeuver, 10, true)).toBe(
      'Kamu telah tiba di tujuan.'
    );
  });

  it('tidak mengumumkan maneuver start', () => {
    expect(buildManeuverAnnouncement(startManeuver, 50)).toBeNull();
    expect(
      nextManeuverCue({
        maneuver: startManeuver,
        distanceM: 20,
        maneuverIndex: 0,
        lastAnnouncedIndex: -1,
        lastAnnouncedStage: null,
      })
    ).toBeNull();
  });

  it('mengumumkan tahap mendekat (<=150 m) lalu tahap sekarang (<=35 m) satu kali', () => {
    expect(MANEUVER_APPROACH_DISTANCE_M).toBe(150);
    expect(MANEUVER_IMMEDIATE_DISTANCE_M).toBe(35);

    // Masih jauh
    expect(
      nextManeuverCue({
        maneuver: rightTurn,
        distanceM: 200,
        maneuverIndex: 1,
        lastAnnouncedIndex: -1,
        lastAnnouncedStage: null,
      })
    ).toBeNull();

    // Tahap mendekat
    const approach = nextManeuverCue({
      maneuver: rightTurn,
      distanceM: 120,
      maneuverIndex: 1,
      lastAnnouncedIndex: -1,
      lastAnnouncedStage: null,
    });
    expect(approach).toEqual({
      maneuverIndex: 1,
      stage: 'approach',
      text: 'Sejauh 100 meter, belok kanan ke Jalan Melati.',
    });

    // Tidak diulang pada tahap mendekat
    expect(
      nextManeuverCue({
        maneuver: rightTurn,
        distanceM: 90,
        maneuverIndex: 1,
        lastAnnouncedIndex: 1,
        lastAnnouncedStage: 'approach',
      })
    ).toBeNull();

    // Tahap sekarang
    const now = nextManeuverCue({
      maneuver: rightTurn,
      distanceM: 25,
      maneuverIndex: 1,
      lastAnnouncedIndex: 1,
      lastAnnouncedStage: 'approach',
    });
    expect(now).toEqual({
      maneuverIndex: 1,
      stage: 'now',
      text: 'Sekarang, belok kanan ke Jalan Melati.',
    });

    // Tidak diulang lagi
    expect(
      nextManeuverCue({
        maneuver: rightTurn,
        distanceM: 10,
        maneuverIndex: 1,
        lastAnnouncedIndex: 1,
        lastAnnouncedStage: 'now',
      })
    ).toBeNull();
  });

  it('langsung mengumumkan "Sekarang" bila jarak sudah <=35 m tanpa tahap mendekat', () => {
    const cue = nextManeuverCue({
      maneuver: rightTurn,
      distanceM: 20,
      maneuverIndex: 1,
      lastAnnouncedIndex: 1,
      lastAnnouncedStage: 'approach',
    });
    expect(cue?.stage).toBe('now');

    // Indeks maneuver berbeda dianggap pengumuman baru
    const cueNew = nextManeuverCue({
      maneuver: rightTurn,
      distanceM: 80,
      maneuverIndex: 2,
      lastAnnouncedIndex: 1,
      lastAnnouncedStage: 'now',
    });
    expect(cueNew?.stage).toBe('approach');
    expect(cueNew?.maneuverIndex).toBe(2);
  });
});
