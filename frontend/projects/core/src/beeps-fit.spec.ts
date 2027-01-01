import { describe, expect, it } from 'vitest';
import { intervalBeep } from './beeps';
import { fitCrc, fitFileName, sessionToFit } from './fit-export';
import type { Session, SessionPoint, Workout } from './model';
import { RAMP_TEST, freeRideWorkout } from './workouts';

const W: Workout = {
  id: 'essai',
  name: 'Essai',
  description: '',
  category: 'seance',
  segments: [
    { durationSec: 60, start: 0.5, mode: 'erg', label: 'Échauffement' },
    { durationSec: 30, start: 1.1, mode: 'erg', label: 'Effort' },
    { durationSec: 4, start: 1.5, mode: 'erg', label: 'Sprint' },
    { durationSec: 60, start: 0.5, mode: 'erg', label: 'Retour au calme' },
  ],
} as Workout;

describe('bips avant les intervalles', () => {
  it('décompte de T−5 à T−1 puis bip long au changement', () => {
    const beeps = Array.from({ length: 60 }, (_, s) => intervalBeep(W, 0, s, false));
    expect(beeps.filter(Boolean)).toEqual(['short', 'short', 'short', 'short', 'short']);
    expect(beeps.slice(55)).toEqual(['short', 'short', 'short', 'short', 'short']);
    expect(intervalBeep(W, 1, 0, true)).toBe('long');
  });

  it('pas de décompte sur un segment trop court, ni en sortie libre', () => {
    expect([0, 1, 2, 3].map((s) => intervalBeep(W, 2, s, false))).toEqual([null, null, null, null]);
    const free = freeRideWorkout(150);
    expect(intervalBeep(free, 0, free.segments[0].durationSec - 2, false)).toBeNull();
    expect(intervalBeep(free, 1, 0, true)).toBeNull();
  });

  it('rampe : seulement le début et la fin', () => {
    const first = RAMP_TEST.segments.findIndex((s) => s.kind === 'test');
    const warm = RAMP_TEST.segments[first - 1];
    // Décompte avant le début de la rampe, bip long en y entrant.
    expect(intervalBeep(RAMP_TEST, first - 1, warm.durationSec - 3, false)).toBe('short');
    expect(intervalBeep(RAMP_TEST, first, 0, true, first - 1)).toBe('long');
    // Aucun bip entre deux paliers.
    const step = RAMP_TEST.segments[first];
    expect(intervalBeep(RAMP_TEST, first, step.durationSec - 3, false)).toBeNull();
    expect(intervalBeep(RAMP_TEST, first + 1, 0, true, first)).toBeNull();
    // Fin de la rampe (arrêt au décrochage) : bip long en passant au retour au calme.
    const cool = RAMP_TEST.segments.findIndex((s, i) => i > first && s.kind !== 'test');
    expect(intervalBeep(RAMP_TEST, cool, 0, true, first + 7)).toBe('long');
  });
});

/** Lecteur FIT minimal pour les tests : messages décodés (champs numériques, petit boutiste). */
function decodeFit(bytes: Uint8Array): { global: number; fields: Record<number, number> }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = 14 + view.getUint32(4, true);
  const defs = new Map<number, { global: number; fields: [number, number][] }>();
  const out: { global: number; fields: Record<number, number> }[] = [];
  let p = 14;
  while (p < end) {
    const h = bytes[p++];
    const local = h & 0x0f;
    if (h & 0x40) {
      const global = view.getUint16(p + 2, true);
      const n = bytes[p + 4];
      p += 5;
      const fields: [number, number][] = [];
      for (let i = 0; i < n; i++, p += 3) fields.push([bytes[p], bytes[p + 1]]);
      defs.set(local, { global, fields });
    } else {
      const d = defs.get(local)!;
      const fields: Record<number, number> = {};
      for (const [num, size] of d.fields) {
        fields[num] = size === 1 ? bytes[p] : size === 2 ? view.getUint16(p, true) : view.getUint32(p, true);
        p += size;
      }
      out.push({ global: d.global, fields });
    }
  }
  return out;
}

