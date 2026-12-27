import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TRAINER_MAX_GRADE, courseTitle, formatDuration, formatDecimal, tr } from '@gruppetto/core';
import { CoursePlayerService } from '../services/course-player.service';
import { SensorsService } from '../services/sensors.service';
import { DataService } from '../services/data.service';
import { ElevationProfile, GRADE_LEGEND, gradeColor } from '../shared/elevation-profile';
import { KmBornes } from '../shared/km-bornes';
import { I18nService } from '../services/i18n.service';

/** Écran d'effort d'un circuit en mode simulation. */
@Component({
  selector: 'app-circuit-ride',
  imports: [ElevationProfile, KmBornes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (player.course(); as c) {
      <div class="ride">
        @if (sensors.trainerState() !== 'connecte') {
          <div class="alert danger">{{ t('Home trainer déconnecté — reconnexion en cours…') }}</div>
        } @else if (player.status() === 'waiting') {
          <div class="alert go">{{ t('Commence à pédaler pour démarrer') }}</div>
        } @else if (player.status() === 'paused') {
          <div class="alert">{{ t('En pause') }}</div>
        }

        <section class="top">
          <div class="panel where">
            <div class="muted name">{{ title(c) }}</div>
            <div class="left"><span class="fig">{{ km(player.remaining()) }}</span> <small>{{ t('km restants') }}</small></div>
            <div class="muted num">
              {{ t('{a} km faits sur {b}, altitude {c} m,', { a: km(player.distance()), b: km(player.length()), c: player.elevation() }) }}
              {{ t('encore {a} m de montée', { a: player.climbLeft() }) }}
            </div>
          </div>
          <div class="panel total">
            <div class="total-time fig">{{ fmt(player.elapsed()) }}</div>
            @if (player.gapToBest(); as gap) {
              <div class="gap num" [class.ahead]="gap < 0">
                {{ gap < 0 ? t("{a} d'avance sur ton record", { a: fmt(abs(gap)) }) : t('{a} de retard sur ton record', { a: fmt(abs(gap)) }) }}
              </div>
            } @else if (player.bestTime(); as best) {
              <div class="muted num">{{ t('record {a}', { a: fmt(best) }) }}</div>
            } @else {
              <div class="muted num">{{ t('{a} km/h de moyenne', { a: dec(player.avgSpeed()) }) }}</div>
            }
          </div>
        </section>

        <section class="metrics">
          <div class="sign grade" [class.with-dial]="dial()" [style.--sign-cap]="color()">
            @if (dial()) {
              <svg class="dial" viewBox="0 0 330 330" aria-hidden="true">
                <circle cx="165" cy="165" r="140" fill="none" style="stroke: var(--dial-track)" stroke-width="26" stroke-linecap="round" stroke-dasharray="660 880" transform="rotate(135 165 165)" />
                <circle cx="165" cy="165" r="140" fill="none" style="stroke: var(--dial)" stroke-width="26" stroke-linecap="round" [attr.stroke-dasharray]="dialArc()" transform="rotate(135 165 165)" />
              </svg>
            }
            <div class="label">{{ t('Pente') }}</div>
            <div class="value"><span class="big fig">{{ gradeText() }}</span><span class="u">%</span></div>
            <div class="unit">
              @if (capped()) {
                <span class="chip">{{ t('trainer à {a} %', { a: player.sentGrade() }) }}</span>
              } @else if (player.feltPct() < 100 && player.grade() > 0) {
                <span class="chip">{{ t('ressentie {a} %', { a: player.sentGrade() }) }}</span>
              }
            </div>
          </div>
          <div class="panel">
            <div class="label">{{ t('Puissance') }}</div>
            <div class="value"><span class="big fig">{{ sensors.power3s() ?? '—' }}</span><span class="u">W</span></div>
          </div>
          <div class="panel">
            <div class="label">{{ t('Vitesse') }}</div>
            <div class="mid fig">{{ dec(player.speedKmh()) }}</div>
            <div class="unit">km/h</div>
          </div>
          <div class="panel">
            <div class="label">{{ t('Cadence') }}</div>
            <div class="mid fig">{{ sensors.cadence() ?? '—' }}</div>
            <div class="unit">{{ 'rpm' }}</div>
          </div>
          <div class="panel">
            <div class="label">{{ t('Cardio') }}</div>
            <div class="mid fig">{{ sensors.heartRate() ?? '—' }}</div>
            <div class="unit">bpm</div>
          </div>
        </section>

        <div class="profiles">
          @if (!bornes()) {
            <app-elevation-profile
              [course]="c"
              [position]="player.distance()"
              [window]="3000"
              [height]="zoomHeight()"
            />
          } @else {
            <div class="legend muted">
              <span>{{ t('Pente moyenne de chaque kilomètre') }}</span>
              <span class="hide-small">{{ legend }}</span>
            </div>
            <app-km-bornes [course]="c" [position]="player.distance()" [count]="bornesCount()" />
          }
          <app-elevation-profile [course]="c" [position]="player.distance()" [height]="40" [labels]="false" />
        </div>

        <section class="controls">
          @if (player.status() === 'paused') {
            <button class="btn primary" (click)="player.resume()">{{ t('Reprendre') }}</button>
          } @else {
            <button class="btn" (click)="player.pause()" [disabled]="player.status() !== 'running'">{{ t('Pause') }}</button>
          }
          <div class="adjust">
            <button class="btn" (click)="player.adjustFelt(-10)" [disabled]="player.feltPct() <= 50">−10 %</button>
            <span class="felt">
              <span class="num">{{ player.feltPct() }} %</span>
              <small class="muted">{{ t('pentes ressenties') }}</small>
            </span>
            <button class="btn" (click)="player.adjustFelt(10)" [disabled]="player.feltPct() >= 100">+10 %</button>
          </div>
          <button class="btn danger" (click)="stop()">
            {{ confirmStop() ? t('Toucher encore pour arrêter') : t('Arrêter') }}
          </button>
        </section>
      </div>
    }
  `,
  styles: `
    .ride {
      height: 100vh;
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow-y: auto;
    }
    .alert {
      border-radius: var(--radius);
      padding: 12px 18px;
      font-size: 22px;
      font-weight: 600;
      text-align: center;
      background: var(--note-bg);
      color: var(--note-ink);
    }
    .alert.danger {
      background: var(--danger);
      color: var(--danger-ink);
    }
    .alert.go {
      background: var(--accent);
      color: var(--accent-ink);
    }
    .top {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 12px;
    }
    .name {
      font-size: 20px;
    }
    .left {
      font-size: calc(72px * var(--fig-scale));
      line-height: 1;
    }
    .left small {
      font-size: 24px;
      color: var(--muted);
      font-weight: 500;
    }
    .total {
      text-align: right;
    }
    .total-time {
      font-size: calc(64px * var(--fig-scale));
    }
    .gap {
      font-size: 22px;
      font-weight: 600;
      color: var(--warn);
    }
    .gap.ahead {
      color: var(--ok);
    }
    .metrics {
      flex: 1;
      display: grid;
      grid-template-columns: 1.4fr 1.4fr 1fr 1fr 1fr;
      gap: 12px;
      min-height: 0;
    }
    .metrics > * {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      padding: 10px;
    }
    .value {
      display: flex;
      align-items: baseline;
      gap: 6px;
    }
    .u {
      font-size: 30px;
      font-weight: 800;
    }
    .grade .label {
      color: var(--sign-muted);
    }
    .grade {
      position: relative;
    }
    .grade.with-dial {
      border-top: 0;
    }
    .with-dial .big {
      font-size: calc(112px * var(--fig-scale));
    }
    .dial {
      position: absolute;
      inset: 8px;
      width: calc(100% - 16px);
      height: calc(100% - 16px);
    }
    .grade > :not(.dial) {
      position: relative;
    }
    .legend {
      display: flex;
      justify-content: space-between;
      font-size: 15px;
    }
    :host-context([data-surfaces='rules']) .top .panel {
      border: 0;
      border-bottom: 3px solid var(--text);
      padding: 4px 0 10px;
    }
    :host-context([data-surfaces='rules']) .metrics {
      gap: 0;
    }
    :host-context([data-surfaces='rules']) .metrics > * {
      border: 0;
      border-left: 1px solid var(--text);
      align-items: flex-start;
      padding: 4px 18px;
    }
    :host-context([data-surfaces='rules']) .metrics > :first-child {
      border-left: 0;
      padding-left: 0;
    }
    :host-context([data-surfaces='rules']) .grade .big {
      color: var(--highlight);
    }
    :host-context([data-surfaces='rules']) .controls {
      border-top: 3px solid var(--text);
      padding-top: 10px;
    }
    .label {
      color: var(--muted);
      font-size: 22px;
    }
    .big {
      font-size: calc(150px * var(--fig-scale));
    }
    .mid {
      font-size: calc(80px * var(--fig-scale));
    }
    .unit {
      color: var(--muted);
      font-size: 22px;
      text-align: center;
    }
    .chip {
      display: inline-block;
      margin-left: 8px;
      padding: 2px 10px;
      border-radius: var(--radius-pill);
      background: var(--panel-2);
      color: var(--text);
      font-size: 16px;
    }
    .profiles {
      display: grid;
      gap: 6px;
    }
    .controls {
      display: flex;
      gap: 14px;
      align-items: center;
    }
    .controls .btn {
      min-height: 72px;
      font-size: 22px;
      min-width: 150px;
    }
    .adjust {
      flex: 1;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 14px;
    }
    .adjust .btn {
      min-width: 110px;
    }
    .felt {
      display: grid;
      text-align: center;
      font-size: 30px;
      font-weight: 700;
    }
    .felt small {
      font-size: 14px;
      font-weight: 400;
    }
    @media (max-width: 700px) {
      .ride {
        height: 100dvh;
        padding: 10px;
        gap: 8px;
      }
      .alert {
        font-size: 17px;
        padding: 10px 12px;
      }
      .top {
        grid-template-columns: 1fr auto;
        gap: 8px;
      }
      .top .panel {
        padding: 10px 12px;
      }
      .name {
        font-size: 14px;
      }
      .left {
        font-size: calc(36px * var(--fig-scale));
      }
      .left small {
        font-size: 15px;
      }
      .top .muted {
        font-size: 13px;
      }
      .total-time {
        font-size: calc(28px * var(--fig-scale));
      }
      .gap {
        font-size: 14px;
      }
      .metrics {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      .metrics > * {
        padding: 8px 4px;
      }
      .metrics .grade {
        grid-column: 1 / 3;
      }
      .label,
      .unit {
        font-size: 14px;
      }
      .big {
        font-size: calc(72px * var(--fig-scale));
      }
      .u {
        font-size: 18px;
      }
      .metrics > :nth-child(2) .big {
        font-size: calc(52px * var(--fig-scale));
      }
      .metrics > :nth-child(2) .u {
        font-size: 14px;
      }
      :host-context([data-surfaces='rules']) .metrics > * {
        padding: 4px 8px;
      }
      :host-context([data-surfaces='rules']) .metrics > :nth-child(3) {
        border-left: 0;
        padding-left: 0;
      }
      .hide-small {
        display: none;
      }
      .mid {
        font-size: calc(40px * var(--fig-scale));
      }
      .chip {
        display: block;
        margin: 4px 0 0;
        font-size: 12px;
      }
      .controls {
        flex-wrap: wrap;
        gap: 8px;
      }
      .controls .btn {
        flex: 1 1 calc(50% - 4px);
        min-width: 0;
        min-height: 56px;
        font-size: 18px;
      }
      .adjust {
        order: -1;
        flex: 1 1 100%;
      }
      .adjust .btn {
        flex: 1;
        min-width: 0;
      }
      .felt {
        font-size: 24px;
      }
    }
    @media (max-height: 500px) {
      .ride {
        height: 100dvh;
        padding: 8px 12px;
        gap: 6px;
      }
      .alert {
        font-size: 15px;
        padding: 4px 12px;
      }
      .top .panel {
        padding: 6px 14px;
      }
      .left {
        font-size: calc(32px * var(--fig-scale));
      }
      .left small {
        font-size: 15px;
      }
      .top .muted {
        font-size: 13px;
      }
      .total-time {
        font-size: calc(28px * var(--fig-scale));
      }
      .gap {
        font-size: 14px;
      }
      .metrics {
        gap: 6px;
      }
      .metrics > * {
        padding: 4px;
        border-width: 3px;
      }
      .label,
      .unit {
        font-size: 13px;
      }
      .big {
        font-size: calc(60px * var(--fig-scale));
      }
      .u {
        font-size: 16px;
      }
      .hide-small {
        display: none;
      }
      .mid {
        font-size: calc(36px * var(--fig-scale));
      }
      .chip {
        font-size: 11px;
      }
      .controls {
        gap: 8px;
      }
      .controls .btn {
        min-height: 46px;
        min-width: 100px;
        font-size: 16px;
      }
      .adjust .btn {
        min-width: 70px;
      }
      .felt {
        font-size: 20px;
      }
    }
  `,
})
export class CircuitRidePage implements OnInit {
  readonly t = inject(I18nService).t;
  readonly player = inject(CoursePlayerService);
  private readonly data = inject(DataService);
  /** Option « grade » du thème : bornes kilométriques (Borne, Dossard), sinon profil zoomé. */
  readonly bornes = computed(() => this.data.themeResolved().style.grade === 'bornes');
  /** Option « grade » du thème : pente dans un cadran de 0 à 16 % (Galet). */
  readonly dial = computed(() => this.data.themeResolved().style.grade === 'dial');
  readonly dialArc = computed(() => {
    const share = Math.max(0, Math.min(1, this.player.grade() / 16));
    // Arc de 270° : 660 unités de long sur un cercle de rayon 140 (circonférence 880).
    return `${Math.round(660 * share)} 880`;
  });
  readonly legend = tr(GRADE_LEGEND);
  readonly sensors = inject(SensorsService);
  private readonly router = inject(Router);

  readonly confirmStop = signal(false);
  private readonly viewport = signal({ w: window.innerWidth, h: window.innerHeight });

  readonly fmt = formatDuration;
  readonly title = courseTitle;
  readonly abs = Math.abs;
  readonly dec = (v: number) => formatDecimal(v, 1);
  readonly km = (m: number) => formatDecimal(m / 1000, 2);

  readonly color = computed(() => gradeColor(this.player.grade()));
  readonly gradeText = computed(() => formatDecimal(this.player.grade(), 1).replace(/^-/, '−'));
  readonly capped = computed(() => this.player.grade() * (this.player.feltPct() / 100) > TRAINER_MAX_GRADE);
  readonly bornesCount = computed(() => (this.viewport().w < 700 ? 7 : 12));
  readonly zoomHeight = computed(() => {
    const { w, h } = this.viewport();
    if (h < 500) return 56;
    return w < 700 ? 80 : 110;
  });

  @HostListener('window:resize')
  onResize(): void {
    this.viewport.set({ w: window.innerWidth, h: window.innerHeight });
  }

  ngOnInit(): void {
    if (!this.player.active) void this.router.navigateByUrl('/circuits', { replaceUrl: true });
  }

  stop(): void {
    if (this.player.status() === 'waiting') {
      void this.player.stop();
      return;
    }
    if (!this.confirmStop()) {
      this.confirmStop.set(true);
      setTimeout(() => this.confirmStop.set(false), 3000);
      return;
    }
    void this.player.stop();
  }
}
