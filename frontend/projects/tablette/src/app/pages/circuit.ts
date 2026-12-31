import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CourseRecord,
  Session,
  TRAINER_MAX_GRADE,
  courseRecords,
  courseStats,
  courseTitle,
  estimateCourseTime,
  formatDateTime,
  formatDuration, formatDecimal } from '@gruppetto/core';
import { CoursePlayerService } from '../services/course-player.service';
import { DataService } from '../services/data.service';
import { DeviceService } from '../services/device.service';
import { SensorsService } from '../services/sensors.service';
import { ElevationProfile } from '../shared/elevation-profile';
import { Stepper } from '../shared/stepper';
import { TopBar } from '../shared/top-bar';
import { I18nService } from '../services/i18n.service';

/** Détail d'un circuit avant de le rouler : profil, chiffres, réglage des pentes et records. */
@Component({
  selector: 'app-circuit',
  imports: [TopBar, ElevationProfile, Stepper, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="titleText()" />
    @if (course(); as c) {
      <div class="page grid">
        <div class="row head">
          <p class="muted desc">{{ t(c.description) }}</p>
          @if (c.kind === 'genere') {
            <button class="btn small ghost" (click)="copyCode(c.id)">{{ copied() ? t('Code copié !') : t('Copier le code ') + c.id }}</button>
          }
        </div>

        <section class="panel">
          <app-elevation-profile [course]="c" [height]="profileHeight()" />
          @if (c.source) {
            <p class="muted small">{{ t('Profil tiré de la trace GPS : {a}.', { a: t(c.source) }) }}</p>
          }
          @if (c.reconstructed) {
            <p class="muted small">
              {{ t('Profil reconstitué à partir des données publiques {a}', { a: c.kind === 'chrono' ? t('du parcours') : t('de la montée') }) }}
              {{ t("(longueur, dénivelé, pentes par portion) : fidèle dans l'ensemble, sans le détail de chaque virage.") }}
            </p>
          }
        </section>

        @if (c.winner; as w) {
          <section class="panel winner">
            <div>
              <div class="muted">
                {{ c.kind === 'triathlon' ? t('Temps vélo du vainqueur, {a}', { a: t(c.event) }) : t('Temps du vainqueur, {a}', { a: t(c.event) }) }}
              </div>
              <div class="wtime"><b class="num">{{ fmt(w.timeSec) }}</b> {{ w.rider }}</div>
            </div>
            <span class="spacer"></span>
            <div class="muted num right">
              {{ t('{a} km/h de moyenne', { a: dec(stats().distanceM / w.timeSec * 3.6) }) }}<br />
              @if (c.kind === 'triathlon') {
                <small>{{ t('sur un vélo de triathlon, après 3,8 km de natation') }}</small>
              } @else {
                <small>{{ t('sur un vélo de chrono, en position aérodynamique') }}</small>
              }
              @if (w.derived) {
                <br /><small>{{ t('temps déduit de son temps total, moins la natation, les transitions et le marathon') }}</small>
              }
            </div>
          </section>
        }

        <section class="stats">
          <div class="panel stat"><span>{{ t('Distance') }}</span><b class="num">{{ km(stats().distanceM) }} km</b></div>
          <div class="panel stat"><span>{{ t('Dénivelé +') }}</span><b class="num">{{ stats().gainM }} m</b></div>
          <div class="panel stat"><span>{{ t('Pente des montées') }}</span><b class="num">{{ dec(stats().avgClimbGrade) }} %</b></div>
          <div class="panel stat"><span>{{ t('Pente max') }}</span><b class="num">{{ dec(stats().maxGrade) }} %</b></div>
          <div class="panel stat"><span>{{ t('Altitude') }}</span><b class="num">{{ t('{a} → {b} m', { a: stats().startEle, b: stats().topEle }) }}</b></div>
          <div class="panel stat">
            <span>{{ t('Temps estimé') }}</span>
            <b class="num">{{ fmt(estimate().time) }}</b>
            <small class="muted num">{{ t('à {a} W ({b} kg)', { a: estimate().watts, b: estimate().kg }) }}</small>
          </div>
        </section>

        <section class="panel setup">
          <app-stepper
            [label]="t('Pentes ressenties')"
            [text]="data.feltPct() + ' %'"
            (dec)="data.setFeltPct(data.feltPct() - 10)"
            (inc)="data.setFeltPct(data.feltPct() + 10)"
          />
          <p class="muted small explain">
            {{ t("À 100 %, le home trainer reproduit la vraie pente. En dessous, les montées sont adoucies (à 50 %, un passage à 10 % se pédale comme du 5 %) ; ta vitesse reste calculée sur la vraie pente. Les records ne se comparent qu'à réglage égal.") }}
            @if (stats().maxGrade * data.feltPct() / 100 > maxGrade) {
              {{ t('Au-delà de {a} %, le Kickr Core plafonne la résistance.', { a: maxGrade }) }}
            }
            @if (!data.weightKg()) {
              {{ t('Indique ton poids dans les réglages pour une vitesse plus juste (75 kg par défaut).') }}
            }
          </p>
          <span class="spacer"></span>
          <button class="btn primary go" (click)="start()">{{ t('Démarrer') }}</button>
        </section>
        @if (sensors.trainerState() !== 'connecte') {
          <p class="notice error">{{ t("Le home trainer n'est pas connecté : le circuit démarrera dès qu'il le sera.") }}</p>
        }

        <section class="panel">
          <h3>{{ t('Mes temps à {a} %', { a: data.feltPct() }) }}</h3>
          @if (records().length) {
            <table class="records">
              @for (r of records(); track r.sessionId; let i = $index) {
                <tr>
                  <td class="rank num">{{ i + 1 }}</td>
                  <td class="num"><a [routerLink]="['/seance', r.sessionId]">{{ fmt(r.timeSec) }}</a></td>
                  <td class="muted">{{ date(r.date) }}</td>
                  <td class="muted num">{{ r.avgPower !== null ? r.avgPower + t(' W moy.') : '' }}</td>
                </tr>
              }
            </table>
          } @else {
            <p class="muted">{{ t("Aucun passage terminé à ce réglage pour l'instant.") }}</p>
          }
          @if (otherCount()) {
            <p class="muted small">{{ t('{a} autre(s) passage(s) terminé(s) avec un autre réglage des pentes.', { a: otherCount() }) }}</p>
          }
        </section>

        @if (c.kind === 'perso') {
          <section class="panel row remove">
            <p class="muted small">{{ t("Supprimer ce circuit le retire de « Mes circuits ». Tes séances déjà faites restent dans l'historique.") }}</p>
            <span class="spacer"></span>
            <button class="btn danger" (click)="remove(c.id)">
              {{ confirmRemove() ? t('Toucher encore pour supprimer') : t('Supprimer ce circuit') }}
            </button>
          </section>
        }
      </div>
    } @else {
      <div class="page"><p class="notice error">{{ t('Circuit introuvable.') }}</p></div>
    }
  `,
  styles: `
    .head {
      align-items: flex-start;
    }
    .desc {
      flex: 1;
      margin: 0;
      font-size: 17px;
      line-height: 1.4;
    }
    .small {
      font-size: 14px;
      line-height: 1.4;
      margin: 8px 0 0;
    }
    h3 {
      font-size: 20px;
      margin-bottom: 10px;
    }
    .winner {
      display: flex;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
      border: 2px solid var(--accent);
    }
    .wtime {
      font-size: 22px;
    }
    .wtime b {
      font-size: 30px;
      margin-right: 8px;
    }
    .right {
      text-align: right;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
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
    .setup {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .setup app-stepper {
      min-width: 220px;
    }
    .explain {
      flex: 2;
      margin: 0;
    }
    .go {
      min-width: 200px;
      min-height: 72px;
      font-size: 24px;
    }
    .remove {
      flex-wrap: wrap;
    }
    .remove p {
      margin: 0;
      flex: 1 1 320px;
    }
    .records {
      border-collapse: collapse;
      font-size: 18px;
    }
    .records td {
      padding: 6px 14px 6px 0;
    }
    .records a {
      color: var(--text);
      font-weight: 600;
    }
    .rank {
      color: var(--accent);
      font-weight: 700;
    }
    @media (max-width: 1000px) {
      .stats {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    @media (max-width: 700px) {
      .head {
        flex-direction: column;
      }
      .stats {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .stat b {
        font-size: 22px;
      }
      .setup {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }
      .go {
        width: 100%;
      }
      .records {
        font-size: 16px;
      }
      .right {
        text-align: left;
      }
    }
  `,
})
export class CircuitPage implements OnInit {
  readonly t = inject(I18nService).t;
  readonly id = input.required<string>();

  readonly data = inject(DataService);
  readonly sensors = inject(SensorsService);
  private readonly player = inject(CoursePlayerService);
  private readonly device = inject(DeviceService);

  readonly maxGrade = TRAINER_MAX_GRADE;
  readonly fmt = formatDuration;
  readonly date = formatDateTime;
  readonly dec = (v: number) => formatDecimal(v, 1);
  readonly km = (m: number) => formatDecimal(m / 1000, 1);
  readonly copied = signal(false);
  readonly confirmRemove = signal(false);
  private readonly router = inject(Router);
  private readonly sessions = signal<Session[]>([]);

  readonly course = computed(() => this.data.findAnyCourse(this.id()) ?? null);
  readonly titleText = computed(() => {
    const c = this.course();
    return c ? courseTitle(c) : 'Circuit';
  });
  readonly stats = computed(() => courseStats(this.course()!));
  readonly profileHeight = computed(() => (window.innerWidth < 700 ? 140 : 200));

  /** Temps estimé à 75 % de la FTP, une allure tenable longtemps. */
  readonly estimate = computed(() => {
    const watts = Math.round(this.data.ftp() * 0.75);
    const kg = this.data.weightKg() ?? 75;
    return { watts, kg, time: estimateCourseTime(this.course()!, watts, kg) };
  });

  readonly records = computed<CourseRecord[]>(() =>
    courseRecords(this.sessions(), this.id(), this.data.feltPct()).slice(0, 5),
  );
  readonly otherCount = computed(
    () => courseRecords(this.sessions(), this.id()).length - courseRecords(this.sessions(), this.id(), this.data.feltPct()).length,
  );

  async ngOnInit(): Promise<void> {
    this.sessions.set(await this.data.listDoneSessions());
  }

  async copyCode(code: string): Promise<void> {
    await this.device.copy(code);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2500);
  }

  async remove(id: string): Promise<void> {
    if (!this.confirmRemove()) {
      this.confirmRemove.set(true);
      setTimeout(() => this.confirmRemove.set(false), 3000);
      return;
    }
    await this.data.deleteCustomCourse(id);
    await this.router.navigateByUrl('/circuits', { replaceUrl: true });
  }

  start(): void {
    const c = this.course();
    if (c) void this.player.start(c);
  }
}
