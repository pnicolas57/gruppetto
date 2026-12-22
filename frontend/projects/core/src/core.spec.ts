import { describe, expect, it } from 'vitest';
import {
  ErgReleaseGuard,
  LowCadenceDetector,
  RAMP_TEST,
  SessionPoint,
  TEST_20MIN,
  WORKOUTS,
  PROGRAMS,
  countsAsDone,
  duplicateProgram,
  nextSlot,
  programCompletion,
  programStats,
  setSlot,
  validateProgram,
  analyzeDifficulty,
  blocksDuration,
  blocksToSegments,
  customToWorkout,
  duplicateWorkout,
  expandWorkout,
  newCustomWorkout,
  segmentsToBlocks,
  validateCustomWorkout,
  bestAverage,
  findWorkout,
  levelForScore,
  rateWorkout,
  workoutRating,
  compareVersions,
  computeFtpTest,
  estimateStartingFtp,
  exportSessionForClaude,
  formatDuration,
  ftmsCommands,
  nextAfterTest,
  normalizedPower,
  parseControlPointResponse,
  parseHeartRate,
  parseIndoorBikeData,
  segmentTarget,
  summarize,
  trainingStressScore,
  workoutDuration,
  zoneFor,
} from './index';

const view = (...b: number[]) => new DataView(new Uint8Array(b).buffer);

function points(powers: number[], seg = 0, cadence = 85): SessionPoint[] {
  return powers.map((p, t) => ({ t, power: p, cadence, hr: 120, target: p, seg }));
}

