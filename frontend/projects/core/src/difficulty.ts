import { DifficultyLevel, Segment, Workout, WorkoutRating } from './model';
import { normalizedPower } from './metrics';

/** Les 4 niveaux de difficulté et leurs plages de note (sur 100). */
export interface DifficultyLevelInfo {
  level: DifficultyLevel;
  name: string;
  color: string;
  min: number;
  max: number;
}

export const DIFFICULTY_LEVELS: readonly DifficultyLevelInfo[] = [
  { level: 1, name: 'Facile', color: '#22c55e', min: 0, max: 25 },
  { level: 2, name: 'Modéré', color: '#3b82f6', min: 26, max: 50 },
  { level: 3, name: 'Soutenu', color: '#f97316', min: 51, max: 75 },
  { level: 4, name: 'Difficile', color: '#ef4444', min: 76, max: 100 },
];

export function levelForScore(score: number): DifficultyLevel {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  return (DIFFICULTY_LEVELS.find((l) => s >= l.min && s <= l.max) ?? DIFFICULTY_LEVELS[3]).level;
}

export function levelInfo(level: DifficultyLevel): DifficultyLevelInfo {
  return DIFFICULTY_LEVELS[level - 1];
}

/** Effort supposé pendant un segment libre (test 20 min à fond) : autour du seuil. */
const FREE_EFFORT = 1.0;

/** Intensité d'un segment à un instant, en fraction de FTP. */
function pctAt(seg: Segment, t: number, ftp: number): number {
  if (seg.mode === 'free') return FREE_EFFORT;
  const p = seg.durationSec > 0 ? t / seg.durationSec : 0;
  const v = seg.end === undefined ? seg.start : seg.start + (seg.end - seg.start) * p;
  return seg.unit === 'watts' ? v / ftp : v;
}

/** Profil seconde par seconde de la séance, en fraction de FTP. */
export function expandWorkout(w: Workout, ftpForWatts = 200): number[] {
  const out: number[] = [];
  for (const seg of w.segments) {
    for (let t = 0; t < seg.durationSec; t++) out.push(pctAt(seg, t, ftpForWatts));
  }
  return out;
}

export interface DifficultyBreakdown {
  durationMin: number;
  /** Puissance normalisée du profil / FTP. */
  intensityFactor: number;
  /** TSS prévu (indépendant de la FTP, le profil étant en % FTP). */
  tss: number;
  maxPct: number;
  minutesAbove90: number;
  minutesAbove105: number;
  minutesAbove120: number;
  /** Nombre d'efforts au-dessus du seuil (segments à ≥ 100 % FTP). */
  hardEfforts: number;
  /** Sous-notes sur 100. */
  load: number;
  intensity: number;
  peaks: number;
  score: number;
  level: DifficultyLevel;
}

const clamp100 = (v: number) => Math.max(0, Math.min(100, v));

/**
 * Note de difficulté d'une séance, de 0 à 100, à partir de son seul profil :
 * - charge (40 %) : TSS prévu, 100 points à 100 de TSS ;
 * - intensité (40 %) : puissance normalisée, 0 point à 45 % FTP, 100 points à 80 % FTP ;
 * - pics (20 %) : intensité accumulée au-dessus de 85 %, 100 % et 120 % FTP (en « minutes × dépassement »,
 *   ce qui évite l'effet de seuil d'un simple comptage), plus 1 point par effort au-dessus du seuil (15 au plus).
 * Pondérations et seuils calibrés sur les 60 séances de référence notées par Claude, avec une contrainte de
 * cohérence : la version plus longue d'une même séance n'est jamais notée plus bas.
 */
export function analyzeDifficulty(w: Workout): DifficultyBreakdown {
  const profile = expandWorkout(w);
  const seconds = profile.length;
  const np = normalizedPower(profile);
  const tss = (seconds / 3600) * np * np * 100;
  const above = (x: number) => profile.filter((p) => p >= x).length / 60;
  const excess = (x: number) => profile.reduce((a, p) => a + Math.max(0, p - x), 0) / 60;
  const minutesAbove90 = above(0.9);
  const minutesAbove105 = above(1.05);
  const minutesAbove120 = above(1.2);
  const hardEfforts = w.segments.filter((s) => s.mode !== 'free' && Math.max(s.start, s.end ?? 0) >= 1.0).length;

  const load = clamp100(tss);
  const intensity = clamp100(((np - 0.45) / 0.35) * 100);
  const peaks = clamp100(9 * excess(0.85) + 24 * excess(1.0) + 6 * excess(1.2) + Math.min(hardEfforts, 15));
  const score = Math.round(clamp100(0.4 * load + 0.4 * intensity + 0.2 * peaks));

  return {
    durationMin: Math.round(seconds / 60),
    intensityFactor: Math.round(np * 100) / 100,
    tss: Math.round(tss),
    maxPct: Math.round(Math.max(0, ...profile) * 100) / 100,
    minutesAbove90: Math.round(minutesAbove90 * 10) / 10,
    minutesAbove105: Math.round(minutesAbove105 * 10) / 10,
    minutesAbove120: Math.round(minutesAbove120 * 10) / 10,
    hardEfforts,
    load: Math.round(load),
    intensity: Math.round(intensity),
    peaks: Math.round(peaks),
    score,
    level: levelForScore(score),
  };
}

/** Note calculée par l'appli (séance importée ou créée dans l'éditeur). */
export function rateWorkout(w: Workout): WorkoutRating {
  const d = analyzeDifficulty(w);
  return { score: d.score, level: d.level, source: 'auto' };
}

/** Note à afficher : celle de référence si elle existe, sinon celle calculée. */
export function workoutRating(w: Workout): WorkoutRating {
  return w.rating ?? rateWorkout(w);
}
