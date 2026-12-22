import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Course, courseLength, elevationAt } from '@gruppetto/core';

/** Couleur d'une pente, du vert (facile) au rouge foncé (très raide) ; descentes en bleu. */
export function gradeColor(g: number): string {
  if (g < -1) return '#3b82f6';
  if (g < 3) return '#22c55e';
  if (g < 6) return '#eab308';
  if (g < 9) return '#f97316';
  if (g < 12) return '#ef4444';
  return '#991b1b';
}

interface Slice {
  points: string;
  color: string;
}

/** Profil d'altitude d'un circuit, coloré selon la pente, avec la position du cycliste. */
@Component({
  selector: 'app-elevation-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 1000 ' + height()" preserveAspectRatio="none" [style.height.px]="height()">
      @for (s of slices(); track $index) {
        <polygon [attr.points]="s.points" [attr.fill]="s.color" />
      }
      @if (marker(); as m) {
        <rect x="0" y="0" [attr.width]="m.x" [attr.height]="height()" fill="rgba(14,16,20,0.5)" />
        <line [attr.x1]="m.x" [attr.x2]="m.x" y1="0" [attr.y2]="height()" stroke="#fff" stroke-width="3" />
        <circle [attr.cx]="m.x" [attr.cy]="m.y" r="7" fill="#fff" stroke="#0e1014" stroke-width="3" />
      }
    </svg>
    @if (labels()) {
      <div class="labels num">
        <span>{{ minEle() }} m</span>
        <span>{{ km() }} km</span>
        <span>{{ maxEle() }} m</span>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      width: 100%;
      display: block;
      border-radius: 10px;
      background: #12151b;
    }
    .labels {
      display: flex;
      justify-content: space-between;
      color: var(--muted);
      font-size: 14px;
      margin-top: 4px;
    }
  `,
})
export class ElevationProfile {
  readonly course = input.required<Course>();
  /** Distance parcourue (m) ; null = pas de curseur. */
  readonly position = input<number | null>(null);
  readonly height = input(120);
  readonly labels = input(true);
  /** Portion affichée (m) autour de la position ; null = tout le circuit. */
  readonly window = input<number | null>(null);

  private readonly range = computed(() => {
    const len = courseLength(this.course());
    const w = this.window();
    const pos = this.position() ?? 0;
    if (!w || w >= len) return { from: 0, to: len };
    const from = Math.max(0, Math.min(len - w, pos - w * 0.25));
    return { from, to: from + w };
  });

  private readonly bounds = computed(() => {
    const c = this.course();
    const { from, to } = this.range();
    const eles = c.points.filter((p) => p.d >= from && p.d <= to).map((p) => p.ele);
    eles.push(elevationAt(c, from), elevationAt(c, to));
    const min = Math.min(...eles);
    const max = Math.max(...eles);
    // Au moins 60 m d'amplitude pour que les circuits plats ne paraissent pas montagneux.
    const span = Math.max(60, max - min);
    return { min, max, span };
  });

  readonly minEle = computed(() => Math.round(this.bounds().min));
  readonly maxEle = computed(() => Math.round(this.bounds().max));
  readonly km = computed(() => {
    const { from, to } = this.range();
    return ((to - from) / 1000).toFixed(1).replace('.', ',');
  });

  private x(d: number): number {
    const { from, to } = this.range();
    return ((d - from) / (to - from)) * 1000;
  }

  private y(ele: number): number {
    const h = this.height();
    const { min, span } = this.bounds();
    return h - 6 - ((ele - min) / span) * (h - 16);
  }

  readonly slices = computed<Slice[]>(() => {
    const c = this.course();
    const { from, to } = this.range();
    const h = this.height();
    const n = 100;
    const step = (to - from) / n;
    const out: Slice[] = [];
    for (let i = 0; i < n; i++) {
      const a = from + i * step;
      const b = a + step;
      const ea = elevationAt(c, a);
      const eb = elevationAt(c, b);
      const g = ((eb - ea) / step) * 100;
      const xa = this.x(a);
      const xb = this.x(b) + 0.6;
      out.push({
        points: `${xa},${h} ${xa},${this.y(ea)} ${xb},${this.y(eb)} ${xb},${h}`,
        color: gradeColor(g),
      });
    }
    return out;
  });

  readonly marker = computed(() => {
    const p = this.position();
    if (p === null) return null;
    return { x: this.x(p), y: this.y(elevationAt(this.course(), p)) };
  });
}