describe('bibliothèque de séances', () => {
  it('contient 60 séances aux identifiants uniques', () => {
    expect(WORKOUTS.length).toBe(60);
    expect(new Set(WORKOUTS.map((w) => w.id)).size).toBe(60);
  });

  it('propose des séances de 20 à 90 minutes', () => {
    for (const w of WORKOUTS) {
      const m = workoutDuration(w) / 60;
      expect(m, w.id).toBeGreaterThanOrEqual(20);
      expect(m, w.id).toBeLessThanOrEqual(90);
    }
  });

  it('a une note de référence cohérente avec son niveau', () => {
    for (const w of WORKOUTS) {
      expect(w.rating?.source, w.id).toBe('claude');
      expect(w.rating!.level, w.id).toBe(levelForScore(w.rating!.score));
    }
  });

  it('couvre les 4 niveaux avec au moins 12 séances chacun', () => {
    for (const level of [1, 2, 3, 4]) {
      expect(WORKOUTS.filter((w) => w.rating!.level === level).length, `niveau ${level}`).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('difficulté', () => {
  it("l'algorithme retrouve le niveau de chaque séance de référence (écart de note ≤ 12)", () => {
    for (const w of WORKOUTS) {
      const d = analyzeDifficulty(w);
      expect(d.level, `${w.id} : algo ${d.score}, Claude ${w.rating!.score}`).toBe(w.rating!.level);
      expect(Math.abs(d.score - w.rating!.score), w.id).toBeLessThanOrEqual(12);
    }
  });

  it('note toujours plus haut la version plus longue ou plus dure d\'une même séance', () => {
    const pairs: [string, string][] = [
      ['sweetspot-90', 'sweetspot-3x15'],
      ['sweetspot-3x15', 'sweetspot-3x10'],
      ['sweetspot-2x20', 'sweetspot-2x15'],
      ['seuil-3x15', 'seuil-2x20'],
      ['seuil-2x20', 'seuil-4x6'],
      ['endurance-90', 'endurance-75'],
      ['endurance-75', 'endurance-60'],
      ['endurance-60', 'endurance-facile-40'],
      ['billat-30-30-3x10', 'trente-trente'],
      ['quarante-vingt', 'quarante-vingt-doux'],
      ['overunder-3x12', 'overunder-3x9'],
      ['tempo-1x45', 'tempo-continu-45'],
      ['norvegien-4x4', 'vo2-8x1'],
    ];
    for (const [harder, easier] of pairs) {
      expect(analyzeDifficulty(findWorkout(harder)!).score, `${harder} > ${easier}`).toBeGreaterThan(
        analyzeDifficulty(findWorkout(easier)!).score,
      );
    }
  });

  it('classe les notes dans les 4 niveaux', () => {
    expect(levelForScore(0)).toBe(1);
    expect(levelForScore(25)).toBe(1);
    expect(levelForScore(26)).toBe(2);
    expect(levelForScore(51)).toBe(3);
    expect(levelForScore(76)).toBe(4);
    expect(levelForScore(100)).toBe(4);
  });

  it('note plus durement une séance plus intense ou plus longue', () => {
    const base = findWorkout('endurance-30')!;
    const harder = { ...base, segments: base.segments.map((s) => ({ ...s, start: s.start * 1.3 })) };
    const longer = { ...base, segments: [...base.segments, ...base.segments] };
    expect(analyzeDifficulty(harder).score).toBeGreaterThan(analyzeDifficulty(base).score);
    expect(analyzeDifficulty(longer).score).toBeGreaterThan(analyzeDifficulty(base).score);
  });

  it("note automatiquement une séance sans note de référence", () => {
    const { rating, ...imported } = findWorkout('seuil-4x6')!;
    const auto = workoutRating(imported);
    expect(auto.source).toBe('auto');
    expect(auto.level).toBe(3);
    expect(rateWorkout(imported).score).toBe(analyzeDifficulty(imported).score);
  });
});

describe('cibles', () => {
  it('calcule une cible en % de FTP avec intensité', () => {
    expect(segmentTarget({ durationSec: 60, start: 0.6, kind: 'steady', label: '' }, 10, 200)).toBe(120);
    expect(segmentTarget({ durationSec: 60, start: 0.6, kind: 'steady', label: '' }, 10, 200, 0.95)).toBe(114);
  });

  it('interpole une progression', () => {
    const seg = { durationSec: 100, start: 0.4, end: 0.6, kind: 'warmup' as const, label: '' };
    expect(segmentTarget(seg, 0, 100)).toBe(40);
    expect(segmentTarget(seg, 50, 100)).toBe(50);
    expect(segmentTarget(seg, 100, 100)).toBe(60);
  });

  it('utilise des watts absolus pour la rampe, sans intensité', () => {
    const palier3 = RAMP_TEST.segments[3];
    expect(segmentTarget(palier3, 0, 150, 0.9)).toBe(140);
  });

  it('renvoie null en mode libre', () => {
    const free = TEST_20MIN.segments.find((s) => s.mode === 'free')!;
    expect(segmentTarget(free, 0, 150)).toBeNull();
  });

  it('saute au retour au calme à la fin du test', () => {
    const idx = nextAfterTest(RAMP_TEST, 5);
    expect(RAMP_TEST.segments[idx].kind).toBe('cooldown');
  });
});

describe('détecteurs', () => {
  it('arrête la rampe après 10 s sous 50 rpm', () => {
    const d = new LowCadenceDetector(50, 10);
    expect(d.update(0, 45)).toBe(false);
    expect(d.update(5, 40)).toBe(false);
    expect(d.update(6, 60)).toBe(false);
    expect(d.update(7, 40)).toBe(false);
    expect(d.update(17, 40)).toBe(true);
  });

  it('relâche et rétablit le mode ERG selon la cadence', () => {
    const g = new ErgReleaseGuard();
    expect(g.update(0, 80)).toBe(false);
    expect(g.update(1, 30)).toBe(false);
    expect(g.update(3, 30)).toBe(true);
    expect(g.isReleased).toBe(true);
    expect(g.update(4, 55)).toBe(false);
    expect(g.update(6, 55)).toBe(true);
    expect(g.isReleased).toBe(false);
  });
});

describe('métriques', () => {
  it('puissance normalisée = moyenne pour un effort constant', () => {
    expect(Math.round(normalizedPower(Array(600).fill(150)))).toBe(150);
  });

  it('puissance normalisée > moyenne pour un effort variable', () => {
    const p = Array.from({ length: 600 }, (_, i) => (Math.floor(i / 60) % 2 ? 250 : 100));
    expect(normalizedPower(p)).toBeGreaterThan(175);
  });

  it('TSS = 100 pour 1 h à la FTP', () => {
    expect(Math.round(trainingStressScore(3600, 200, 200))).toBe(100);
  });

  it('meilleure moyenne glissante', () => {
    expect(bestAverage([100, 100, 300, 300, 100], 2)).toBe(300);
    expect(bestAverage([100], 60)).toBe(0);
  });

  it('zones', () => {
    expect(zoneFor(50, 100).zone).toBe(1);
    expect(zoneFor(60, 100).zone).toBe(2);
    expect(zoneFor(100, 100).zone).toBe(4);
    expect(zoneFor(200, 100).zone).toBe(7);
  });

  it('résumé de séance', () => {
    const s = summarize(points(Array(1200).fill(100)), 160);
    expect(s.durationSec).toBe(1200);
    expect(s.avgPower).toBe(100);
    expect(s.normalizedPower).toBe(100);
    expect(s.avgCadence).toBe(85);
    expect(s.zones.reduce((a, z) => a + z.seconds, 0)).toBe(1200);
    expect(s.zones[1].seconds).toBe(1200);
  });

  it('FTP de départ prudente', () => {
    expect(estimateStartingFtp(null)).toBe(120);
    expect(estimateStartingFtp(100)).toBe(140);
  });
});

describe('tests FTP', () => {
  it('rampe : meilleure minute × 0,75', () => {
    // Échauffement (segment 0) puis 3 paliers de 60 s : 100, 120, 140 W.
    const pts: SessionPoint[] = [
      ...points(Array(600).fill(70), 0),
      ...points(Array(60).fill(100), 1),
      ...points(Array(60).fill(120), 2),
      ...points(Array(60).fill(140), 3),
    ].map((p, t) => ({ ...p, t }));
    const r = computeFtpTest(RAMP_TEST, pts)!;
    expect(r.measured).toBe(140);
    expect(r.ftp).toBe(105);
    expect(r.valid).toBe(true);
  });

  it('rampe trop courte = non valide', () => {
    expect(computeFtpTest(RAMP_TEST, points(Array(60).fill(100), 1))!.valid).toBe(false);
  });

  it('20 min : moyenne × 0,95', () => {
    const testSeg = TEST_20MIN.segments.findIndex((s) => s.kind === 'test');
    const r = computeFtpTest(TEST_20MIN, points(Array(1200).fill(200), testSeg))!;
    expect(r.ftp).toBe(190);
    expect(r.valid).toBe(true);
  });
});

describe('FTMS', () => {
  it('décode Indoor Bike Data (vitesse, cadence, puissance)', () => {
    // flags = 0x0044 : cadence (bit 2) + puissance (bit 6), vitesse présente (bit 0 à 0)
    const d = parseIndoorBikeData(view(0x44, 0x00, 0xc4, 0x09, 0xaa, 0x00, 0x96, 0x00));
    expect(d.speedKmh).toBe(25);
    expect(d.cadence).toBe(85);
    expect(d.power).toBe(150);
  });

  it('décode la fréquence cardiaque 8 et 16 bits', () => {
    expect(parseHeartRate(view(0x00, 0x8c))).toBe(140);
    expect(parseHeartRate(view(0x01, 0x2c, 0x01))).toBe(300);
  });

  it('encode les commandes', () => {
    const p = ftmsCommands.setTargetPower(150);
    expect([p.getUint8(0), p.getInt16(1, true)]).toEqual([0x05, 150]);
    const s = ftmsCommands.setSimulation(2.5);
    expect(s.getUint8(0)).toBe(0x11);
    expect(s.getInt16(3, true)).toBe(250);
    expect(s.getUint8(5)).toBe(40);
    expect(s.getUint8(6)).toBe(51);
  });

  it('décode une réponse du point de contrôle', () => {
    expect(parseControlPointResponse(view(0x80, 0x05, 0x01))).toEqual({ requestOpCode: 5, result: 1 });
    expect(parseControlPointResponse(view(0x05, 0x01))).toBeNull();
  });
});

describe('divers', () => {
  it('formate les durées', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('compare les versions', () => {
    expect(compareVersions('v0.2.0', '0.1.9')).toBeGreaterThan(0);
    expect(compareVersions('v1.0.0', 'v1.0.0')).toBe(0);
    expect(compareVersions('v1.0.0', 'v1.0.10')).toBeLessThan(0);
  });

  it("n'ajoute pas de contexte personnel s'il n'est pas renseigné", () => {
    const summary = summarize(points(Array(60).fill(80)), 130);
    const text = exportSessionForClaude(
      {
        id: 'y', startedAt: '2026-12-18T18:00:00Z', endedAt: null, workoutId: 'decouverte-20',
        workoutName: 'Découverte', category: 'seance', ftp: 130, weightKg: null, status: 'done',
        summary, testResult: null, feeling: null, note: '', intensity: 1, syncStatus: 'local',
      },
      { previousWeek: [], ftp30DaysAgo: null },
    );
    expect(text).not.toContain('Contexte');
    expect(text).not.toContain('surpoids');
  });

  it("produit un export lisible pour Claude", () => {
    const summary = summarize(points(Array(1500).fill(80)), 130);
    const text = exportSessionForClaude(
      {
        id: 'x',
        startedAt: '2026-12-18T18:00:00Z',
        endedAt: null,
        workoutId: 'endurance-douce-25',
        workoutName: 'Endurance douce',
        category: 'seance',
        ftp: 130,
        weightKg: 95,
        status: 'done',
        summary,
        testResult: null,
        feeling: 2,
        note: 'Bonnes jambes',
        intensity: 0.95,
        syncStatus: 'local',
      },
      { previousWeek: [], ftp30DaysAgo: 120, userContext: 'Je reprends le vélo en douceur.' },
    );
    expect(text).toContain('FTP utilisée : 130 W');
    expect(text).toContain('Sensation : 2/5 (Facile)');
    expect(text).toContain('Intensité ajustée pendant la séance : -5 %');
    expect(text).toContain('120 W → 130 W (+10 W)');
    expect(text).toContain('Contexte : Je reprends le vélo en douceur.');
    expect(text).toContain('Difficulté : niveau 1 Facile (note 16/100)');
  });
});

describe('séances perso', () => {
  it('reconstruit exactement le profil de chaque séance livrée après duplication', () => {
    for (const w of WORKOUTS) {
      const blocks = segmentsToBlocks(w.segments);
      const rebuilt = { ...w, segments: blocksToSegments(blocks) };
      expect(expandWorkout(rebuilt), w.id).toEqual(expandWorkout(w));
      expect(blocksDuration(blocks), w.id).toBe(workoutDuration(w));
    }
  });

  it('regroupe les répétitions en un seul bloc', () => {
    const blocks = segmentsToBlocks(findWorkout('vo2max-5x3')!.segments);
    expect(blocks.map((b) => b.kind)).toEqual(['ramp', 'repeat', 'steady']);
    const rep = blocks[1];
    expect(rep.kind === 'repeat' && rep.times).toBe(5);
    expect(rep.kind === 'repeat' && rep.restAfterLast).toBe(true);
    const tempo = segmentsToBlocks(findWorkout('tempo-3x8')!.segments);
    expect(tempo[1]).toMatchObject({ kind: 'repeat', times: 3, restAfterLast: false });
  });

  it('crée une copie modifiable notée automatiquement', () => {
    const doc = duplicateWorkout(findWorkout('seuil-4x6')!, 'id-copie', '2026-12-20T10:00:00Z');
    expect(doc.name).toBe('Seuil 4 × 6 (copie)');
    expect(doc.basedOn).toBe('seuil-4x6');
    const w = customToWorkout(doc);
    expect(w.origin).toBe('perso');
    expect(w.rating?.source).toBe('auto');
    expect(w.rating?.level).toBe(3);
  });

  it('valide une séance avant enregistrement', () => {
    const doc = newCustomWorkout('x', '2026-12-20T10:00:00Z');
    expect(validateCustomWorkout(doc)).toContain('Donne un nom à la séance.');
    expect(validateCustomWorkout({ ...doc, name: 'Ma séance' })).toEqual([]);
    expect(validateCustomWorkout({ name: 'Vide', blocks: [] })).toContain('Ajoute au moins un bloc.');
    expect(
      validateCustomWorkout({ name: 'Courte', blocks: [{ kind: 'steady', durationSec: 120, pct: 0.6 }] }),
    ).toContain('La séance doit durer au moins 5 minutes.');
    expect(
      validateCustomWorkout({ name: 'Folle', blocks: [{ kind: 'steady', durationSec: 600, pct: 2.5 }] }).join(),
    ).toContain('hors limites');
  });

  it('calcule la durée des répétitions sans la dernière récupération', () => {
    expect(
      blocksDuration([
        { kind: 'repeat', times: 3, work: { durationSec: 60, pct: 1 }, rest: { durationSec: 30, pct: 0.5 }, restAfterLast: false },
      ]),
    ).toBe(3 * 60 + 2 * 30);
  });
});

describe('programmes', () => {
  const resolve = (id: string) => findWorkout(id);

  it('livre 5 programmes dont toutes les séances existent', () => {
    expect(PROGRAMS.length).toBe(5);
    for (const p of PROGRAMS) {
      expect(validateProgram(p, resolve), p.id).toEqual([]);
      expect(programStats(p, resolve).missing, p.id).toBe(0);
    }
  });

  it('a des niveaux cohérents avec leur public', () => {
    const level = (id: string) => programStats(PROGRAMS.find((p) => p.id === id)!, resolve);
    expect(level('programme-reprise').levelTo).toBeLessThanOrEqual(2);
    expect(level('programme-bases-endurance').levelTo).toBeLessThanOrEqual(2);
    expect(level('programme-puissance').level).toBeGreaterThanOrEqual(3);
    expect(level('programme-peu-de-temps').maxWeeklyMinutes).toBeLessThanOrEqual(110);
  });

  it('allège les semaines de récupération', () => {
    for (const p of PROGRAMS) {
      const st = programStats(p, resolve);
      p.weeks.forEach((w, i) => {
        if (w.recovery && i > 0) expect(st.perWeek[i].tss, `${p.id} semaine ${i + 1}`).toBeLessThan(st.perWeek[i - 1].tss);
      });
    }
  });

  it('suit la progression : prochaine séance, séances faites et sautées', () => {
    const p = PROGRAMS[0];
    let prog = { programId: p.id, startedAt: '2026-12-22T08:00:00Z', slots: {} };
    expect(nextSlot(p, prog)).toEqual({ week: 0, slot: 0 });
    prog = setSlot(prog, { week: 0, slot: 0 }, 'done', '2026-12-22T09:00:00Z', 's1');
    prog = setSlot(prog, { week: 0, slot: 1 }, 'skipped', '2026-12-22T09:00:00Z');
    expect(nextSlot(p, prog)).toEqual({ week: 0, slot: 2 });
    expect(programCompletion(p, prog)).toMatchObject({ done: 1, skipped: 1, total: 12, finished: false });
    prog = setSlot(prog, { week: 0, slot: 1 }, 'todo', '2026-12-22T09:00:00Z');
    expect(nextSlot(p, prog)).toEqual({ week: 0, slot: 1 });
  });

  it("compte une séance comme faite à partir de la moitié de sa durée", () => {
    expect(countsAsDone(1800, 900)).toBe(true);
    expect(countsAsDone(1800, 600)).toBe(false);
  });

  it('valide et duplique un programme perso', () => {
    expect(validateProgram({ name: '', weeks: [] }, resolve)).toContain('Donne un nom au programme.');
    expect(validateProgram({ name: 'X', weeks: [{ workoutIds: ['inconnue'] }] }, resolve).join()).toContain("n'existe plus");
    const copy = duplicateProgram(PROGRAMS[2], 'p1', '2026-12-22T08:00:00Z');
    expect(copy.name).toBe('Progresser au seuil (copie)');
    expect(copy.weeks.length).toBe(6);
    copy.weeks[0].workoutIds.push('x');
    expect(PROGRAMS[2].weeks[0].workoutIds).not.toContain('x');
  });
});
