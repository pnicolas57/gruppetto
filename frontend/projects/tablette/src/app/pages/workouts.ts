import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  DIFFICULTY_LEVELS,
  FTP_TESTS,
  WORKOUT_TYPE_LABELS,
  Workout,
  WorkoutRating,
  displayDurationMin,
  levelInfo,
  workoutRating, _t, tr } from '@gruppetto/core';
import {
  DEFAULT_WORKOUT_FILTERS,
  DataService,
  DurationFilter,
  OriginFilter,
  WorkoutFilters,
  WorkoutSort,
} from '../services/data.service';
import { PlayerService } from '../services/player.service';
import { SensorsService } from '../services/sensors.service';
import { TopBar } from '../shared/top-bar';
import { WorkoutProfile } from '../shared/workout-profile';
import { I18nService } from '../services/i18n.service';

interface Card {
  workout: Workout;
  minutes: number;
  rating: WorkoutRating | null;
}

const DURATIONS: { value: DurationFilter; label: string; test: (m: number) => boolean }[] = [
  { value: 'toutes', label: _t('Toutes'), test: () => true },
  { value: 'courte', label: _t('≤ 30 min'), test: (m) => m <= 30 },
  { value: 'moyenne', label: _t('30–45 min'), test: (m) => m > 30 && m <= 45 },
  { value: 'longue', label: _t('45–60 min'), test: (m) => m > 45 && m <= 60 },
  { value: 'tres-longue', label: _t('> 60 min'), test: (m) => m > 60 },
];

const ORIGINS: { value: OriginFilter; label: string }[] = [
  { value: 'toutes', label: _t('Toutes') },
  { value: 'app', label: _t("De l'appli") },
  { value: 'perso', label: _t('Mes séances') },
];

const SORTS: { value: WorkoutSort; label: string }[] = [
  { value: 'difficulte', label: _t('Difficulté') },
  { value: 'duree', label: _t('Durée') },
  { value: 'nom', label: _t('Nom') },
];