describe('export FIT des séances', () => {
  const session = {
    id: 's1',
    startedAt: '2027-01-02T17:30:00.000Z',
    endedAt: '2027-01-02T18:00:00.000Z',
    workoutId: 'essai',
    workoutName: 'Essai',
    category: 'seance',
    ftp: 200,
    weightKg: 75,
    status: 'completed',
    summary: {
      durationSec: 154,
      avgPower: 180,
      maxPower: 300,
      normalizedPower: 195,
      intensityFactor: 0.975,
      tss: 4.1,
      workKj: 28,
      avgCadence: 90,
      avgHr: 140,
      maxHr: 165,
      zones: [],
    },
    testResult: null,
    feeling: null,
    note: '',
    intensity: 1,
    syncStatus: 'local',
  } as unknown as Session;
  const points: SessionPoint[] = Array.from({ length: 154 }, (_, t) => ({
    t,
    power: t === 10 ? null : 150 + (t % 30),
    cadence: 90,
    hr: 130 + Math.floor(t / 10),
    target: 160,
    seg: t < 60 ? 0 : t < 90 ? 1 : t < 94 ? 2 : 3,
  }));

  it('écrit un fichier FIT valide (en-tête, CRC) avec points, tours, session et activité', () => {
    const f = sessionToFit(session, points);
    const view = new DataView(f.buffer);
    expect(String.fromCharCode(...f.slice(8, 12))).toBe('.FIT');
    expect(view.getUint16(12, true)).toBe(fitCrc(f, 0, 12));
    expect(fitCrc(f)).toBe(0); // le CRC final rend le fichier entier « nul »
    const msgs = decodeFit(f);
    const by = (g: number) => msgs.filter((m) => m.global === g);
    expect(by(0)[0].fields[0]).toBe(4); // fichier d'activité
    const records = by(20);
    expect(records.length).toBe(154);
    const start = Date.parse(session.startedAt) / 1000 - 631065600;
    expect(records[0].fields[253]).toBe(start);
    expect(records[5].fields[7]).toBe(155);
    expect(records[10].fields[7]).toBe(0xffff); // puissance manquante
    expect(records[20].fields[3]).toBe(132);
    const laps = by(19);
    expect(laps.map((l) => l.fields[7] / 1000)).toEqual([60, 30, 4, 60]);
    const s = by(18)[0].fields;
    expect(s[6]).toBe(6); // home trainer
    expect(s[7]).toBe(154000);
    expect(s[34]).toBe(195);
    expect(s[35]).toBe(41);
    expect(s[36]).toBe(975);
    expect(s[45]).toBe(200);
    expect(s[26]).toBe(4);
    expect(by(34)[0].fields[1]).toBe(1);
  });

  it('ajoute distance, vitesse et altitude virtuelles pour un circuit', () => {
    const ride = { ...session, course: { courseId: 'c', courseName: 'C', lengthM: 1000, gainM: 20, distanceM: 1000, completed: true, timeSec: 120, feltPct: 100, riderKg: 75 } } as Session;
    const pts = points.slice(0, 120).map((p) => ({ ...p, seg: 0, dist: p.t * 8.3, speed: 30, grade: 2 }));
    const msgs = decodeFit(sessionToFit(ride, pts, { elevationAt: (d) => 10 + d * 0.02 }));
    const rec = msgs.filter((m) => m.global === 20);
    expect(rec[100].fields[5]).toBe(Math.round(100 * 8.3 * 100));
    expect(rec[100].fields[73]).toBe(Math.round((30 / 3.6) * 1000));
    expect(rec[100].fields[78] / 5 - 500).toBeCloseTo(10 + 830 * 0.02, 1);
    const s = msgs.find((m) => m.global === 18)!.fields;
    expect(s[6]).toBe(58); // activité virtuelle
    expect(s[9]).toBe(100000);
    expect(s[22]).toBeGreaterThan(15);
  });

  it('propose un nom de fichier daté', () => {
    expect(fitFileName(session)).toBe('gruppetto-2027-01-02-17h30.fit');
  });
});
