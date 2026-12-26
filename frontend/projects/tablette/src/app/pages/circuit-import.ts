import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { courseStats, customToCourse, estimateCourseTime, formatDuration, reverseCourse, validateCustomCourse, formatDecimal } from '@gruppetto/core';
import { CourseImportService } from '../services/course-import.service';
import { DataService } from '../services/data.service';
import { ElevationProfile } from '../shared/elevation-profile';
import { TopBar } from '../shared/top-bar';
import { I18nService } from '../services/i18n.service';

/** Aperçu d'un circuit importé : profil, chiffres, nom et sens avant de l'enregistrer. */
@Component({
  selector: 'app-circuit-import',
  imports: [TopBar, ElevationProfile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="t('Importer un circuit')" />
    <div class="page grid">
      @if (importer.error(); as e) {
        <section class="panel grid">
          <p class="notice error">{{ e }}</p>
          <div class="row">
            <label class="btn primary pick">
              {{ t('Choisir un autre fichier') }}
              <input type="file" accept=".gpx,.tcx,application/gpx+xml,application/xml,text/xml" (change)="pick($event)" />
            </label>
            <button class="btn ghost" (click)="importer.cancel()">{{ t('Retour aux circuits') }}</button>
          </div>
        </section>
      } @else if (doc(); as d) {
        <section class="panel grid">
          <label class="field">
            {{ t('Nom du circuit') }}
            <input type="text" maxlength="60" [value]="d.name" (input)="rename($any($event.target).value)" />
          </label>
          <app-elevation-profile [course]="course()!" [height]="profileHeight()" />
          <p class="muted small">
            {{ t('Fichier {a}. L\\'altitude du GPS a été lissée pour donner des pentes réalistes.', { a: d.source.fileName }) }}
          </p>
        </section>

        <section class="stats">
          <div class="panel stat"><span>{{ t('Distance') }}</span><b class="num">{{ km(stats().distanceM) }} km</b></div>
          <div class="panel stat"><span>{{ t('Dénivelé +') }}</span><b class="num">{{ stats().gainM }} m</b></div>
          <div class="panel stat"><span>{{ t('Dénivelé −') }}</span><b class="num">{{ stats().lossM }} m</b></div>
          <div class="panel stat"><span>{{ t('Pente max') }}</span><b class="num">{{ dec(stats().maxGrade) }} %</b></div>
          <div class="panel stat">
            <span>{{ t('Temps estimé') }}</span>
            <b class="num">{{ fmt(estimate()) }}</b>
            <small class="muted num">{{ t('à {a} W', { a: watts() }) }}</small>
          </div>
        </section>

        @if (errors().length) {
          <p class="notice error">{{ errors()[0] }}</p>
        }
        <div class="row actions">
          <button class="btn" (click)="reverse()">{{ t("Parcourir dans l'autre sens") }}</button>
          <span class="spacer"></span>
          <button class="btn ghost" (click)="importer.cancel()">{{ t('Annuler') }}</button>
          <button class="btn primary" (click)="save()" [disabled]="errors().length > 0 || saving()">{{ t('Enregistrer le circuit') }}</button>
        </div>
      } @else {
        <section class="panel grid">
          <p>{{ t('Choisis un fichier GPX ou TCX exporté depuis ton appli ou ton site de parcours (Komoot, Strava, Garmin…).') }}</p>
          <label class="btn primary pick">
            {{ t('Choisir un fichier') }}
            <input type="file" accept=".gpx,.tcx,application/gpx+xml,application/xml,text/xml" (change)="pick($event)" />
          </label>
        </section>
      }
    </div>
  `,
  styles: `
    .small {
      font-size: 15px;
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
    .stats {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 12px;
    }
    .stat {
      display: grid;
      gap: 4px;
      padding: 14px 16px;
    }
    .stat span {
      color: var(--muted);
      font-size: 15px;
    }
    .stat b {
      font-size: 26px;
    }
    .actions {
      flex-wrap: wrap;
    }
    @media (max-width: 700px) {
      .stats {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .actions .btn {
        flex: 1 1 100%;
      }
      .actions .spacer {
        display: none;
      }
    }
  `,
})
export class CircuitImportPage {
  readonly t = inject(I18nService).t;
  readonly importer = inject(CourseImportService);
  private readonly data = inject(DataService);

  readonly fmt = formatDuration;
  readonly dec = (v: number) => formatDecimal(v, 1);
  readonly km = (m: number) => formatDecimal(m / 1000, 1);
  readonly saving = signal(false);

  readonly doc = this.importer.pending;
  readonly course = computed(() => {
    const d = this.doc();
    return d ? customToCourse(d) : null;
  });
  readonly stats = computed(() => courseStats(this.course()!));
  readonly errors = computed(() => {
    const d = this.doc();
    return d ? validateCustomCourse(d) : [];
  });
  readonly watts = computed(() => Math.round(this.data.ftp() * 0.75));
  readonly estimate = computed(() => estimateCourseTime(this.course()!, this.watts(), this.data.weightKg()));
  readonly profileHeight = computed(() => (window.innerWidth < 700 ? 140 : 200));

  async pick(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) await this.importer.fromFile(file);
  }

  rename(name: string): void {
    const d = this.doc();
    if (d) this.importer.pending.set({ ...d, name });
  }

  reverse(): void {
    const d = this.doc();
    if (d) this.importer.pending.set(reverseCourse(d));
  }

  async save(): Promise<void> {
    const d = this.doc();
    if (!d || this.errors().length) return;
    this.saving.set(true);
    await this.importer.save({ ...d, name: d.name.trim() });
    this.saving.set(false);
  }
}
