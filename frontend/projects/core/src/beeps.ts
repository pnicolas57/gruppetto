/**
 * Bips de décompte avant les changements d'intervalle (idée du premier testeur, comme sur Garmin) :
 * un bip court à chaque seconde de T−5 à T−1, un bip long au changement.
 */
import type { Workout } from './model';

export type Beep = 'short' | 'long';

/** Nombre de secondes de décompte avant un changement d'intervalle. */
export const BEEP_COUNTDOWN_SEC = 5;

/**
 * Passage silencieux entre deux segments : les paliers de la rampe (+20 W par minute) s'enchaînent sans
 * bip, seuls le début et la fin de la rampe sont annoncés.
 */
function quietTransition(w: Workout, from: number, to = from + 1): boolean {
  const a = w.segments[from];
  const b = w.segments[to];
  return w.testType === 'rampe' && a?.kind === 'test' && b?.kind === 'test';
}

/**
 * Bip à jouer après une seconde de séance.
 * @param segIndex segment en cours après la seconde écoulée
 * @param segElapsed secondes déjà faites dans ce segment
 * @param changed le segment vient de changer (ou la séance de se terminer) pendant cette seconde
 * @param previous segment quitté, quand `changed` est vrai
 */
export function intervalBeep(w: Workout, segIndex: number, segElapsed: number, changed: boolean, previous = segIndex - 1): Beep | null {
  if (w.category === 'libre') return null;
  if (changed) return quietTransition(w, previous, segIndex) ? null : 'long';
  const seg = w.segments[segIndex];
  if (!seg) return null;
  const remaining = seg.durationSec - segElapsed;
  if (remaining < 1 || remaining > BEEP_COUNTDOWN_SEC) return null;
  // Pas de décompte sur un segment trop court pour l'entendre entier (moins de 6 s).
  if (seg.durationSec <= BEEP_COUNTDOWN_SEC) return null;
  return quietTransition(w, segIndex) ? null : 'short';
}
