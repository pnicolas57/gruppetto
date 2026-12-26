import { ChangeDetectionStrategy, Component, computed, input, inject } from '@angular/core';
import { SessionPoint, formatDuration } from '@gruppetto/core';
import { I18nService } from '../services/i18n.service';

/** Courbe d'une séance : consigne (gris), puissance lissée 10 s (orange), FC (rouge). */
@Component({
  selector: 'app-session-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="legend">
      <span><i style="background: var(--chart-power)"></i>{{ t('Puissance') }}</span>
      <span><i style="background: var(--chart-target)"></i>{{ t('Consigne') }}</span>
      @if (hasHr()) {
        <span><i style="background: var(--chart-hr)"></i>{{ t('Fréquence cardiaque') }}</span>
      }
      <span class="spacer"></span>
      <span class="muted num">{{ t('max {a} W', { a: maxPower() }) }}</span>
    </div>
    <svg viewBox="0 0 1000 240" preserveAspectRatio="none">
      @for (g of grid(); track g.y) {
        <line x1="0" x2="1000" [attr.y1]="g.y" [attr.y2]="g.y" style="stroke: var(--line)" stroke-width="1" />
      }
      <polyline [attr.points]="target()" fill="none" style="stroke: var(--chart-target)" stroke-width="3" vector-effect="non-scaling-stroke" />
      <polyline [attr.points]="power()" fill="none" style="stroke: var(--chart-power)" stroke-width="2.5" vector-effect="non-scaling-stroke" />
      @if (hasHr()) {
        <polyline [attr.points]="hr()" fill="none" style="stroke: var(--chart-hr)" stroke-width="2" vector-effect="non-scaling-stroke" />
      }
    </svg>
    <div class="axis muted num">
      <span>0:00</span><span>{{ end() }}</span>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      width: 100%;
      height: 240px;
      display: block;
      background: var(--chart-bg);
      border: 1px solid var(--panel-border);
      border-radius: var(--radius);
    }
    .legend {
      display: flex;
      gap: 18px;
      font-size: 15px;
      margin-bottom: 8px;
      align-items: center;
    }
    .legend i {
      display: inline-block;
      width: 14px;
      height: 4px;
      border-radius: var(--radius);
      margin-right: 6px;
      vertical-align: middle;
    }
    .spacer {
      flex: 1;
    }
    .axis {
      display: flex;
      justify-content: space-between;
      font-size: 14px;
      margin-top: 4px;
    }
    @media (max-width: 700px) {
      svg {
        height: 180px;
      }
      .legend {
        flex-wrap: wrap;
        gap: 6px 14px;
        font-size: 13px;
      }
    }
  `,
})
export class SessionChart {
  readonly t = inject(I18nService).t;
  readonly points = input.required<SessionPoint[]>();

  private readonly smoothed = computed(() => {
    const pts = this.points();
    const out: number[] = [];
    let sum = 0;
    const win: number[] = [];
    for (const p of pts) {
      const v = p.power ?? 0;
      win.push(v);
      sum += v;
      if (win.length > 10) sum -= win.shift()!;
      out.push(sum / win.length);
    }
    return out;
  });

  readonly maxPower = computed(() => Math.round(Math.max(0, ...this.points().map((p) => p.power ?? 0))));
  readonly hasHr = computed(() => this.points().some((p) => p.hr));
  private readonly scaleMax = computed(() =>
    Math.max(100, ...this.smoothed(), ...this.points().map((p) => p.target ?? 0)) * 1.1,
  );
  readonly end = computed(() => formatDuration(this.points().length));

  readonly grid = computed(() => [60, 120, 180].map((y) => ({ y })));

  private line(values: (number | null)[], max: number): string {
    const n = values.length;
    if (n < 2) return '';
    const step = Math.max(1, Math.floor(n / 600));
    const parts: string[] = [];
    for (let i = 0; i < n; i += step) {
      const v = values[i];
      if (v === null) continue;
      parts.push(`${((i / (n - 1)) * 1000).toFixed(1)},${(240 - (v / max) * 236).toFixed(1)}`);
    }
    return parts.join(' ');
  }

  readonly power = computed(() => this.line(this.smoothed(), this.scaleMax()));
  readonly target = computed(() => this.line(this.points().map((p) => p.target), this.scaleMax()));
  readonly hr = computed(() => {
    const hrs = this.points().map((p) => p.hr);
    const max = Math.max(...hrs.map((h) => h ?? 0)) * 1.15 || 200;
    return this.line(hrs, max);
  });
}
