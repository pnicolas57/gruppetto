import { Segment, Workout } from './model';

/** Arrondi des consignes envoyées au trainer. */
const roundWatts = (w: number) => Math.max(0, Math.round(w));

/** Cible d'un segment à un instant donné, en watts. null en mode libre. */
export function segmentTarget(seg: Segment, elapsedInSeg: number, ftp: number, intensity = 1): number | null {
  if (seg.mode === 'free') return null;
  const progress = seg.durationSec > 0 ? Math.min(1, Math.max(0, elapsedInSeg / seg.durationSec)) : 0;
  const value = seg.end === undefined ? seg.start : seg.start + (seg.end - seg.start) * progress;
  if (seg.unit === 'watts') return roundWatts(value);
  return roundWatts(value * ftp * intensity);
}

/** Bornes de la cible d'un segment (pour le profil). */
export function segmentRange(seg: Segment, ftp: number, intensity = 1): { from: number; to: number } | null {
  const a = segmentTarget(seg, 0, ftp, intensity);
  const b = segmentTarget(seg, seg.durationSec, ftp, intensity);
  return a === null || b === null ? null : { from: a, to: b };
}

/** Index du premier segment après le bloc de test courant (pour « Fin du test »). */
export function nextAfterTest(w: Workout, index: number): number {
  let i = index;
  while (i < w.segments.length && w.segments[i].kind === 'test') i++;
  return i;
}

/**
 * Surveille la condition d'arrêt du test en rampe :
 * renvoie true quand la cadence est restée sous le seuil assez longtemps.
 */
export class LowCadenceDetector {
  private belowSince: number | null = null;

  constructor(
    private readonly threshold: number,
    private readonly seconds: number,
  ) {}

  /** @param t seconde écoulée ; @param cadence cadence courante (null = inconnue). */
  update(t: number, cadence: number | null): boolean {
    if (cadence !== null && cadence >= this.threshold) {
      this.belowSince = null;
      return false;
    }
    if (this.belowSince === null) this.belowSince = t;
    return t - this.belowSince >= this.seconds;
  }

  reset(): void {
    this.belowSince = null;
  }
}

/**
 * Protection ERG : sous 40 rpm on relâche la consigne (le Kickr passerait sinon
 * en résistance très forte), puis on la rétablit quand le cycliste repédale.
 */
export class ErgReleaseGuard {
  private released = false;
  private lowSince: number | null = null;
  private highSince: number | null = null;

  constructor(
    private readonly releaseBelow = 40,
    private readonly resumeAbove = 50,
    private readonly delaySec = 2,
  ) {}

  get isReleased(): boolean {
    return this.released;
  }

  /** Renvoie true si l'état (relâché / actif) vient de changer. */
  update(t: number, cadence: number | null): boolean {
    const c = cadence ?? 0;
    if (!this.released) {
      if (c < this.releaseBelow) {
        this.lowSince ??= t;
        if (t - this.lowSince >= this.delaySec) {
          this.released = true;
          this.lowSince = null;
          return true;
        }
      } else {
        this.lowSince = null;
      }
    } else {
      if (c >= this.resumeAbove) {
        this.highSince ??= t;
        if (t - this.highSince >= this.delaySec) {
          this.released = false;
          this.highSince = null;
          return true;
        }
      } else {
        this.highSince = null;
      }
    }
    return false;
  }

  reset(): void {
    this.released = false;
    this.lowSince = null;
    this.highSince = null;
  }
}
