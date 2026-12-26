import { DifficultyLevel, Workout } from './model';
import { levelForScore, workoutRating } from './difficulty';
import { workoutDuration } from './workouts';
import { tr } from './i18n';

/**
 * Programmes : des semaines de séances numérotées (séance 1, 2, 3… de la semaine), sans jour imposé.
 * Les séances sont désignées par leur identifiant (séance livrée, séance perso ou test FTP).
 */
export const PROGRAM_FORMAT = 1;

export interface ProgramWeek {
  /** Semaine plus légère, pour récupérer. */
  recovery?: boolean;
  /** Identifiants des séances, dans l'ordre conseillé. */
  workoutIds: string[];
}

export interface Program {
  id: string;
  name: string;
  description: string;
  /** « app » : livré avec l'appli (lecture seule) ; « perso » : créé par l'utilisateur. Absent = app. */
  origin?: 'app' | 'perso';
  weeks: ProgramWeek[];
}

/** Programme perso tel qu'il est stocké et sauvegardé (JSON versionné). */
export interface CustomProgramDoc {
  format: typeof PROGRAM_FORMAT;
  id: string;
  name: string;
  description: string;
  weeks: ProgramWeek[];
  createdAt: string;
  updatedAt: string;
  basedOn?: string;
}

export type WorkoutResolver = (id: string) => Workout | undefined;

// --- Statistiques ---

export interface WeekStats {
  count: number;
  minutes: number;
  tss: number;
  /** Note moyenne des séances (hors tests). */
  avgScore: number;
}

export interface ProgramStats {
  weeks: number;
  sessions: number;
  perWeek: WeekStats[];
  avgWeeklyMinutes: number;
  maxWeeklyMinutes: number;
  avgWeeklyTss: number;
  /** Niveau global (note moyenne des séances) et plage des niveaux des semaines (hors récupération). */
  level: DifficultyLevel;
  levelFrom: DifficultyLevel;
  levelTo: DifficultyLevel;
  /** Séances introuvables (séance perso supprimée…). */
  missing: number;
}

/** TSS prévu d'une séance à partir de son profil (en % FTP, donc valable pour tous). */
function plannedTss(w: Workout): number {
  // Les tests en watts absolus sont estimés comme une séance au seuil de 25 min.
  if (w.category === 'test') return 35;
  const total = workoutDuration(w);
  if (!total) return 0;
  // Puissance normalisée approchée par la moyenne quadratique pondérée (suffisant pour la charge).
  let sum4 = 0;
  for (const s of w.segments) {
    const a = s.start;
    const b = s.end ?? s.start;
    const avg = (a + b) / 2;
    sum4 += Math.pow(avg, 4) * s.durationSec;
  }
  const np = Math.pow(sum4 / total, 0.25);
  return (total / 3600) * np * np * 100;
}

export function programStats(p: { weeks: ProgramWeek[] }, resolve: WorkoutResolver): ProgramStats {
  let missing = 0;
  const allScores: number[] = [];
  const perWeek = p.weeks.map((week) => {
    let minutes = 0;
    let tss = 0;
    const scores: number[] = [];
    for (const id of week.workoutIds) {
      const w = resolve(id);
      if (!w) {
        missing++;
        continue;
      }
      minutes += w.testType === 'rampe' ? 25 : workoutDuration(w) / 60;
      tss += plannedTss(w);
      if (w.category === 'seance') {
        const s = workoutRating(w).score;
        scores.push(s);
        allScores.push(s);
      }
    }
    return {
      count: week.workoutIds.length,
      minutes: Math.round(minutes),
      tss: Math.round(tss),
      avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    };
  });
  const n = perWeek.length || 1;
  // Plage des niveaux : les semaines de récupération ne comptent pas (elles sont faciles par construction).
  const levels = perWeek
    .filter((w, i) => w.avgScore > 0 && !p.weeks[i].recovery)
    .map((w) => levelForScore(w.avgScore));
  const avg = allScores.length ? allScores.reduce((a, b) => a + b, 0) / allScores.length : 0;
  return {
    weeks: p.weeks.length,
    sessions: p.weeks.reduce((a, w) => a + w.workoutIds.length, 0),
    perWeek,
    avgWeeklyMinutes: Math.round(perWeek.reduce((a, w) => a + w.minutes, 0) / n),
    maxWeeklyMinutes: Math.max(0, ...perWeek.map((w) => w.minutes)),
    avgWeeklyTss: Math.round(perWeek.reduce((a, w) => a + w.tss, 0) / n),
    level: levelForScore(avg),
    levelFrom: (levels.length ? Math.min(...levels) : 1) as DifficultyLevel,
    levelTo: (levels.length ? Math.max(...levels) : 1) as DifficultyLevel,
    missing,
  };
}

