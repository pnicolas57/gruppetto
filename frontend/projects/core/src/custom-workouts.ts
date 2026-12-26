import { Segment, SegmentKind, Workout, WorkoutType } from './model';
import { rateWorkout } from './difficulty';
import { tr } from './i18n';

/**
 * Format interne des séances perso (créées dans l'éditeur, et plus tard importées).
 * JSON versionné : c'est ce qui est stocké, sauvegardé et partagé. Les intensités sont
 * en fraction de FTP pour que la séance s'adapte à chaque utilisateur.
 */
export const CUSTOM_WORKOUT_FORMAT = 1;

export interface SteadyBlock {
  kind: 'steady';
  durationSec: number;
  pct: number;
  cadence?: number;
}

export interface RampBlock {
  kind: 'ramp';
  durationSec: number;
  from: number;
  to: number;
}

export interface IntervalPart {
  durationSec: number;
  pct: number;
  cadence?: number;
}

export interface RepeatBlock {
  kind: 'repeat';
  times: number;
  /** 1re partie de chaque répétition (en général l'effort). */
  work: IntervalPart;
  /** 2e partie (en général la récupération ; plus intense dans un over-under). */
  rest: IntervalPart;
  /** 2e partie aussi après la dernière répétition. */
  restAfterLast: boolean;
}

export type EditorBlock = SteadyBlock | RampBlock | RepeatBlock;

export interface CustomWorkoutDoc {
  format: typeof CUSTOM_WORKOUT_FORMAT;
  id: string;
  name: string;
  description: string;
  type: WorkoutType;
  blocks: EditorBlock[];
  createdAt: string;
  updatedAt: string;
  /** Identifiant de la séance dupliquée, le cas échéant. */
  basedOn?: string;
}

const pctLabel = (p: number) => `${Math.round(p * 100)} %`;

/** Segments joués par le lecteur à partir des blocs de l'éditeur. */
export function blocksToSegments(blocks: EditorBlock[]): Segment[] {
  const out: Segment[] = [];
  blocks.forEach((b, i) => {
    const first = i === 0;
    const last = i === blocks.length - 1;
    if (b.kind === 'steady') {
      out.push({
        durationSec: b.durationSec,
        start: b.pct,
        kind: 'steady',
        label: b.cadence ? `Palier ${pctLabel(b.pct)} · ${b.cadence} rpm` : `Palier ${pctLabel(b.pct)}`,
        cadence: b.cadence,
      });
    } else if (b.kind === 'ramp') {
      const kind: SegmentKind = first && b.to >= b.from ? 'warmup' : last && b.to <= b.from ? 'cooldown' : 'steady';
      const label = kind === 'warmup' ? 'Échauffement' : kind === 'cooldown' ? 'Retour au calme' : 'Progression';
      out.push({ durationSec: b.durationSec, start: b.from, end: b.to, kind, label });
    } else {
      // La partie la plus intense est l'effort, même si elle vient en second (over-under).
      const firstHarder = b.work.pct >= b.rest.pct;
      const seg = (p: IntervalPart, n: number, harder: boolean): Segment => ({
        durationSec: p.durationSec,
        start: p.pct,
        kind: harder ? 'work' : 'rest',
        label: harder ? `Effort ${n}/${b.times}` : 'Récupération',
        cadence: p.cadence,
      });
      for (let n = 1; n <= b.times; n++) {
        out.push(seg(b.work, n, firstHarder));
        if (n < b.times || b.restAfterLast) out.push(seg(b.rest, n, !firstHarder));
      }
    }
  });
  return out;
}

const sameShape = (a: Segment | undefined, b: Segment | undefined) =>
  !!a &&
  !!b &&
  a.durationSec === b.durationSec &&
  a.start === b.start &&
  a.end === b.end &&
  (a.cadence ?? null) === (b.cadence ?? null) &&
  (a.unit ?? 'pct') === (b.unit ?? 'pct') &&
  (a.mode ?? 'erg') === (b.mode ?? 'erg');

function toSingleBlock(s: Segment): EditorBlock {
  if (s.end !== undefined && s.end !== s.start) {
    return { kind: 'ramp', durationSec: s.durationSec, from: s.start, to: s.end };
  }
  return { kind: 'steady', durationSec: s.durationSec, pct: s.start, ...(s.cadence ? { cadence: s.cadence } : {}) };
}

const part = (s: Segment): IntervalPart => ({
  durationSec: s.durationSec,
  pct: s.start,
  ...(s.cadence ? { cadence: s.cadence } : {}),
});

/**
 * Blocs de l'éditeur à partir des segments d'une séance existante (duplication).
 * Les paires « effort + récupération » répétées sont regroupées en un bloc de répétitions.
 */