/** Liste des séances (route /seances, avec filtres et tri) ou des tests FTP (route /tests). */
@Component({
  selector: 'app-workouts',
  imports: [TopBar, WorkoutProfile, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="mode() === 'tests' ? t('Test FTP') : t('Séances')" />
    <div class="page">
      @if (mode() === 'tests') {
        <p class="notice">
          {{ t("Commence par la rampe : elle est courte et tu t'arrêtes quand tu ne peux plus suivre. Le test de 20 minutes est plus exigeant. Si tu n'as pas fait de sport depuis longtemps, demande l'avis d'un médecin avant un premier effort à fond.") }}
        </p>
      } @else {
        <div class="row create">
          <a class="btn primary" routerLink="/editeur">{{ t('+ Créer une séance') }}</a>
          <span class="muted hint">{{ t("ou « Dupliquer » une séance ci-dessous pour partir d'elle") }}</span>
        </div>
        <section class="panel filters">
          <div class="frow">
            <span class="flabel">{{ t('Origine') }}</span>
            <div class="chips">
              @for (o of origins; track o.value) {
                <button class="chip" [class.on]="filters().origin === o.value" (click)="setOrigin(o.value)">
                  {{ t(o.label) }}
                  @if (o.value === 'perso') {
                    <span class="num muted">({{ data.customDocs().length }})</span>
                  }
                </button>
              }
            </div>
          </div>
          <div class="frow">
            <span class="flabel">{{ t('Niveau') }}</span>
            <div class="chips">
              @for (l of levels; track l.level) {
                <button class="chip" [class.on]="levelOn(l.level)" (click)="toggleLevel(l.level)">
                  <i [style.background]="l.color"></i>{{ t(l.name) }}
                </button>
              }
            </div>
          </div>
          <div class="frow">
            <span class="flabel">{{ t('Durée') }}</span>
            <div class="chips">
              @for (d of durations; track d.value) {
                <button class="chip" [class.on]="filters().duration === d.value" (click)="setDuration(d.value)">
                  {{ t(d.label) }}
                </button>
              }
            </div>
          </div>
          <div class="frow">
            <span class="flabel">{{ t('Trier par') }}</span>
            <div class="chips">
              @for (s of sorts; track s.value) {
                <button class="chip" [class.on]="filters().sort === s.value" (click)="setSort(s.value)">
                  {{ t(s.label) }}
                </button>
              }
            </div>
            <span class="spacer"></span>
            <span class="muted count num">{{ cards().length > 1 ? t('{n} séances', { n: cards().length }) : t('{n} séance', { n: cards().length }) }}</span>
            @if (filtered()) {
              <button class="btn small ghost" (click)="reset()">{{ t('Tout afficher') }}</button>
            }
          </div>
        </section>
      }

      @if (sensors.trainerState() !== 'connecte') {
        <p class="notice error">{{ t("Le home trainer n'est pas connecté : la séance démarrera dès qu'il le sera.") }}</p>
      }

      <div class="list">
        @for (c of cards(); track c.workout.id) {
          <div class="card">
            <button class="card-main" (click)="start(c.workout)">
              <div class="row head">
                <h2>{{ t(c.workout.name) }}</h2>
                <span class="spacer"></span>
                <span class="tag num">{{ c.minutes }} min</span>
              </div>
              @if (c.rating; as r) {
                <div class="row meta">
                  <span class="badge" [style.background]="info(r).color + '26'" [style.color]="info(r).color">
                    {{ t(info(r).name) }} ({{ r.score }})
                  </span>
                  @if (c.workout.origin === 'perso') {
                    <span class="perso">{{ t('Perso') }}</span>
                  }
                  <span class="muted type">{{ typeLabel(c.workout) }}</span>
                </div>
              }
              @if (c.workout.description) {
                <p class="muted">{{ t(c.workout.description) }}</p>
              } @else {
                <p></p>
              }
              <app-workout-profile [workout]="c.workout" [ftp]="data.ftp()" [height]="70" />
            </button>
            @if (mode() === 'seances') {
              <div class="row card-actions">
                @if (c.workout.origin === 'perso') {
                  <a class="btn small" [routerLink]="['/editeur', c.workout.id]">{{ t('Modifier') }}</a>
                }
                <a class="btn small ghost" routerLink="/editeur" [queryParams]="{ copie: c.workout.id }">{{ t('Dupliquer') }}</a>
                <span class="spacer"></span>
                <button class="btn small primary" (click)="start(c.workout)">{{ t('Démarrer') }}</button>
              </div>
            }
          </div>
        } @empty {
          <p class="muted">{{ t('Aucune séance ne correspond à ces filtres.') }}</p>
        }
      </div>
    </div>
  `,
  styles: `
    .notice {
      margin-top: 0;
    }
    .filters {
      display: grid;
      gap: 12px;
      margin-bottom: 18px;
      padding: 16px 20px;
    }
    .frow {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .flabel {
      color: var(--muted);
      font-size: 15px;
      min-width: 82px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .chip {
      appearance: none;
      border: 2px solid var(--line);
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: 16px;
      border-radius: var(--radius-pill);
      min-height: 44px;
      padding: 0 16px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }
    .chip.on {
      background: var(--panel-2);
      border-color: var(--accent);
    }
    .chip i {
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }
    .count {
      font-size: 15px;
    }
    .list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 18px;
    }
    .create {
      margin-bottom: 14px;
      flex-wrap: wrap;
    }
    .hint {
      font-size: 15px;
    }
    .card {
      background: var(--panel);
      border-radius: var(--radius);
      padding: 20px;
      display: flex;
      flex-direction: column;
    }
    .card-main {
      appearance: none;
      border: 0;
      background: transparent;
      text-align: left;
      font: inherit;
      color: var(--text);
      padding: 0;
      cursor: pointer;
    }
    .card-main:active {
      filter: brightness(1.25);
    }
    .card-actions {
      margin-top: 14px;
      gap: 10px;
    }
    .perso {
      font-size: 14px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: var(--radius-pill);
      background: var(--note-bg);
      color: var(--note-ink);
    }
    .card p {
      margin: 8px 0 14px;
      font-size: 16px;
      line-height: 1.4;
      min-height: 44px;
    }
    .head h2 {
      font-size: 24px;
    }
    .meta {
      margin-top: 8px;
      gap: 10px;
    }
    .badge {
      font-size: 15px;
      font-weight: 600;
      padding: 4px 12px;
      border-radius: var(--radius-pill);
      white-space: nowrap;
    }
    .type {
      font-size: 15px;
    }
    @media (max-width: 700px) {
      .filters {
        padding: 14px;
        gap: 10px;
      }
      .flabel {
        min-width: 0;
        flex-basis: 100%;
        font-size: 14px;
      }
      .chip {
        font-size: 15px;
        min-height: 40px;
        padding: 0 12px;
      }
      .list {
        grid-template-columns: 1fr;
        gap: 12px;
      }
      .card {
        padding: 16px;
      }
      .card p {
        min-height: 0;
      }
      .head h2 {
        font-size: 20px;
      }
    }
  `,
})
export class WorkoutsPage {
  readonly t = inject(I18nService).t;
  readonly mode = input<'seances' | 'tests'>('seances');
  readonly data = inject(DataService);
  readonly sensors = inject(SensorsService);
  private readonly player = inject(PlayerService);
  private readonly router = inject(Router);

  readonly levels = DIFFICULTY_LEVELS;
  readonly durations = DURATIONS;
  readonly sorts = SORTS;
  readonly origins = ORIGINS;
  readonly filters = this.data.workoutFilters;

  readonly filtered = computed(() => {
    const f = this.filters();
    return f.levels.length > 0 || f.duration !== 'toutes' || f.origin !== 'toutes';
  });

  readonly cards = computed<Card[]>(() => {
    if (this.mode() === 'tests') {
      return FTP_TESTS.map((w) => ({ workout: w, minutes: displayDurationMin(w), rating: null }));
    }
    const f = this.filters();
    const durationTest = DURATIONS.find((d) => d.value === f.duration)?.test ?? (() => true);
    const cards = this.data
      .allWorkouts()
      .map((w) => ({ workout: w, minutes: displayDurationMin(w), rating: workoutRating(w) }))
      .filter((c) => f.origin === 'toutes' || (c.workout.origin ?? 'app') === f.origin)
      .filter((c) => f.levels.length === 0 || f.levels.includes(c.rating.level))
      .filter((c) => durationTest(c.minutes));
    const byName = (a: Card, b: Card) => a.workout.name.localeCompare(b.workout.name, 'fr');
    const score = (c: Card) => c.rating?.score ?? 0;
    return cards.sort((a, b) =>
      f.sort === 'nom'
        ? byName(a, b)
        : f.sort === 'duree'
          ? a.minutes - b.minutes || score(a) - score(b)
          : score(a) - score(b) || byName(a, b),
    );
  });

  info(r: WorkoutRating) {
    return levelInfo(r.level);
  }

  typeLabel(w: Workout): string {
    return tr(WORKOUT_TYPE_LABELS[w.type]);
  }

  levelOn(level: number): boolean {
    return this.filters().levels.includes(level);
  }

  private update(patch: Partial<WorkoutFilters>): void {
    void this.data.setWorkoutFilters({ ...this.filters(), ...patch });
  }

  toggleLevel(level: number): void {
    const current = this.filters().levels;
    const next = current.includes(level) ? current.filter((l) => l !== level) : [...current, level].sort();
    // Tous les niveaux cochés = aucun filtre.
    this.update({ levels: next.length === DIFFICULTY_LEVELS.length ? [] : next });
  }

  setDuration(duration: DurationFilter): void {
    this.update({ duration });
  }

  setOrigin(origin: OriginFilter): void {
    this.update({ origin });
  }

  setSort(sort: WorkoutSort): void {
    this.update({ sort });
  }

  reset(): void {
    this.update({
      levels: DEFAULT_WORKOUT_FILTERS.levels,
      duration: DEFAULT_WORKOUT_FILTERS.duration,
      origin: DEFAULT_WORKOUT_FILTERS.origin,
    });
  }

  async start(w: Workout): Promise<void> {
    await this.player.start(w);
    await this.router.navigateByUrl('/effort');
  }
}
