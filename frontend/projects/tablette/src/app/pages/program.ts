import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  SlotRef,
  SlotState,
  Workout,
  displayDurationMin,
  formatDate,
  nextSlot,
  programCompletion,
  programStats,
  slotState,
  workoutRating, tr } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { ProgramsService } from '../services/programs.service';
import { LevelBadge } from '../shared/level-badge';
import { TopBar } from '../shared/top-bar';
import { WeekBars } from '../shared/week-bars';
import { I18nService } from '../services/i18n.service';

interface SlotRow {
  ref: SlotRef;
  workout: Workout | undefined;
  state: SlotState;
  isNext: boolean;
}

/** Détail d'un programme et suivi semaine par semaine quand il est en cours. */
@Component({
  selector: 'app-program',
  imports: [TopBar, RouterLink, LevelBadge, WeekBars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (program(); as p) {
      <app-top-bar [title]="t(p.name)" />
      <div class="page grid">
        <section class="panel summary">
          <div class="row meta">
            <app-level-badge [level]="stats().level" [from]="stats().levelFrom" [to]="stats().levelTo" />
            <span class="muted num">
              {{ t('{a} semaines, {b} séances, environ {c} par semaine', { a: stats().weeks, b: stats().sessions, c: hours(stats().avgWeeklyMinutes) }) }}
            </span>
            @if (p.origin === 'perso') {
              <span class="perso">{{ t('Perso') }}</span>
            }
          </div>
          @if (p.description) {
            <p class="muted">{{ t(p.description) }}</p>
          }
          <app-week-bars [stats]="stats()" [weeks]="p.weeks" [height]="80" [current]="currentWeek()" />
        </section>

        @if (active()) {
          <section class="panel follow">
            <div class="row">
              <b>{{ t('En cours depuis le {a}', { a: startedAt() }) }}</b>
              <span class="spacer"></span>
              <span class="muted num">{{ t('{a} faite(s), {b} sautée(s), {c} au total', { a: completion()?.done, b: completion()?.skipped, c: completion()?.total }) }}</span>
            </div>
            <div class="progress"><i [style.width.%]="progressPct()"></i></div>
            @if (next(); as n) {
              <div class="row next">
                <div>
                  <div class="muted small">{{ t('Prochaine séance : semaine {a}, séance {b}', { a: n.ref.week + 1, b: n.ref.slot + 1 }) }}</div>
                  <div class="next-name">{{ n.workout ? t(n.workout.name) : t('Séance introuvable') }}</div>
                </div>
                <span class="spacer"></span>
                <button class="btn primary" (click)="start(n.ref)" [disabled]="!n.workout">{{ t('Démarrer') }}</button>
              </div>
            } @else {
              <div class="notice ok">
                {{ t('Programme terminé, bravo ! Tu peux le recommencer ou en choisir un autre.') }}
              </div>
            }
            <div class="row wrap">
              <button class="btn small ghost" (click)="restart()">
                {{ confirm() === 'restart' ? t('Toucher encore pour recommencer à zéro') : t('Recommencer') }}
              </button>
              <button class="btn small danger" (click)="abandon()">
                {{ confirm() === 'abandon' ? t('Toucher encore pour abandonner') : t('Abandonner le programme') }}
              </button>
            </div>
          </section>
        } @else {
          <section class="panel follow">
            @if (data.activeProgram(); as other) {
              <p class="muted">{{ t('Tu suis déjà « {a} » : commencer celui-ci le remplacera (ton historique est conservé).', { a: t(other.name) }) }}</p>
            }
            @if (stats().missing) {
              <p class="notice error">{{ t("Certaines séances de ce programme n'existent plus : modifie-le avant de le commencer.") }}</p>
            }
            <button class="btn primary big" (click)="begin()" [disabled]="stats().missing > 0">
              {{ confirm() === 'begin' ? t('Toucher encore pour remplacer le programme en cours') : t('Commencer ce programme') }}
            </button>
          </section>
        }

        @for (w of weeks(); track $index; let wi = $index) {
          <section class="panel week" [class.current]="wi === currentWeek()">
            <div class="row whead">
              <h3>{{ t('Semaine {a}', { a: wi + 1 }) }}</h3>
              @if (p.weeks[wi].recovery) {
                <span class="tag">{{ t('Récupération') }}</span>
              }
              <span class="spacer"></span>
              <span class="muted num">{{ stats().perWeek[wi].minutes }} min</span>
            </div>
            @for (r of w; track $index) {
              <div class="slot" [class.next]="r.isNext" [class.done]="r.state === 'done'" [class.skipped]="r.state === 'skipped'">
                <span class="state" [attr.aria-label]="stateLabel(r.state)">{{ stateIcon(r.state) }}</span>
                <div class="sinfo">
                  <div class="sname">{{ r.ref.slot + 1 }}. {{ r.workout ? t(r.workout.name) : t('Séance introuvable') }}</div>
                  @if (r.workout; as wk) {
                    <div class="row smeta">
                      <span class="muted num">{{ minutes(wk) }} min</span>
                      @if (wk.category === 'seance') {
                        <app-level-badge [level]="rating(wk).level" [score]="rating(wk).score" />
                      } @else {
                        <span class="tag">{{ t('Test FTP') }}</span>
                      }
                    </div>
                  }
                </div>
                @if (active()) {
                  <div class="sactions">
                    @if (r.state === 'todo') {
                      <button class="btn small" (click)="skip(r.ref)">{{ t('Sauter') }}</button>
                      <button class="btn small" [class.primary]="r.isNext" [class.ghost]="!r.isNext" (click)="start(r.ref)"
                        [disabled]="!r.workout">{{ t('Démarrer') }}</button>
                    } @else {
                      <button class="btn small ghost" (click)="reset(r.ref)">{{ r.state === 'done' ? t('Décocher') : t('Rétablir') }}</button>
                    }
                  </div>
                }
              </div>
            }
          </section>
        }
      </div>
    } @else {
      <app-top-bar [title]="t('Programme')" />
      <div class="page"><p class="notice error">{{ t('Programme introuvable.') }}</p>
        <a class="btn" routerLink="/programmes">{{ t('Voir les programmes') }}</a></div>
    }
  `,
  styles: `
    .summary,
    .follow {
      display: grid;
      gap: 12px;
    }
    .summary p,
    .follow p {
      margin: 0;
      line-height: 1.4;
    }
    .meta {
      gap: 12px;
      flex-wrap: wrap;
      font-size: 15px;
    }
    .perso {
      font-size: 14px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: var(--radius-pill);
      background: var(--note-bg);
      color: var(--note-ink);
    }
    .progress {
      height: 12px;
      background: var(--panel-2);
      border-radius: var(--radius);
      overflow: hidden;
    }
    .progress i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
    .small {
      font-size: 14px;
    }
    .next-name {
      font-size: 24px;
      font-weight: 700;
    }
    .wrap {
      flex-wrap: wrap;
    }
    .big {
      min-height: 68px;
      font-size: 22px;
    }
    .week {
      display: grid;
      gap: 8px;
    }
    .week.current {
      outline: 2px solid var(--accent);
    }
    .whead h3 {
      font-size: 20px;
    }
    .slot {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 10px 12px;
      border-radius: var(--radius);
      background: var(--panel-2);
    }
    .slot.next {
      outline: 2px solid var(--accent);
    }
    .slot.done .sname,
    .slot.skipped .sname {
      color: var(--muted);
    }
    .slot.skipped .sname {
      text-decoration: line-through;
    }
    .state {
      font-size: 22px;
      width: 28px;
      text-align: center;
    }
    .slot.done .state {
      color: var(--ok);
    }
    .sinfo {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 4px;
    }
    .sname {
      font-size: 18px;
      font-weight: 600;
    }
    .smeta {
      gap: 10px;
      font-size: 15px;
    }
    .sactions {
      display: flex;
      gap: 8px;
    }
    @media (max-width: 700px) {
      .slot {
        flex-wrap: wrap;
      }
      .sactions {
        flex-basis: 100%;
        justify-content: flex-end;
      }
      .next {
        flex-wrap: wrap;
      }
      .next .btn {
        flex: 1 1 100%;
      }
    }
  `,
})
export class ProgramPage {
  readonly t = inject(I18nService).t;
  readonly id = input.required<string>();
  readonly data = inject(DataService);
  private readonly programs = inject(ProgramsService);
  private readonly router = inject(Router);

  readonly confirm = signal<'begin' | 'restart' | 'abandon' | null>(null);
  private confirmTimer: ReturnType<typeof setTimeout> | null = null;

  readonly program = computed(() => this.data.findProgram(this.id()) ?? null);
  readonly stats = computed(() => programStats(this.program() ?? { weeks: [] }, (i) => this.data.findAnyWorkout(i)));
  readonly active = computed(() => this.data.progress()?.programId === this.id());
  readonly completion = computed(() => {
    const p = this.program();
    const pr = this.data.progress();
    return p && pr && this.active() ? programCompletion(p, pr) : null;
  });
  readonly progressPct = computed(() => {
    const c = this.completion();
    return c && c.total ? ((c.done + c.skipped) / c.total) * 100 : 0;
  });
  readonly startedAt = computed(() => {
    const pr = this.data.progress();
    return pr ? formatDate(pr.startedAt) : '';
  });

  private readonly nextRef = computed(() => {
    const p = this.program();
    const pr = this.data.progress();
    return p && pr && this.active() ? nextSlot(p, pr) : null;
  });
  readonly next = computed(() => {
    const ref = this.nextRef();
    const p = this.program();
    return ref && p ? { ref, workout: this.programs.slotWorkout(p, ref) } : null;
  });
  readonly currentWeek = computed(() => (this.active() ? (this.nextRef()?.week ?? null) : null));

  readonly weeks = computed<SlotRow[][]>(() => {
    const p = this.program();
    if (!p) return [];
    const pr = this.active() ? this.data.progress() : null;
    const n = this.nextRef();
    return p.weeks.map((w, week) =>
      w.workoutIds.map((id, slot) => ({
        ref: { week, slot },
        workout: this.data.findAnyWorkout(id),
        state: slotState(pr, week, slot),
        isNext: !!n && n.week === week && n.slot === slot,
      })),
    );
  });

  rating(w: Workout) {
    return workoutRating(w);
  }

  minutes(w: Workout): number {
    return displayDurationMin(w);
  }

  hours(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return h ? `${h} h ${m.toString().padStart(2, '0')}` : `${m} min`;
  }

  stateIcon(s: SlotState): string {
    return s === 'done' ? '✓' : s === 'skipped' ? '↷' : '○';
  }

  stateLabel(s: SlotState): string {
    return s === 'done' ? tr('Faite') : s === 'skipped' ? tr('Sautée') : tr('À faire');
  }

  /** Les actions qui effacent quelque chose demandent une seconde pression. */
  private confirmed(kind: 'begin' | 'restart' | 'abandon'): boolean {
    if (this.confirm() === kind) {
      if (this.confirmTimer) clearTimeout(this.confirmTimer);
      this.confirm.set(null);
      return true;
    }
    this.confirm.set(kind);
    if (this.confirmTimer) clearTimeout(this.confirmTimer);
    this.confirmTimer = setTimeout(() => this.confirm.set(null), 3000);
    return false;
  }

  async begin(): Promise<void> {
    if (this.data.activeProgram() && !this.confirmed('begin')) return;
    await this.data.startProgram(this.id());
  }

  async restart(): Promise<void> {
    if (!this.confirmed('restart')) return;
    await this.data.startProgram(this.id());
  }

  async abandon(): Promise<void> {
    if (!this.confirmed('abandon')) return;
    await this.data.abandonProgram();
  }

  skip(ref: SlotRef): Promise<void> {
    return this.data.setSlotState(ref, 'skipped');
  }

  reset(ref: SlotRef): Promise<void> {
    return this.data.setSlotState(ref, 'todo');
  }

  start(ref: SlotRef): Promise<void> {
    const p = this.program();
    return p ? this.programs.startSlot(p, ref) : Promise.resolve();
  }
}
