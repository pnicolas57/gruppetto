import { Segment, Workout } from './model';

const min = (m: number) => Math.round(m * 60);

function warmup(minutes: number, from = 0.45, to = 0.55): Segment {
  return { durationSec: min(minutes), start: from, end: to, kind: 'warmup', label: 'Échauffement' };
}

function cooldown(minutes: number, pct = 0.45): Segment {
  return { durationSec: min(minutes), start: pct, kind: 'cooldown', label: 'Retour au calme' };
}

function steady(minutes: number, pct: number, label = 'Rythme régulier', cadence?: number): Segment {
  return { durationSec: min(minutes), start: pct, kind: 'steady', label, cadence };
}

function repeat(times: number, work: Segment, rest: Segment): Segment[] {
  const out: Segment[] = [];
  for (let i = 1; i <= times; i++) {
    out.push({ ...work, label: `${work.label} ${i}/${times}` });
    out.push({ ...rest });
  }
  return out;
}

/**
 * Bibliothèque de la V1 : séances faciles de 20 à 30 min pour une reprise en douceur.
 * Aucun effort au-dessus de 75 % de la FTP.
 */
export const WORKOUTS: readonly Workout[] = [
  {
    id: 'recuperation-20',
    name: 'Récupération',
    description: '20 minutes tout en souplesse, pour faire tourner les jambes.',
    level: 1,
    category: 'seance',
    segments: [
      { durationSec: min(5), start: 0.45, end: 0.5, kind: 'warmup', label: 'Mise en route' },
      steady(12, 0.5, 'Souplesse'),
      cooldown(3, 0.45),
    ],
  },
  {
    id: 'decouverte-20',
    name: 'Découverte',
    description: 'La première séance : on découvre le mode ERG sans forcer.',
    level: 1,
    category: 'seance',
    segments: [steady(5, 0.45, 'Mise en route'), steady(10, 0.55, 'Rythme facile'), cooldown(5)],
  },
  {
    id: 'cadence-20',
    name: 'Cadence',
    description: 'Rythme facile avec des consignes de cadence pour travailler la souplesse.',
    level: 1,
    category: 'seance',
    segments: [
      steady(5, 0.45, 'Mise en route'),
      steady(3, 0.55, 'Cadence 80', 80),
      steady(4, 0.55, 'Cadence 90', 90),
      steady(3, 0.55, 'Cadence 80', 80),
      cooldown(5),
    ],
  },
  {
    id: 'endurance-douce-25',
    name: 'Endurance douce',
    description: '15 minutes à allure régulière, encadrées par un échauffement et un retour au calme.',
    level: 2,
    category: 'seance',
    segments: [warmup(5), steady(15, 0.6, 'Endurance'), cooldown(5)],
  },
  {
    id: 'relances-25',
    name: 'Petites relances',
    description: "Cinq relances d'une minute, avec deux minutes faciles entre chaque.",
    level: 2,
    category: 'seance',
    segments: [
      warmup(5),
      ...repeat(
        5,
        { durationSec: min(1), start: 0.75, kind: 'work', label: 'Relance' },
        { durationSec: min(2), start: 0.55, kind: 'rest', label: 'Récupération' },
      ),
      cooldown(5),
    ],
  },
  {
    id: 'endurance-30',
    name: 'Endurance',
    description: '20 minutes à allure régulière, la séance de base pour progresser.',
    level: 3,
    category: 'seance',
    segments: [warmup(5), steady(20, 0.62, 'Endurance'), cooldown(5)],
  },
  {
    id: 'paliers-30',
    name: 'Paliers',
    description: 'Trois paliers de 4 minutes un peu plus soutenus.',
    level: 3,
    category: 'seance',
    segments: [
      warmup(5),
      ...repeat(
        3,
        { durationSec: min(4), start: 0.7, kind: 'work', label: 'Palier' },
        { durationSec: min(3), start: 0.55, kind: 'rest', label: 'Récupération' },
      ),
      cooldown(4),
    ],
  },
];

export const RAMP_START_WATTS = 100;
export const RAMP_STEP_WATTS = 20;
const RAMP_MAX_STEPS = 45;

/** Test en rampe : +20 W par minute jusqu'à épuisement. FTP = meilleure minute × 0,75. */
export const RAMP_TEST: Workout = {
  id: 'test-rampe',
  name: 'Test FTP en rampe',
  description:
    "10 min d'échauffement, puis +20 W chaque minute à partir de 100 W. Pédale jusqu'à ne plus pouvoir suivre : le test s'arrête tout seul si la cadence reste sous 50 rpm pendant 10 s.",
  level: 3,
  category: 'test',
  testType: 'rampe',
  stopCondition: { cadenceBelow: 50, seconds: 10 },
  segments: [
    { durationSec: min(10), start: 0.45, end: 0.6, kind: 'warmup', label: 'Échauffement' },
    ...Array.from({ length: RAMP_MAX_STEPS }, (_, i) => ({
      durationSec: 60,
      start: RAMP_START_WATTS + i * RAMP_STEP_WATTS,
      unit: 'watts' as const,
      kind: 'test' as const,
      label: `Palier ${i + 1}`,
    })),
    { durationSec: min(5), start: 0.4, kind: 'cooldown', label: 'Retour au calme' },
  ],
};

/** Test de 20 minutes en effort libre. FTP = moyenne des 20 min × 0,95. */
export const TEST_20MIN: Workout = {
  id: 'test-20min',
  name: 'Test FTP 20 minutes',
  description:
    "Échauffement, puis 20 minutes à fond, au rythme le plus élevé que tu peux tenir jusqu'au bout. Tu doses toi-même avec les vitesses. Très exigeant : à garder pour quand la forme sera revenue.",
  level: 3,
  category: 'test',
  testType: '20min',
  segments: [
    warmup(10, 0.5, 0.65),
    { durationSec: 30, start: 1.1, kind: 'work', label: 'Accélération 1/2' },
    { durationSec: min(2), start: 0.5, kind: 'rest', label: 'Récupération' },
    { durationSec: 30, start: 1.1, kind: 'work', label: 'Accélération 2/2' },
    { durationSec: min(2), start: 0.5, kind: 'rest', label: 'Récupération' },
    { durationSec: min(5), start: 0.5, kind: 'rest', label: 'Avant le test' },
    { durationSec: min(20), start: 0, mode: 'free', kind: 'test', label: 'Test 20 min à fond' },
    cooldown(10),
  ],
};

export const FTP_TESTS: readonly Workout[] = [RAMP_TEST, TEST_20MIN];

export const FREE_RIDE_ID = 'sortie-libre';

/** Sortie libre : ERG manuel, la puissance est réglée à la main (±10 W). */
export function freeRideWorkout(watts: number): Workout {
  return {
    id: FREE_RIDE_ID,
    name: 'Sortie libre',
    description: 'Puissance fixe réglable pendant la sortie.',
    level: 1,
    category: 'libre',
    segments: [
      { durationSec: 4 * 3600, start: watts, unit: 'watts', kind: 'steady', label: 'Sortie libre' },
    ],
  };
}

export function findWorkout(id: string): Workout | undefined {
  return [...WORKOUTS, ...FTP_TESTS].find((w) => w.id === id);
}

export function workoutDuration(w: Workout): number {
  return w.segments.reduce((a, s) => a + s.durationSec, 0);
}

/** Durée affichée d'une séance (pour la rampe : échauffement + durée typique). */
export function displayDurationMin(w: Workout): number {
  if (w.testType === 'rampe') return 25;
  return Math.round(workoutDuration(w) / 60);
}