// --- Progression ---

export type SlotState = 'todo' | 'done' | 'skipped';

export interface SlotProgress {
  state: Exclude<SlotState, 'todo'>;
  at: string;
  sessionId?: string;
}

/** Programme en cours : une seule à la fois. Clé des séances : « semaine-séance » (à partir de 0). */
export interface ProgramProgress {
  programId: string;
  startedAt: string;
  slots: Record<string, SlotProgress>;
}

export interface SlotRef {
  week: number;
  slot: number;
}

export const slotKey = (week: number, slot: number) => `${week}-${slot}`;

export function slotState(progress: ProgramProgress | null, week: number, slot: number): SlotState {
  return progress?.slots[slotKey(week, slot)]?.state ?? 'todo';
}

/** Première séance encore à faire, dans l'ordre du programme. */
export function nextSlot(p: Program, progress: ProgramProgress): SlotRef | null {
  for (let week = 0; week < p.weeks.length; week++) {
    for (let slot = 0; slot < p.weeks[week].workoutIds.length; slot++) {
      if (slotState(progress, week, slot) === 'todo') return { week, slot };
    }
  }
  return null;
}

export interface Completion {
  done: number;
  skipped: number;
  total: number;
  finished: boolean;
}

export function programCompletion(p: Program, progress: ProgramProgress): Completion {
  let done = 0;
  let skipped = 0;
  let total = 0;
  p.weeks.forEach((w, week) =>
    w.workoutIds.forEach((_, slot) => {
      total++;
      const s = slotState(progress, week, slot);
      if (s === 'done') done++;
      if (s === 'skipped') skipped++;
    }),
  );
  return { done, skipped, total, finished: done + skipped === total && total > 0 };
}

export function setSlot(
  progress: ProgramProgress,
  ref: SlotRef,
  state: SlotState,
  at: string,
  sessionId?: string,
): ProgramProgress {
  const slots = { ...progress.slots };
  const key = slotKey(ref.week, ref.slot);
  if (state === 'todo') delete slots[key];
  else slots[key] = { state, at, ...(sessionId ? { sessionId } : {}) };
  return { ...progress, slots };
}

/** Une séance compte comme faite si au moins la moitié de sa durée prévue a été pédalée. */
export function countsAsDone(plannedSec: number, riddenSec: number): boolean {
  return plannedSec <= 0 ? riddenSec > 0 : riddenSec >= plannedSec * 0.5;
}

// --- Programmes perso ---

export const PROGRAM_LIMITS = { maxWeeks: 52, maxPerWeek: 7, maxName: 60 };

export function validateProgram(doc: Pick<CustomProgramDoc, 'name' | 'weeks'>, resolve: WorkoutResolver): string[] {
  const errors: string[] = [];
  const L = PROGRAM_LIMITS;
  if (!doc.name.trim()) errors.push(tr('Donne un nom au programme.'));
  if (doc.name.trim().length > L.maxName) errors.push(tr('Le nom est trop long ({n} caractères au maximum).', { n: L.maxName }));
  if (doc.weeks.length === 0) errors.push(tr('Ajoute au moins une semaine.'));
  if (doc.weeks.length > L.maxWeeks) errors.push(tr('{n} semaines au maximum.', { n: L.maxWeeks }));
  doc.weeks.forEach((w, i) => {
    if (w.workoutIds.length === 0) errors.push(tr('Semaine {w} : ajoute au moins une séance.', { w: i + 1 }));
    if (w.workoutIds.length > L.maxPerWeek) errors.push(tr('Semaine {w} : {n} séances au maximum.', { w: i + 1, n: L.maxPerWeek }));
    if (w.workoutIds.some((id) => !resolve(id))) errors.push(tr("Semaine {w} : une séance n'existe plus.", { w: i + 1 }));
  });
  return errors;
}

export function customToProgram(doc: CustomProgramDoc): Program {
  return {
    id: doc.id,
    name: doc.name.trim(),
    description: doc.description.trim(),
    origin: 'perso',
    weeks: doc.weeks.map((w) => ({ ...w, workoutIds: [...w.workoutIds] })),
  };
}