export function segmentsToBlocks(segments: Segment[]): EditorBlock[] {
  const blocks: EditorBlock[] = [];
  let i = 0;
  while (i < segments.length) {
    const a = segments[i];
    const b = segments[i + 1];
    const isPair = b && a.end === undefined && b.end === undefined && !sameShape(a, b);
    if (isPair) {
      let pairs = 1;
      while (sameShape(segments[i + 2 * pairs], a) && sameShape(segments[i + 2 * pairs + 1], b)) pairs++;
      // Dernier effort sans récupération derrière ?
      const trailingWork = sameShape(segments[i + 2 * pairs], a);
      const times = pairs + (trailingWork ? 1 : 0);
      if (times >= 2) {
        blocks.push({ kind: 'repeat', times, work: part(a), rest: part(b), restAfterLast: !trailingWork });
        i += 2 * pairs + (trailingWork ? 1 : 0);
        continue;
      }
    }
    blocks.push(toSingleBlock(a));
    i++;
  }
  return blocks;
}

export function blockDuration(b: EditorBlock): number {
  if (b.kind !== 'repeat') return b.durationSec;
  return b.times * b.work.durationSec + (b.times - 1 + (b.restAfterLast ? 1 : 0)) * b.rest.durationSec;
}

export function blocksDuration(blocks: EditorBlock[]): number {
  return blocks.reduce((a, b) => a + blockDuration(b), 0);
}

export const EDITOR_LIMITS = {
  minPct: 0.3,
  maxPct: 2,
  minBlockSec: 10,
  minTotalSec: 5 * 60,
  maxTotalSec: 4 * 3600,
  maxTimes: 50,
  maxName: 60,
};

/** Erreurs empêchant d'enregistrer la séance (liste vide = valide). */
export function validateCustomWorkout(doc: Pick<CustomWorkoutDoc, 'name' | 'blocks'>): string[] {
  const errors: string[] = [];
  const L = EDITOR_LIMITS;
  if (!doc.name.trim()) errors.push(tr('Donne un nom à la séance.'));
  if (doc.name.trim().length > L.maxName) errors.push(tr('Le nom est trop long ({n} caractères au maximum).', { n: L.maxName }));
  if (doc.blocks.length === 0) errors.push(tr('Ajoute au moins un bloc.'));
  const pctOk = (p: number) => p >= L.minPct - 1e-9 && p <= L.maxPct + 1e-9;
  const durOk = (d: number) => d >= L.minBlockSec;
  doc.blocks.forEach((b, i) => {
    const n = tr('Bloc {n}', { n: i + 1 });
    if (b.kind === 'steady') {
      if (!durOk(b.durationSec)) errors.push(tr('{n} : durée trop courte.', { n }));
      if (!pctOk(b.pct)) errors.push(tr('{n} : intensité hors limites (30 à 200 %).', { n }));
    } else if (b.kind === 'ramp') {
      if (!durOk(b.durationSec)) errors.push(tr('{n} : durée trop courte.', { n }));
      if (!pctOk(b.from) || !pctOk(b.to)) errors.push(tr('{n} : intensité hors limites (30 à 200 %).', { n }));
    } else {
      if (b.times < 1 || b.times > L.maxTimes) errors.push(tr('{n} : nombre de répétitions entre 1 et {max}.', { n, max: L.maxTimes }));
      if (!durOk(b.work.durationSec) || !durOk(b.rest.durationSec)) errors.push(tr('{n} : durée trop courte.', { n }));
      if (!pctOk(b.work.pct) || !pctOk(b.rest.pct)) errors.push(tr('{n} : intensité hors limites (30 à 200 %).', { n }));
    }
  });
  const total = blocksDuration(doc.blocks);
  if (doc.blocks.length && total < L.minTotalSec) errors.push(tr('La séance doit durer au moins 5 minutes.'));
  if (total > L.maxTotalSec) errors.push(tr('La séance ne peut pas dépasser 4 heures.'));
  return errors;
}

/** Séance jouable (et notée automatiquement) à partir d'une séance perso. */
export function customToWorkout(doc: CustomWorkoutDoc): Workout {
  const base: Workout = {
    id: doc.id,
    name: doc.name.trim(),
    description: doc.description.trim(),
    type: doc.type,
    category: 'seance',
    origin: 'perso',
    segments: blocksToSegments(doc.blocks),
  };
  return { ...base, rating: rateWorkout(base) };
}

/** Séance perso vierge proposée à la création. */
export function newCustomWorkout(id: string, now: string): CustomWorkoutDoc {
  return {
    format: CUSTOM_WORKOUT_FORMAT,
    id,
    name: '',
    description: '',
    type: 'endurance',
    blocks: [
      { kind: 'ramp', durationSec: 600, from: 0.45, to: 0.65 },
      { kind: 'steady', durationSec: 1200, pct: 0.7 },
      { kind: 'ramp', durationSec: 300, from: 0.55, to: 0.45 },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

/** Copie modifiable d'une séance (livrée ou perso). */
export function duplicateWorkout(w: Workout, id: string, now: string): CustomWorkoutDoc {
  return {
    format: CUSTOM_WORKOUT_FORMAT,
    id,
    name: tr('{name} (copie)', { name: tr(w.name) }).slice(0, EDITOR_LIMITS.maxName),
    description: w.description,
    type: w.type === 'test' || w.type === 'libre' ? 'endurance' : w.type,
    blocks: segmentsToBlocks(w.segments),
    createdAt: now,
    updatedAt: now,
    basedOn: w.id,
  };
}
