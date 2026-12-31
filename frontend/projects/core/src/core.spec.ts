import { describe, expect, it } from 'vitest';
import {
  ErgReleaseGuard,
  LowCadenceDetector,
  RAMP_TEST,
  SessionPoint,
  TEST_20MIN,
  WORKOUTS,
  PROGRAMS,
  FAMOUS_CLIMBS,
  courseRecords,
  courseTitle,
  FAMOUS_CHRONOS,
  FAMOUS_TRIATHLONS,
  CourseImportError,
  buildProfile,
  customToCourse,
  haversine,
  importCourseFile,
  parseTrackFile,
  reverseCourse,
  estimateCourseTime,
  ridenCourseIds,
  advance,
  courseCode,
  courseStats,
  findCourse,
  generateCourse,
  gradeAt,
  parseCourseCode,
  riderModel,
  steadySpeed,
  trainerGrade,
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

describe('circuits', () => {
  const stats = (id: string) => courseStats(FAMOUS_CLIMBS.find((c) => c.id === id)!);

  it('reconstitue les montées célèbres conformément aux données publiques', () => {
    const alpe = stats('alpe-dhuez');
    expect(alpe.distanceM).toBe(13800);
    expect(alpe.gainM).toBeGreaterThan(1080);
    expect(alpe.gainM).toBeLessThan(1140);
    const ventoux = stats('ventoux-bedoin');
    expect(ventoux.distanceM).toBe(21300);
    expect(ventoux.topEle).toBeGreaterThan(1870);
    expect(ventoux.topEle).toBeLessThan(1930);
    const ballon = stats('grand-ballon');
    expect(ballon.distanceM).toBe(16000);
    expect(ballon.topEle).toBeGreaterThan(1300);
    expect(ballon.topEle).toBeLessThan(1360);
    // Nouvelles montées : longueur, sommet et dénivelé proches des données publiques.
    const expected: [string, number, number, number][] = [
      ['galibier-valloire', 18000, 2642, 1212],
      ['galibier-lautaret', 8500, 2642, 587],
      ['tourmalet-luz', 19000, 2115, 1404],
      ['tourmalet-sainte-marie', 17200, 2115, 1268],
      ['grand-colombier-culoz', 17400, 1498, 1250],
    ];
    for (const [id, len, top, gain] of expected) {
      const st = stats(id);
      expect(st.distanceM, id).toBe(len);
      expect(Math.abs(st.topEle - top), id).toBeLessThanOrEqual(15);
      expect(Math.abs(st.gainM - gain), id).toBeLessThanOrEqual(25);
    }
    expect(stats('grand-colombier-culoz').maxGrade).toBeGreaterThan(11);
    expect(new Set(FAMOUS_CLIMBS.map((c) => c.id)).size).toBe(FAMOUS_CLIMBS.length);
    expect(courseTitle(FAMOUS_CLIMBS.find((c) => c.id === 'tourmalet-luz')!)).toBe('Col du Tourmalet par Luz-Saint-Sauveur');
    for (const c of FAMOUS_CLIMBS) expect(courseStats(c).maxGrade, c.id).toBeLessThanOrEqual(16);
  });

  it('génère le même circuit pour le même code', () => {
    const spec = { type: 'col' as const, level: 2 as const, seed: 4821 };
    expect(courseCode(spec)).toBe('COL2-4821');
    expect(parseCourseCode('col2-4821')).toEqual(spec);
    expect(parseCourseCode('XXX9-1')).toBeNull();
    expect(generateCourse(spec).points).toEqual(generateCourse(spec).points);
    expect(generateCourse({ ...spec, seed: 4822 }).points).not.toEqual(generateCourse(spec).points);
    expect(findCourse('COL2-4821')?.name).toContain('Col');
  });

  it('respecte le caractère de chaque type et niveau', () => {
    for (let seed = 0; seed < 20; seed++) {
      const plat = courseStats(generateCourse({ type: 'plat', level: 2, seed }));
      expect(plat.maxGrade).toBeLessThanOrEqual(4);
      const col1 = courseStats(generateCourse({ type: 'col', level: 1, seed }));
      const col3 = courseStats(generateCourse({ type: 'col', level: 3, seed }));
      expect(col3.gainM).toBeGreaterThan(col1.gainM);
      for (const type of ['plat', 'vallonne', 'montagne', 'col'] as const) {
        for (const level of [1, 2, 3] as const) {
          const st = courseStats(generateCourse({ type, level, seed }));
          expect(st.maxGrade, `${type}${level}-${seed}`).toBeLessThanOrEqual(16);
          expect(st.distanceM).toBeGreaterThanOrEqual(5000);
        }
      }
    }
  });

  it('calcule la pente locale', () => {
    const c = FAMOUS_CLIMBS[0];
    expect(gradeAt(c, 100)).toBeLessThan(4);
    expect(gradeAt(c, 2000)).toBeGreaterThan(8);
  });

  it('plafonne la pente envoyée au trainer et applique les pentes ressenties', () => {
    expect(trainerGrade(20)).toBe(16);
    expect(trainerGrade(-15)).toBe(-10);
    expect(trainerGrade(10, 0.5)).toBe(5);
    expect(trainerGrade(-6, 0.5)).toBe(-6);
  });

  it('donne des vitesses réalistes', () => {
    const m = riderModel(75);
    const flat = steadySpeed(200, 0, m) * 3.6;
    expect(flat).toBeGreaterThan(30);
    expect(flat).toBeLessThan(38);
    const climb = steadySpeed(250, 8, m) * 3.6;
    expect(climb).toBeGreaterThan(10);
    expect(climb).toBeLessThan(14);
    expect(steadySpeed(0, -6, m) * 3.6).toBeGreaterThan(40);
    expect(steadySpeed(0, 3, m)).toBe(0);
    // Un cycliste plus lourd monte moins vite à puissance égale.
    expect(steadySpeed(250, 8, riderModel(100))).toBeLessThan(steadySpeed(250, 8, m));
  });

  it("converge vers la vitesse stabilisée avec de l'inertie", () => {
    const m = riderModel(75);
    let v = 0;
    let d = 0;
    for (let t = 0; t < 120; t++) {
      const r = advance(v, 200, 0, m);
      v = r.speed;
      d += r.distance;
    }
    expect(Math.abs(v - steadySpeed(200, 0, m))).toBeLessThan(0.3);
    expect(advance(0, 300, 0, m).speed * 3.6).toBeLessThan(15);
  });
});

describe('records des circuits', () => {
  const base = {
    endedAt: null, workoutId: 'circuit', workoutName: "Alpe d'Huez", category: 'circuit' as const, ftp: 200,
    weightKg: 80, status: 'done' as const, summary: null, testResult: null, feeling: null, note: '', intensity: 1,
    syncStatus: 'local' as const,
  };
  const ride = (id: string, date: string, courseId: string, timeSec: number | null, feltPct = 100) => ({
    ...base, id, startedAt: date,
    course: {
      courseId, courseName: 'x', lengthM: 13800, gainM: 1112, distanceM: timeSec ? 13800 : 5000,
      completed: timeSec !== null, timeSec, feltPct, riderKg: 80,
    },
  });
  const sessions = [
    ride('a', '2026-12-01', 'alpe-dhuez', 4000),
    ride('b', '2026-12-05', 'alpe-dhuez', 3800),
    ride('c', '2026-12-06', 'alpe-dhuez', null),
    ride('d', '2026-12-07', 'alpe-dhuez', 3000, 50),
    ride('e', '2026-12-08', 'COL2-0042', 2000),
  ];

  it('classe les passages terminés à réglage égal', () => {
    expect(courseRecords(sessions, 'alpe-dhuez', 100).map((r) => r.sessionId)).toEqual(['b', 'a']);
    expect(courseRecords(sessions, 'alpe-dhuez').map((r) => r.sessionId)).toEqual(['d', 'b', 'a']);
    expect(ridenCourseIds(sessions)).toEqual(['COL2-0042', 'alpe-dhuez']);
  });

  it("estime un temps plausible sur l'Alpe d'Huez", () => {
    const alpe = FAMOUS_CLIMBS[0];
    // ~6,4 W/kg pendant ~38 min pour les meilleurs : on doit retrouver un temps proche du record.
    const pro = estimateCourseTime(alpe, 390, 58) / 60;
    expect(pro).toBeGreaterThan(35);
    expect(pro).toBeLessThan(42);
  });

  it("mentionne le circuit dans l'export pour Claude", () => {
    const text = exportSessionForClaude(sessions[0], { previousWeek: [], ftp30DaysAgo: null, courseBest: { timeSec: 3800, count: 2 } });
    expect(text).toContain('mode simulation');
    expect(text).toContain('13,8 km');
    expect(text).toContain('bouclé en 1:06:40');
    expect(text).toContain('Meilleur temps sur ce circuit : 1:03:20 (2 passages terminés)');
    const rec = exportSessionForClaude(sessions[1], { previousWeek: [], ftp30DaysAgo: null, courseBest: { timeSec: 3800, count: 2 } });
    expect(rec).toContain('Nouveau record sur ce circuit');
  });
});

describe('triathlons célèbres', () => {
  it("reprend la trace officielle de l'IRONMAN des Sables-d'Olonne", () => {
    expect(FAMOUS_TRIATHLONS.map((c) => c.id)).toEqual(['ironman-sables-olonne-2025']);
    const c = findCourse('ironman-sables-olonne-2025')!;
    const st = courseStats(c);
    expect(c.kind).toBe('triathlon');
    expect(c.reconstructed).toBeFalsy();
    expect(c.source).toBeTruthy();
    expect(st.distanceM).toBe(177896);
    expect(st.gainM).toBeGreaterThan(850);
    expect(st.gainM).toBeLessThan(1000);
    expect(st.topEle).toBeGreaterThan(60);
    expect(st.topEle).toBeLessThan(80);
    expect(st.maxGrade).toBeLessThan(10);
    // Boucle : départ et arrivée au Remblai, au bord de la mer.
    expect(c.points[0].ele).toBeLessThan(5);
    expect(c.points.at(-1)!.ele).toBeLessThan(5);
    expect(c.points.every((p, i) => i === 0 || p.d > c.points[i - 1].d)).toBe(true);
    // Temps vélo d'Alexandre Caille déduit de 8 h 12 min 50 s (natation 56:17, T1 4:11, T2 2:46, marathon 2:51:11).
    const total = 8 * 3600 + 12 * 60 + 50;
    const others = 56 * 60 + 17 + 4 * 60 + 11 + 2 * 60 + 46 + 2 * 3600 + 51 * 60 + 11;
    expect(c.winner).toEqual({ rider: 'Alexandre Caille', timeSec: total - others, derived: true });
    const kmh = (st.distanceM / c.winner!.timeSec) * 3.6;
    expect(kmh).toBeGreaterThan(38);
    expect(kmh).toBeLessThan(45);
    expect(courseTitle(c)).toBe("IRONMAN Les Sables-d'Olonne (IRONMAN 2025)");
  });
});

describe('contre-la-montre célèbres', () => {
  it('reprend la longueur, les sommets et le temps des vainqueurs', () => {
    const expected: [string, number, number][] = [
      ['chrono-versailles-paris-1989', 24500, 26 * 60 + 57],
      ['chrono-jo-paris-2024', 32400, 36 * 60 + 12],
      ['chrono-utrecht-2015', 13800, 14 * 60 + 56],
      ['chrono-planche-2020', 36200, 55 * 60 + 55],
      ['chrono-passy-combloux-2023', 22400, 32 * 60 + 36],
      ['chrono-monaco-nice-2024', 33700, 45 * 60 + 24],
    ];
    expect(FAMOUS_CHRONOS.map((c) => c.id)).toEqual(expected.map((e) => e[0]));
    for (const [id, len, time] of expected) {
      const c = findCourse(id)!;
      expect(c.kind).toBe('chrono');
      expect(courseStats(c).distanceM, id).toBe(len);
      expect(c.winner?.timeSec, id).toBe(time);
      expect(courseStats(c).maxGrade, id).toBeLessThanOrEqual(16);
    }
    // Arrivées en altitude : Planche des Belles Filles (1 035 m), Combloux (~975 m).
    expect(Math.abs(courseStats(findCourse('chrono-planche-2020')!).topEle - 1035)).toBeLessThanOrEqual(10);
    expect(Math.abs(courseStats(findCourse('chrono-passy-combloux-2023')!).topEle - 975)).toBeLessThanOrEqual(10);
    // Monaco – Nice passe le col d'Èze (~507 m) et finit au bord de la mer.
    const nice = courseStats(findCourse('chrono-monaco-nice-2024')!);
    expect(Math.abs(nice.topEle - 507)).toBeLessThanOrEqual(15);
    expect(findCourse('chrono-monaco-nice-2024')!.points.at(-1)!.ele).toBeLessThan(20);
    // Utrecht : tout plat.
    expect(courseStats(findCourse('chrono-utrecht-2015')!).maxGrade).toBeLessThan(2);
    expect(courseTitle(findCourse('chrono-versailles-paris-1989')!)).toBe('Versailles – Paris (Tour de France 1989)');
  });

  it("donne au vainqueur une vitesse de chrono de haut niveau", () => {
    for (const c of FAMOUS_CHRONOS) {
      const kmh = (courseStats(c).distanceM / c.winner!.timeSec) * 3.6;
      expect(kmh, c.id).toBeGreaterThan(38);
      expect(kmh, c.id).toBeLessThan(56);
    }
  });

  it('mentionne le temps du vainqueur dans l\'export pour Claude', () => {
    const s = {
      id: 'x', startedAt: '2026-12-24', endedAt: null, workoutId: 'circuit:chrono-versailles-paris-1989',
      workoutName: 'Versailles – Paris (Tour de France 1989)', category: 'circuit' as const, ftp: 200, weightKg: 80,
      status: 'done' as const, summary: null, testResult: null, feeling: null, note: '', intensity: 1,
      syncStatus: 'local' as const,
      course: {
        courseId: 'chrono-versailles-paris-1989', courseName: 'Versailles – Paris', lengthM: 24500, gainM: 45,
        distanceM: 24500, completed: true, timeSec: 2400, feltPct: 100, riderKg: 80,
      },
    };
    const text = exportSessionForClaude(s, { previousWeek: [], ftp30DaysAgo: null });
    expect(text).toContain('Temps du vainqueur : 26:57 (Greg LeMond, Tour de France 1989)');
  });
});

describe('import de circuits (GPX, TCX)', () => {
  // Montée rectiligne vers le nord : 10 km à 6 %, un point tous les ~10 m, altitude bruitée de ±3 m.
  const climb = (withEle = true, noise = 3) => {
    const pts: string[] = [];
    const n = 1000;
    for (let i = 0; i <= n; i++) {
      const lat = 45 + (i * 10) / 111195;
      const jitter = noise ? Math.sin(i * 12.9898) * noise : 0;
      const ele = 500 + i * 10 * 0.06 + jitter;
      pts.push(`<trkpt lat="${lat.toFixed(7)}" lon="6.0000000">${withEle ? `<ele>${ele.toFixed(1)}</ele>` : ''}</trkpt>`);
    }
    return `<?xml version="1.0"?><gpx version="1.1" creator="test"><metadata><name>Fichier</name></metadata><trk><name>Montée d&apos;essai</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`;
  };

  it('calcule les distances GPS', () => {
    expect(haversine({ lat: 45, lon: 6 }, { lat: 46, lon: 6 })).toBeGreaterThan(111000);
    expect(haversine({ lat: 45, lon: 6 }, { lat: 46, lon: 6 })).toBeLessThan(111400);
  });

  it('lit un GPX et en tire un profil réaliste malgré le bruit de l\'altitude', () => {
    const doc = importCourseFile(climb(), 'essai.gpx', 'perso-1', new Date('2026-12-25'));
    expect(doc.name).toBe("Montée d'essai");
    expect(doc.source).toEqual({ fileName: 'essai.gpx', format: 'gpx' });
    const c = customToCourse(doc);
    expect(c.kind).toBe('perso');
    const st = courseStats(c);
    expect(Math.abs(st.distanceM - 10000)).toBeLessThan(60);
    expect(Math.abs(st.gainM - 600)).toBeLessThan(40);
    expect(st.maxGrade).toBeLessThan(8);
    expect(st.avgClimbGrade).toBeGreaterThan(5.5);
  });

  it('lit un TCX', () => {
    const tp = (i: number) =>
      `<Trackpoint><Position><LatitudeDegrees>${(45 + (i * 20) / 111195).toFixed(7)}</LatitudeDegrees><LongitudeDegrees>6</LongitudeDegrees></Position><AltitudeMeters>${200 + i}</AltitudeMeters></Trackpoint>`;
    const xml = `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Courses><Course><Name>Boucle</Name><Track>${Array.from({ length: 201 }, (_, i) => tp(i)).join('')}</Track></Course></Courses></TrainingCenterDatabase>`;
    const t = parseTrackFile(xml);
    expect(t.format).toBe('tcx');
    expect(t.name).toBe('Boucle');
    expect(t.points.length).toBe(201);
    const doc = importCourseFile(xml, 'boucle.tcx', 'perso-2');
    expect(Math.abs(courseStats(customToCourse(doc)).distanceM - 4000)).toBeLessThan(40);
  });

  it('refuse les fichiers inutilisables avec un message clair', () => {
    const code = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return (e as CourseImportError).code;
      }
      return null;
    };
    expect(code(() => parseTrackFile('{"pas":"du xml"}'))).toBe('format-inconnu');
    expect(code(() => importCourseFile('<gpx></gpx>', 'vide.gpx', 'x'))).toBe('aucun-point');
    expect(code(() => importCourseFile(climb(false), 'plat.gpx', 'x'))).toBe('sans-altitude');
    expect(code(() => buildProfile([{ lat: 45, lon: 6, ele: 1 }, { lat: 45.001, lon: 6, ele: 1 }]))).toBe('trop-court');
  });

  it('prend le nom du fichier quand le GPX n\'en a pas, et sait inverser le sens', () => {
    const xml = climb().replace(/<trk><name>[^<]*<\/name>/, '<trk>').replace(/<metadata>.*<\/metadata>/, '');
    const doc = importCourseFile(xml, 'mon_tour-du-lac.gpx', 'perso-3');
    expect(doc.name).toBe('mon tour du lac');
    const back = reverseCourse(doc);
    expect(back.points[0].ele).toBe(doc.points[doc.points.length - 1].ele);
    expect(back.points[back.points.length - 1].d).toBe(doc.points[doc.points.length - 1].d);
    expect(courseStats(customToCourse(back)).lossM).toBeGreaterThan(550);
  });
});
