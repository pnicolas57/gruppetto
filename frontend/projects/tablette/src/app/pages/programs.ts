import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Program, ProgramStats, programCompletion, programStats } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { LevelBadge } from '../shared/level-badge';
import { TopBar } from '../shared/top-bar';
import { WeekBars } from '../shared/week-bars';
import { I18nService } from '../services/i18n.service';

interface Card {
  program: Program;
  stats: ProgramStats;
  active: boolean;
  completion: { done: number; total: number } | null;
}

/** Liste des programmes livrés et perso. */
@Component({
  selector: 'app-programs',
  imports: [TopBar, RouterLink, LevelBadge, WeekBars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="t('Programmes')" />
    <div class="page">
      <div class="row create">
        <a class="btn primary" routerLink="/programme-editeur">{{ t('+ Créer un programme') }}</a>
        <span class="muted hint">{{ t("ou « Dupliquer » un programme pour l'adapter") }}</span>
      </div>
      <p class="muted intro">
        {{ t("Un programme enchaîne des semaines de séances numérotées : tu les fais quand tu veux dans la semaine, dans l'ordre conseillé. Un seul programme est suivi à la fois.") }}
      </p>

      <div class="list">
        @for (c of cards(); track c.program.id) {
          <div class="card" [class.active]="c.active">
            <a class="card-main" [routerLink]="['/programme', c.program.id]">
              <div class="row head">
                <h2>{{ t(c.program.name) }}</h2>
                <span class="spacer"></span>
                @if (c.active) {
                  <span class="current">{{ t('En cours') }}</span>
                }
                @if (c.program.origin === 'perso') {
                  <span class="perso">{{ t('Perso') }}</span>
                }
              </div>
              <div class="row meta">
                <app-level-badge [level]="c.stats.level" [from]="c.stats.levelFrom" [to]="c.stats.levelTo" />
                <span class="muted num">
                  {{ t('{a} semaines, {b} séances par semaine, environ {c} par semaine', { a: c.stats.weeks, b: perWeek(c), c: hours(c.stats.avgWeeklyMinutes) }) }}
                </span>
              </div>
              @if (c.program.description) {
                <p class="muted">{{ t(c.program.description) }}</p>
              }
              <app-week-bars [stats]="c.stats" [weeks]="c.program.weeks" [height]="56" [labels]="false" />
              @if (c.completion; as k) {
                <div class="progress"><i [style.width.%]="(k.done / k.total) * 100"></i></div>
                <div class="muted small num">{{ t('{a} séance(s) faite(s) sur {b}', { a: k.done, b: k.total }) }}</div>
              }
            </a>
            <div class="row actions">
              @if (c.program.origin === 'perso') {
                <a class="btn small" [routerLink]="['/programme-editeur', c.program.id]">{{ t('Modifier') }}</a>
              }
              <a class="btn small ghost" routerLink="/programme-editeur" [queryParams]="{ copie: c.program.id }">{{ t('Dupliquer') }}</a>
              <span class="spacer"></span>
              <a class="btn small primary" [routerLink]="['/programme', c.program.id]">{{ c.active ? t('Suivre') : t('Voir') }}</a>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .create {
      flex-wrap: wrap;
      margin-bottom: 6px;
    }
    .hint,
    .small {
      font-size: 15px;
    }
    .intro {
      margin: 8px 0 18px;
      font-size: 16px;
      line-height: 1.4;
    }
    .list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 18px;
    }
    .card {
      background: var(--panel);
      border-radius: var(--radius);
      padding: 20px;
      display: flex;
      flex-direction: column;
      border: 2px solid transparent;
    }
    .card.active {
      border-color: var(--accent);
    }
    .card-main {
      color: var(--text);
      text-decoration: none;
      display: grid;
      gap: 10px;
    }
    .card-main:active {
      filter: brightness(1.25);
    }
    .head h2 {
      font-size: 24px;
    }
    .meta {
      gap: 12px;
      flex-wrap: wrap;
      font-size: 15px;
    }
    .card p {
      margin: 0;
      font-size: 16px;
      line-height: 1.4;
    }
    .current,
    .perso {
      font-size: 14px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: var(--radius-pill);
    }
    .current {
      background: var(--accent);
      color: var(--accent-ink);
    }
    .perso {
      background: var(--note-bg);
      color: var(--note-ink);
    }
    .progress {
      height: 10px;
      background: var(--panel-2);
      border-radius: var(--radius);
      overflow: hidden;
    }
    .progress i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
    .actions {
      margin-top: 14px;
      gap: 10px;
    }
    @media (max-width: 700px) {
      .list {
        grid-template-columns: 1fr;
        gap: 12px;
      }
      .card {
        padding: 16px;
      }
      .head h2 {
        font-size: 20px;
      }
    }
  `,
})
export class ProgramsPage {
  readonly t = inject(I18nService).t;
  readonly data = inject(DataService);

  readonly cards = computed<Card[]>(() => {
    const progress = this.data.progress();
    const resolve = (id: string) => this.data.findAnyWorkout(id);
    return this.data
      .allPrograms()
      .map((program) => {
        const active = progress?.programId === program.id;
        return {
          program,
          stats: programStats(program, resolve),
          active,
          completion: active && progress ? programCompletion(program, progress) : null,
        };
      })
      .sort((a, b) => Number(b.active) - Number(a.active));
  });

  perWeek(c: Card): string {
    const counts = c.program.weeks.map((w) => w.workoutIds.length);
    const min = Math.min(...counts);
    const max = Math.max(...counts);
    return min === max ? `${min}` : `${min}–${max}`;
  }

  hours(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return h ? `${h} h ${m.toString().padStart(2, '0')}` : `${m} min`;
  }
}