export function newCustomProgram(id: string, now: string): CustomProgramDoc {
  return {
    format: PROGRAM_FORMAT,
    id,
    name: '',
    description: '',
    weeks: [{ workoutIds: [] }],
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateProgram(p: Program, id: string, now: string): CustomProgramDoc {
  return {
    format: PROGRAM_FORMAT,
    id,
    name: tr('{name} (copie)', { name: tr(p.name) }).slice(0, PROGRAM_LIMITS.maxName),
    description: p.description,
    weeks: p.weeks.map((w) => ({ ...w, workoutIds: [...w.workoutIds] })),
    createdAt: now,
    updatedAt: now,
    basedOn: p.id,
  };
}

// --- Programmes livrés ---

const week = (workoutIds: string[], recovery = false): ProgramWeek => (recovery ? { recovery, workoutIds } : { workoutIds });

export const PROGRAMS: readonly Program[] = [
  {
    id: 'programme-reprise',
    name: 'Reprise',
    description:
      "4 semaines pour reprendre en douceur : trois séances courtes par semaine, de l'endurance facile aux premiers changements de rythme, et un test FTP pour finir.",
    weeks: [
      week(['decouverte-20', 'endurance-douce-25', 'recuperation-active-30']),
      week(['endurance-legere-35', 'decouverte-intervalles-25', 'endurance-facile-40']),
      week(['relances-25', 'balade-45', 'paliers-30']),
      week(['endurance-facile-40', 'activation-20', 'test-rampe']),
    ],
  },
  {
    id: 'programme-bases-endurance',
    name: "Bases d'endurance",
    description:
      "6 semaines pour construire le socle : des sorties d'endurance qui s'allongent peu à peu, du travail de cadence, et une semaine plus légère au milieu.",
    weeks: [
      week(['endurance-facile-40', 'cadence-20', 'balade-45']),
      week(['endurance-legere-35', 'echelle-cadence-30', 'endurance-60']),
      week(['endurance-60', 'agilite-30', 'endurance-75']),
      week(['recuperation-active-30', 'rev-outs-30', 'endurance-facile-40'], true),
      week(['endurance-75', 'cadence-tempo-45', 'endurance-60']),
      week(['endurance-90', 'tempo-continu-45', 'endurance-75']),
    ],
  },
  {
    id: 'programme-seuil',
    name: 'Progresser au seuil',
    description:
      "6 semaines pour faire monter la FTP : tempo, sweet spot puis seuil, avec un test au début et à la fin pour mesurer le progrès. Semaine 4 plus légère.",
    weeks: [
      week(['test-rampe', 'endurance-60', 'tempo-3x8']),
      week(['tempo-2x15', 'endurance-60', 'sweetspot-2x15', 'endurance-legere-35']),
      week(['sweetspot-3x10', 'endurance-75', 'seuil-4x6', 'recuperation-45']),
      week(['endurance-facile-40', 'cadence-tempo-45', 'recuperation-active-30'], true),
      week(['sweetspot-2x20', 'endurance-75', 'seuil-progressif-3x8', 'recuperation-45']),
      week(['tempo-continu-45', 'activation-20', 'test-rampe']),
    ],
  },
  {
    id: 'programme-puissance',
    name: 'Gagner en puissance',
    description:
      '8 semaines exigeantes pour cyclistes entraînés : VO2max, micro-intervalles et over-under, avec deux semaines de récupération et un test au début et à la fin.',
    weeks: [
      week(['test-rampe', 'vo2-8x1', 'endurance-60', 'sweetspot-3x10']),
      week(['quarante-vingt-doux', 'endurance-75', 'seuil-4x6', 'recuperation-45']),
      week(['billat-15-15', 'endurance-75', 'overunder-3x9', 'pyramide-vo2-45']),
      week(['recuperation-active-30', 'endurance-60', 'activation-20', 'endurance-facile-40'], true),
      week(['norvegien-4x4', 'endurance-75', 'sweetspot-2x20', 'recuperation-45']),
      week(['trente-trente', 'endurance-90', 'overunder-4x8', 'vo2-4x5']),
      week(['ronnestad-30-15', 'endurance-75', 'seuil-2x20', 'quarante-vingt']),
      week(['recuperation-45', 'activation-20', 'endurance-facile-40', 'test-rampe'], true),
    ],
  },
  {
    id: 'programme-peu-de-temps',
    name: 'Peu de temps',
    description:
      '6 semaines à trois séances de 30 minutes environ : de quoi progresser même avec un emploi du temps chargé. Semaine 4 plus légère.',
    weeks: [
      week(['endurance-30', 'relances-25', 'paliers-30']),
      week(['endurance-legere-35', 'paliers-30', 'rev-outs-30']),
      week(['relances-25', 'endurance-30', 'sprints-35']),
      week(['recuperation-active-30', 'decouverte-intervalles-25', 'echelle-cadence-30'], true),
      week(['endurance-30', 'accelerations-40', 'paliers-30']),
      week(['billat-15-15', 'endurance-legere-35', 'activation-20']),
    ],
  },
];

export function findProgram(id: string): Program | undefined {
  return PROGRAMS.find((p) => p.id === id);
}
