import { ChangeDetectionStrategy, Component, computed, input, inject } from '@angular/core';
import { ProgramStats, ProgramWeek, levelForScore, levelInfo } from '@gruppetto/core';
import { I18nService } from '../services/i18n.service';

/** Charge prévue semaine par semaine (durée), colorée selon le niveau moyen ; récupération en clair. */
@Component({
  selector: 'app-week-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bars" [style.height.px]="height()">
      @for (b of bars(); track $index) {
        <div class="col" [class.current]="$index === current()">
          <div class="track">
            <div class="bar" [style.height.%]="b.pct" [style.background]="b.color" [class.recovery]="b.recovery"
              [attr.title]="t('Semaine {a} : {b} min', { a: $index + 1, b: b.minutes })"></div>
          </div>
          @if (labels()) {
            <span class="lbl num">{{ t('S{a}', { a: $index + 1 }) }}</span>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .bars {
      display: flex;
      align-items: flex-end;
      gap: 6px;
    }
    .col {
      flex: 1;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .track {
      flex: 1;
      width: 100%;
      position: relative;
      min-height: 0;
    }
    .bar {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      border-radius: var(--radius);
      min-height: 4px;
    }
    .bar.recovery {
      opacity: 0.45;
    }
    .current .bar {
      outline: 3px solid var(--text);
      outline-offset: 1px;
    }
    .lbl {
      font-size: 12px;
      color: var(--muted);
    }
  `,
})
export class WeekBars {
  readonly t = inject(I18nService).t;
  readonly stats = input.required<ProgramStats>();
  readonly weeks = input.required<ProgramWeek[]>();
  readonly height = input(70);
  readonly labels = input(true);
  /** Semaine en cours (surlignée). */
  readonly current = input<number | null>(null);

  readonly bars = computed(() => {
    const st = this.stats();
    const max = Math.max(1, ...st.perWeek.map((w) => w.minutes));
    return st.perWeek.map((w, i) => ({
      minutes: w.minutes,
      pct: (w.minutes / max) * 100,
      color: w.avgScore ? levelInfo(levelForScore(w.avgScore)).color : '#9aa0a6',
      recovery: !!this.weeks()[i]?.recovery,
    }));
  });
}
