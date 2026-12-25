import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Workout, segmentTarget, zoneFor } from '@gruppetto/core';

interface Bar {
  x: number;
  w: number;
  points: string;
  color: string;
}

/** Profil d'une séance : un bloc par segment, coloré selon la zone, avec curseur de progression. */
@Component({
  selector: 'app-workout-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 1000 ' + height()" preserveAspectRatio="none" [style.height.px]="height()">
      @for (b of bars(); track $index) {
        <polygon [attr.points]="b.points" [attr.fill]="b.color" />
      }
      @if (cursor() !== null) {
        <rect [attr.x]="0" y="0" [attr.width]="cursor()" [attr.height]="height()" style="fill: var(--done-overlay)" />
        <rect [attr.x]="cursor()! - 2" y="0" width="4" [attr.height]="height()" style="fill: var(--cursor)" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      width: 100%;
      display: block;
      border-radius: var(--radius);
      background: var(--chart-bg);
      border: 1px solid var(--panel-border);
    }
  `,
})
export class WorkoutProfile {
  readonly workout = input.required<Workout>();
  readonly ftp = input.required<number>();
  readonly intensity = input(1);
  /** Secondes écoulées dans la séance (null = pas de curseur). */
  readonly position = input<number | null>(null);
  readonly height = input(90);
  /** Pour la rampe : nombre de paliers affichés (le test s'arrête avant la fin). */
  readonly maxSegments = input<number | null>(null);

  private readonly segments = computed(() => {
    const w = this.workout();
    if (w.testType !== 'rampe') return w.segments;
    // Rampe : échauffement + 12 paliers + retour au calme suffisent pour l'aperçu.
    const shown = this.maxSegments() ?? 12;
    const tests = w.segments.filter((s) => s.kind === 'test').slice(0, shown);
    return [w.segments[0], ...tests, w.segments[w.segments.length - 1]];
  });

  private readonly total = computed(() => this.segments().reduce((a, s) => a + s.durationSec, 0));

  readonly bars = computed<Bar[]>(() => {
    const ftp = this.ftp();
    const segs = this.segments();
    const total = this.total();
    const h = this.height();
    const targets = segs.map((s) => [
      segmentTarget(s, 0, ftp, this.intensity()) ?? ftp * 0.95,
      segmentTarget(s, s.durationSec, ftp, this.intensity()) ?? ftp * 0.95,
    ]);
    const max = Math.max(ftp * 0.6, ...targets.flat()) * 1.1;
    let x = 0;
    return segs.map((s, i) => {
      const w = (s.durationSec / total) * 1000;
      const [a, b] = targets[i];
      const ya = h - (a / max) * (h - 6);
      const yb = h - (b / max) * (h - 6);
      const bar: Bar = {
        x,
        w,
        points: `${x},${h} ${x},${ya} ${x + w},${yb} ${x + w},${h}`,
        color: s.mode === 'free' ? '#9aa0a6' : zoneFor((a + b) / 2, ftp).color,
      };
      x += w;
      return bar;
    });
  });

  readonly cursor = computed(() => {
    const p = this.position();
    if (p === null) return null;
    return Math.min(1000, (p / this.total()) * 1000);
  });
}
