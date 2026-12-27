import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Course, courseLength, elevationAt, formatDecimal, _t } from '@gruppetto/core';
import { DataService } from '../services/data.service';

/**
 * Couleur d'une pente, avec le code des pistes de ski repris par les bornes de col :
 * vert (moins de 4 %), bleu (4 à 7 %), rouge (7 à 10 %), noir (au-delà). Descentes en gris.
 */
export function gradeColor(g: number): string {
  if (g < -1) return '#8e9398';
  if (g < 4) return '#2e8b57';
  if (g < 7) return '#2563b8';
  if (g < 10) return '#c8302c';
  return '#1f2225';
}

export const GRADE_LEGEND = _t('vert moins de 4 %, bleu de 4 à 7 %, rouge de 7 à 10 %, noir au-delà');

let nextId = 0;

interface Slice {
  points: string;
  color: string;
}

/** Profil d'altitude d'un circuit, coloré selon la pente, avec la position du cycliste. */
@Component({
  selector: 'app-elevation-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 1000 ' + height()" preserveAspectRatio="none" [style.height.px]="height()" aria-hidden="true">
      @if (mode() === 'hatch') {
        <defs>
          <pattern [attr.id]="hatchId" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="9" stroke="#1b2430" stroke-width="2.5" />
          </pattern>
        </defs>
        <polygon [attr.points]="outline().rest" [attr.fill]="hatchFill" stroke="#1b2430" stroke-width="2" vector-effect="non-scaling-stroke" />
        @if (outline().done) {
          <polygon [attr.points]="outline().done" fill="#1b2430" />
        }
        @if (marker(); as m) {
          <line [attr.x1]="m.x" [attr.x2]="m.x" y1="0" [attr.y2]="height()" stroke="#c62828" stroke-width="4" vector-effect="non-scaling-stroke" />
        }
      } @else if (mode() === 'twotone') {
        <polygon [attr.points]="outline().rest" style="fill: var(--prof-rest)" />
        @if (outline().done) {
          <polygon [attr.points]="outline().done" style="fill: var(--prof-done)" />
        }
        @if (marker(); as m) {
          <line [attr.x1]="m.x" [attr.x2]="m.x" y1="0" [attr.y2]="height()" style="stroke: var(--prof-marker)" stroke-width="5" stroke-linecap="round" vector-effect="non-scaling-stroke" />
        }
      } @else if (mode() === 'hypso') {
        <defs>
          <clipPath [attr.id]="clipId">
            <polygon [attr.points]="outline().all" />
          </clipPath>
        </defs>
        <g [attr.clip-path]="clipFill">
          @for (b of hypso(); track $index) {
            <rect x="0" [attr.y]="b.y" width="1000" [attr.height]="b.h" [attr.fill]="b.color" />
          }
        </g>
        <polyline [attr.points]="outline().line" fill="none" stroke="#2d2a26" stroke-width="2" vector-effect="non-scaling-stroke" />
        @if (marker(); as m) {
          <line [attr.x1]="m.x" [attr.x2]="m.x" y1="0" [attr.y2]="height()" stroke="#c0392b" stroke-width="4" vector-effect="non-scaling-stroke" />
        }
      } @else {
        @for (s of slices(); track $index) {
          <polygon [attr.points]="s.points" [attr.fill]="s.color" />
        }
        @if (marker(); as m) {
          <rect x="0" y="0" [attr.width]="m.x" [attr.height]="height()" fill="rgba(31,34,37,0.45)" />
          <line [attr.x1]="m.x" [attr.x2]="m.x" y1="0" [attr.y2]="height()" stroke="#1f2225" stroke-width="4" vector-effect="non-scaling-stroke" />
        }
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
      background: var(--profile-bg);
      border-bottom: 2px solid var(--text);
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
  private readonly data = inject(DataService);
  /** Style imposé (aperçu d'un thème importé) ; sinon celui du thème en cours. */
  readonly profileStyle = input<string | null>(null);
  /** Style de profil du thème : couleurs de pente (ski), hachures, deux tons ou teintes d'altitude. */
  readonly mode = computed(() => this.profileStyle() ?? this.data.themeResolved().style.profile);
  private readonly uid = nextId++;
  readonly hatchId = `hachures-${this.uid}`;
  readonly hatchFill = `url(#${this.hatchId})`;
  readonly clipId = `relief-${this.uid}`;
  readonly clipFill = `url(#${this.clipId})`;

  /** Teintes d'altitude des cartes : quatre bandes du vert au brun. */
  readonly hypso = computed(() => {
    const h = this.height();
    const colors = ['#b9d7a8', '#e3d59b', '#d2a878', '#b38459'];
    const top = 10;
    const band = (h - top) / 4;
    return colors.map((color, i) => ({ color, y: h - (i + 1) * band - (i === 3 ? top : 0), h: band + (i === 3 ? top : 0) }));
  });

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
    return formatDecimal((to - from) / 1000, 1);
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

  /** Thème road book : partie faite en noir plein, reste en hachures. */
  readonly outline = computed(() => {
    const c = this.course();
    const { from, to } = this.range();
    const h = this.height();
    const pos = this.position();
    const n = 120;
    const step = (to - from) / n;
    const pts: { x: number; y: number; d: number }[] = [];
    for (let i = 0; i <= n; i++) {
      const d = from + i * step;
      pts.push({ x: this.x(d), y: this.y(elevationAt(c, d)), d });
    }
    const poly = (list: { x: number; y: number }[]) =>
      list.length < 2 ? '' : `${list[0].x},${h} ${list.map((p) => `${p.x},${p.y}`).join(' ')} ${list[list.length - 1].x},${h}`;
    const all = poly(pts);
    const line = pts.map((p) => `${p.x},${p.y}`).join(' ');
    if (pos === null || pos <= from) return { done: '', rest: all, all, line };
    const mid = { x: this.x(Math.min(pos, to)), y: this.y(elevationAt(c, Math.min(pos, to))) };
    const done = [...pts.filter((p) => p.d < pos), mid];
    const rest = [mid, ...pts.filter((p) => p.d > pos)];
    return { done: poly(done), rest: poly(rest), all, line };
  });

  readonly marker = computed(() => {
    const p = this.position();
    if (p === null) return null;
    return { x: this.x(p), y: this.y(elevationAt(this.course(), p)) };
  });
}
