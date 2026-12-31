import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
  Course,
  CourseStats,
  FAMOUS_CHRONOS,
  FAMOUS_TRIATHLONS,
  FAMOUS_CLIMBS,
  GENERATED_TYPES,
  GeneratedType,
  Session,
  courseCode,
  courseRecords,
  courseStats,
  findCourse,
  formatDecimal,
  formatDuration,
  generateCourse,
  parseCourseCode,
  randomSeed,
  ridenCourseIds,
} from '@gruppetto/core';
import { CourseImportService } from '../services/course-import.service';
import { DataService } from '../services/data.service';
import { ElevationProfile } from '../shared/elevation-profile';
import { TopBar } from '../shared/top-bar';
import { I18nService } from '../services/i18n.service';

interface Card {
  course: Course;
  stats: CourseStats;
  best: number | null;
}

const LEVELS = [
  { level: 1 as const, label: 'Facile' },
  { level: 2 as const, label: 'Moyen' },
  { level: 3 as const, label: 'Difficile' },
];

/** Circuits : montées célèbres, générateur et circuits déjà roulés. */
@Component({
  selector: 'app-circuits',
  imports: [TopBar, RouterLink, ElevationProfile, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="t('Circuits')" />
    <div class="page">
      <p class="muted intro">
        {{ t("En mode simulation, le home trainer reproduit la pente du circuit : c'est toi qui choisis ton braquet et ta puissance, et ta vitesse est calculée à partir de ton poids et de la pente.") }}
      </p>

      <div class="row mine-head">
        <h2>{{ t('Mes circuits') }}</h2>
        <span class="spacer"></span>
        <label class="btn primary pick">
          {{ t('Importer un circuit') }}
          <input type="file" accept=".gpx,.tcx,application/gpx+xml,application/xml,text/xml" (change)="pick($event)" />
        </label>
      </div>
      @if (mine().length) {
        <div class="list">
          @for (c of mine(); track c.course.id) {
            <ng-container *ngTemplateOutlet="card; context: { $implicit: c }" />
          }
        </div>
      } @else {
        <p class="muted empty">
          {{ t('Importe tes propres parcours depuis un fichier GPX ou TCX (Komoot, Strava, Garmin…). Tu peux aussi ouvrir un fichier .gpx depuis une autre appli avec « Ouvrir avec Gruppetto ».') }}
        </p>
      }

      <h2>{{ t('Montées célèbres') }}</h2>
      <div class="list">
        @for (c of famous(); track c.course.id) {
          <ng-container *ngTemplateOutlet="card; context: { $implicit: c }" />
        }
      </div>

      <h2>{{ t('Contre-la-montre célèbres') }}</h2>
      <div class="list">
        @for (c of chronos(); track c.course.id) {
          <ng-container *ngTemplateOutlet="card; context: { $implicit: c }" />
        }
      </div>

      <h2>{{ t('Triathlons') }}</h2>
      <div class="list">
        @for (c of triathlons(); track c.course.id) {
          <ng-container *ngTemplateOutlet="card; context: { $implicit: c }" />
        }
      </div>

      <h2>{{ t('Générer un circuit') }}</h2>
      <section class="panel gen">
        <div class="frow">
          <span class="flabel">{{ t('Type') }}</span>
          <div class="chips">
            @for (ty of types; track ty.type) {
              <button class="chip" [class.on]="type() === ty.type" (click)="setType(ty.type)">{{ t(ty.label) }}</button>
            }
          </div>
        </div>
        <p class="muted desc">{{ typeDescription() }}</p>
        <div class="frow">
          <span class="flabel">{{ t('Niveau') }}</span>
          <div class="chips">
            @for (l of levels; track l.level) {
              <button class="chip" [class.on]="level() === l.level" (click)="setLevel(l.level)">{{ t(l.label) }}</button>
            }
          </div>
          <span class="spacer"></span>
          <button class="btn primary" (click)="reroll()">{{ t('Autre circuit') }}</button>
        </div>

        @if (preview(); as p) {
          <a class="preview" [routerLink]="['/circuit', p.course.id]">
            <div class="row">
              <b>{{ t(p.course.name) }}</b>
              <span class="tag num">{{ p.course.id }}</span>
              <span class="spacer"></span>
              <span class="muted num">{{ statLine(p.stats) }}</span>
            </div>
            <app-elevation-profile [course]="p.course" [height]="90" />
          </a>
          <div class="row">
            <span class="muted small">{{ t('Le code redonne toujours le même circuit, pour comparer tes temps.') }}</span>
            <span class="spacer"></span>
            <a class="btn small primary" [routerLink]="['/circuit', p.course.id]">{{ t('Voir ce circuit') }}</a>
          </div>
        }

        <div class="frow code">
          <span class="flabel">{{ t("J'ai un code") }}</span>
          <input
            type="text"
            placeholder="COL2-4821"
            [value]="code()"
            (input)="code.set($any($event.target).value)"
            (keyup.enter)="openCode()"
            autocapitalize="characters"
          />
          <button class="btn small" (click)="openCode()" [disabled]="!code().trim()">{{ t('Ouvrir') }}</button>
        </div>
        @if (codeError()) {
          <p class="notice error">{{ t('Code inconnu. Un code ressemble à « COL2-4821 » : type, niveau (1 à 3) et numéro.') }}</p>
        }
      </section>

      @if (ridden().length) {
        <h2>{{ t('Déjà roulés') }}</h2>
        <div class="list">
          @for (c of ridden(); track c.course.id) {
            <ng-container *ngTemplateOutlet="card; context: { $implicit: c }" />
          }
        </div>
      }
    </div>

    <ng-template #card let-c>
      <a class="card" [routerLink]="['/circuit', c.course.id]">
        <div class="row head">
          <h3>
            {{ t(c.course.name) }}
            @if (c.course.from) {
              <small class="from">{{ t('par {a}', { a: t(c.course.from) }) }}</small>
            } @else if (c.course.event) {
              <small class="from">{{ t(c.course.event) }}</small>
            }
          </h3>
          <span class="spacer"></span>
          @if (c.course.kind === 'genere') {
            <span class="tag num">{{ c.course.id }}</span>
          }
        </div>
        <div class="muted num">{{ statLine(c.stats) }}</div>
        <app-elevation-profile [course]="c.course" [height]="70" [labels]="false" />
        <div class="row foot">
          @if (c.course.winner; as w) {
            <span class="muted small num">{{ w.rider }} : {{ fmt(w.timeSec) }}</span>
          } @else if (c.course.reconstructed) {
            <span class="muted small">{{ t('Profil reconstitué') }}</span>
          }
          <span class="spacer"></span>
          @if (c.best !== null) {
            <span class="best num">{{ t('Record {a}', { a: fmt(c.best) }) }}</span>
          }
        </div>
      </a>
    </ng-template>
  `,
  styles: `
    .mine-head {
      margin: 22px 0 12px;
    }
    .mine-head h2 {
      margin: 0;
    }
    .pick {
      position: relative;
      overflow: hidden;
    }
    .pick input {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
    }
    .empty {
      margin: 0;
      font-size: 16px;
      line-height: 1.4;
    }
    .intro {
      margin: 0 0 18px;
      font-size: 16px;
      line-height: 1.4;
    }
    h2 {
      font-size: 22px;
      margin: 22px 0 12px;
    }
    .list {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }
    .card {
      background: var(--panel);
      border-radius: var(--radius);
      padding: 18px;
      display: grid;
      gap: 10px;
      color: var(--text);
      text-decoration: none;
    }
    .card:active,
    .preview:active {
      filter: brightness(1.25);
    }
    .head h3 {
      font-size: 22px;
    }
    .from {
      display: block;
      font-size: 15px;
      font-weight: 400;
      color: var(--muted);
    }
    .small {
      font-size: 14px;
    }
    .best {
      font-weight: 600;
      color: var(--accent);
    }
    .gen {
      display: grid;
      gap: 12px;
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
      cursor: pointer;
    }
    .chip.on {
      background: var(--panel-2);
      border-color: var(--accent);
    }
    .desc {
      margin: 0;
      font-size: 15px;
    }
    .preview {
      display: grid;
      gap: 8px;
      background: var(--panel-2);
      border-radius: var(--radius);
      padding: 14px;
      color: var(--text);
      text-decoration: none;
    }
    .code input {
      max-width: 220px;
      text-transform: uppercase;
    }
    @media (max-width: 1000px) {
      .list {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    @media (max-width: 700px) {
      .list {
        grid-template-columns: 1fr;
        gap: 12px;
      }
      .preview .row {
        flex-wrap: wrap;
      }
      .code input {
        max-width: none;
        flex: 1;
      }
    }
  `,
})
export class CircuitsPage implements OnInit {
  readonly t = inject(I18nService).t;
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly importer = inject(CourseImportService);

  readonly types = GENERATED_TYPES;
  readonly levels = LEVELS;
  readonly fmt = formatDuration;

  readonly type = signal<GeneratedType>('col');
  readonly level = signal<1 | 2 | 3>(1);
  readonly seed = signal(randomSeed());
  readonly code = signal('');
  readonly codeError = signal(false);
  private readonly sessions = signal<Session[]>([]);

  readonly typeDescription = computed(() => this.t(GENERATED_TYPES.find((t) => t.type === this.type())!.description));

  private card(course: Course): Card {
    const best = courseRecords(this.sessions(), course.id, this.data.feltPct())[0];
    return { course, stats: courseStats(course), best: best?.timeSec ?? null };
  }

  readonly famous = computed(() => FAMOUS_CLIMBS.map((c) => this.card(c)));
  readonly chronos = computed(() => FAMOUS_CHRONOS.map((c) => this.card(c)));
  readonly triathlons = computed(() => FAMOUS_TRIATHLONS.map((c) => this.card(c)));
  readonly mine = computed(() => this.data.customCourses().map((c) => this.card(c)));
  readonly preview = computed(() =>
    this.card(generateCourse({ type: this.type(), level: this.level(), seed: this.seed() })),
  );
  readonly ridden = computed(() =>
    ridenCourseIds(this.sessions())
      .filter((id) => ![...FAMOUS_CLIMBS, ...FAMOUS_CHRONOS, ...FAMOUS_TRIATHLONS].some((c) => c.id === id) && !id.startsWith('perso-'))
      .map((id) => findCourse(id))
      .filter((c): c is Course => !!c)
      .map((c) => this.card(c)),
  );

  async ngOnInit(): Promise<void> {
    this.sessions.set(await this.data.listDoneSessions());
  }

  statLine(s: CourseStats): string {
    const km = formatDecimal(s.distanceM / 1000, 1);
    const avg = formatDecimal(s.avgClimbGrade, 1);
    const max = formatDecimal(s.maxGrade, 1);
    return this.t("{km} km, {gain} m de montée, pentes moyennes de {avg} %, jusqu'à {max} %", { km, gain: s.gainM, avg, max });
  }

  async pick(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) await this.importer.fromFile(file);
  }

  setType(t: GeneratedType): void {
    this.type.set(t);
  }

  setLevel(l: 1 | 2 | 3): void {
    this.level.set(l);
  }

  reroll(): void {
    this.seed.set(randomSeed());
  }

  openCode(): void {
    const spec = parseCourseCode(this.code());
    if (!spec) {
      this.codeError.set(true);
      return;
    }
    this.codeError.set(false);
    void this.router.navigate(['/circuit', courseCode(spec)]);
  }
}
