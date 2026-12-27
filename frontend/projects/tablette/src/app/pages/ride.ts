import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { formatDuration, zoneFor } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { PlayerService } from '../services/player.service';
import { SensorsService } from '../services/sensors.service';
import { WorkoutProfile } from '../shared/workout-profile';
import { I18nService } from '../services/i18n.service';

/** Écran d'effort, commun aux séances, aux tests et à la sortie libre. */
@Component({
  selector: 'app-ride',
  imports: [WorkoutProfile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (player.workout(); as w) {
      <div class="ride">
        <!-- Alertes -->
        @if (sensors.trainerState() !== 'connecte') {
          <div class="alert danger">{{ t('Home trainer déconnecté — reconnexion en cours… le chrono continue.') }}</div>
        } @else if (player.status() === 'waiting') {
          <div class="alert go">{{ t('Commence à pédaler pour démarrer') }}</div>
        } @else if (player.status() === 'paused') {
          <div class="alert">{{ t('En pause') }}</div>
        } @else if (player.ergReleased() && !freeSegment()) {
          <div class="alert">{{ t('Cadence trop basse : la consigne est relâchée. Repédale au-dessus de 50 rpm.') }}</div>
        }

        <section class="top">
          <div class="panel seg">
            <div class="seg-label">{{ label(player.segment()?.label ?? '') }}</div>
            @if (!player.isFreeRide()) {
              <div class="seg-time fig">{{ fmt(player.segRemaining()) }}</div>
            }
            @if (nextLabel(); as n) {
              <div class="next muted">{{ t('Ensuite : {a}', { a: n }) }}</div>
            }
          </div>
          <div class="panel total">
            <div class="muted">{{ t(w.name) }}</div>
            <div class="total-time fig">{{ fmt(player.elapsed()) }}</div>
            @if (!player.isFreeRide() && w.testType !== 'rampe') {
              <div class="muted num">{{ t('reste {a}', { a: fmt(remaining()) }) }}</div>
            }
          </div>
        </section>

        <section class="metrics">
          <div class="sign power" [style.--sign-cap]="zoneColor()">
            <div class="label">{{ t('Puissance') }}</div>
            <div class="value"><span class="big fig" [class.off]="offTarget()">{{ sensors.power3s() ?? '—' }}</span><span class="u">W</span></div>
          </div>
          <div class="panel">
            <div class="label">{{ freeSegment() ? t('Effort libre') : t('Consigne') }}</div>
            @if (freeSegment()) {
              <div class="mid fig">{{ t('à fond') }}</div>
              <div class="unit">{{ t('dose avec les vitesses') }}</div>
            } @else {
              <div class="mid fig">{{ player.target() ?? '—' }}</div>
              <div class="unit">W</div>
            }
          </div>
          <div class="panel">
            <div class="label">{{ t('Cadence') }}</div>
            <div class="mid fig">{{ sensors.cadence() ?? '—' }}</div>
            <div class="unit">
              {{ 'rpm' }}
              @if (player.segment()?.cadence; as c) {
                <span class="cad-target" [class.ok]="cadenceOk()">{{ t('cible {a}', { a: c }) }}</span>
              }
            </div>
          </div>
          <div class="panel">
            <div class="label">{{ t('Cardio') }}</div>
            <div class="mid fig">{{ sensors.heartRate() ?? '—' }}</div>
            <div class="unit">bpm</div>
          </div>
        </section>

        @if (!player.isFreeRide()) {
          <app-workout-profile
            [workout]="w"
            [ftp]="player.ftp()"
            [intensity]="player.intensity()"
            [position]="profilePosition()"
            [maxSegments]="rampShown()"
            [height]="profileHeight()"
          />
        }

        <section class="controls">
          @if (player.status() === 'paused') {
            <button class="btn primary" (click)="player.resume()">{{ t('Reprendre') }}</button>
          } @else {
            <button class="btn" (click)="player.pause()" [disabled]="player.status() !== 'running'">{{ t('Pause') }}</button>
          }

          @if (player.isFreeRide()) {
            <div class="adjust">
              <button class="btn" (click)="player.adjustWatts(-10)">{{ t('−10 W') }}</button>
              <span class="num">{{ player.manualWatts() }} W</span>
              <button class="btn" (click)="player.adjustWatts(10)">{{ t('+10 W') }}</button>
            </div>
          } @else if (!player.isTest()) {
            <div class="adjust">
              <button class="btn" (click)="player.adjustIntensity(-0.05)">−5 %</button>
              <span class="num">{{ intensityPct() }} %</span>
              <button class="btn" (click)="player.adjustIntensity(0.05)">+5 %</button>
            </div>
          } @else {
            <span class="spacer"></span>
          }

          @if (!player.isFreeRide()) {
            <button class="btn" (click)="player.skip()" [disabled]="player.status() === 'waiting'">
              {{ player.inTestBlock() ? t('Fin du test') : t('Intervalle suivant') }}
            </button>
          }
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
      gap: 14px;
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
      gap: 14px;
    }
    .seg-label {
      font-size: 30px;
      font-weight: 600;
    }
    .seg-time {
      font-size: calc(96px * var(--fig-scale));
      margin-top: 4px;
    }
    .next {
      margin-top: 6px;
      font-size: 20px;
    }
    .total {
      text-align: right;
    }
    .total-time {
      font-size: calc(64px * var(--fig-scale));
    }
    .metrics {
      flex: 1;
      display: grid;
      grid-template-columns: 1.6fr 1fr 1fr 1fr;
      gap: 14px;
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
    .power .label {
      color: var(--sign-muted);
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
    :host-context([data-surfaces='rules']) .controls {
      border-top: 3px solid var(--text);
      padding-top: 10px;
    }
    .label {
      color: var(--muted);
      font-size: 22px;
    }
    .big {
      font-size: calc(170px * var(--fig-scale));
    }
    .big.off {
      color: var(--off);
    }
    .mid {
      font-size: calc(92px * var(--fig-scale));
    }
    .unit {
      color: var(--muted);
      font-size: 22px;
    }
    .cad-target {
      margin-left: 8px;
      padding: 2px 10px;
      border-radius: var(--radius-pill);
      background: var(--note-bg);
      color: var(--note-ink);
    }
    .cad-target.ok {
      background: var(--okbox-bg);
      color: var(--okbox-ink);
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
      font-size: 30px;
      font-weight: 700;
    }
    .adjust .btn {
      min-width: 120px;
    }
    .spacer {
      flex: 1;
    }
    .ride {
      overflow-y: auto;
    }
    /* Téléphone en portrait : puissance en grand, puis 3 tuiles, boutons sur deux lignes. */
    @media (max-width: 700px) {
      .ride {
        height: 100dvh;
        padding: 10px;
        gap: 10px;
      }
      .alert {
        font-size: 17px;
        padding: 10px 12px;
      }
      .top {
        grid-template-columns: 1fr auto;
        gap: 10px;
      }
      .top .panel {
        padding: 12px 14px;
      }
      .seg-label {
        font-size: 19px;
      }
      .seg-time {
        font-size: calc(60px * var(--fig-scale));
      }
      .next {
        font-size: 15px;
      }
      .total-time {
        font-size: calc(28px * var(--fig-scale));
      }
      .total .muted {
        font-size: 13px;
      }
      .metrics {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      .metrics .power {
        grid-column: 1 / -1;
      }
      .metrics > * {
        padding: 10px 6px;
      }
      .label {
        font-size: 15px;
      }
      .big {
        font-size: calc(120px * var(--fig-scale));
      }
      .u {
        font-size: 18px;
      }
      .mid {
        font-size: calc(46px * var(--fig-scale));
      }
      .unit {
        font-size: 14px;
        text-align: center;
      }
      .cad-target {
        display: block;
        margin: 4px 0 0;
      }
      .controls {
        flex-wrap: wrap;
        gap: 10px;
      }
      .controls .btn {
        flex: 1 1 calc(50% - 5px);
        min-width: 0;
        min-height: 60px;
        font-size: 18px;
      }
      .adjust {
        order: -1;
        flex: 1 1 100%;
        font-size: 26px;
      }
      .adjust .btn {
        flex: 1;
        min-width: 0;
      }
      .controls > .spacer {
        display: none;
      }
    }
    /* Téléphone en paysage : tout sur un écran peu haut. */
    @media (max-height: 500px) {
      .ride {
        height: 100dvh;
        padding: 8px 12px;
        gap: 8px;
      }
      .alert {
        font-size: 16px;
        padding: 6px 12px;
      }
      .top .panel {
        padding: 8px 14px;
      }
      .seg-label {
        font-size: 18px;
      }
      .seg-time {
        font-size: calc(44px * var(--fig-scale));
      }
      .next {
        font-size: 14px;
        margin-top: 2px;
      }
      .total-time {
        font-size: calc(30px * var(--fig-scale));
      }
      .metrics {
        gap: 8px;
      }
      .metrics > * {
        padding: 6px;
        border-width: 3px;
      }
      .label,
      .unit {
        font-size: 14px;
      }
      .big {
        font-size: calc(76px * var(--fig-scale));
      }
      .u {
        font-size: 18px;
      }
      .mid {
        font-size: calc(42px * var(--fig-scale));
      }
      .controls {
        gap: 8px;
      }
      .controls .btn {
        min-height: 50px;
        min-width: 110px;
        font-size: 16px;
      }
      .adjust {
        font-size: 22px;
        gap: 8px;
      }
      .adjust .btn {
        min-width: 80px;
      }
    }
  `,
})
export class RidePage implements OnInit {
  readonly t = inject(I18nService).t;
  readonly label = inject(I18nService).label;
  readonly player = inject(PlayerService);
  readonly sensors = inject(SensorsService);
  private readonly data = inject(DataService);
  private readonly router = inject(Router);

  readonly confirmStop = signal(false);
  private readonly viewport = signal({ w: window.innerWidth, h: window.innerHeight });
  /** Profil moins haut sur téléphone. */
  readonly profileHeight = computed(() => {
    const { w, h } = this.viewport();
    return h <= 500 ? 40 : w <= 700 ? 56 : 80;
  });

  @HostListener('window:resize')
  onResize(): void {
    this.viewport.set({ w: window.innerWidth, h: window.innerHeight });
  }
  private confirmTimer: ReturnType<typeof setTimeout> | null = null;

  readonly fmt = formatDuration;

  readonly freeSegment = computed(() => this.player.segment()?.mode === 'free');
  readonly remaining = computed(() => Math.max(0, this.player.totalDuration() - this.player.position()));
  readonly intensityPct = computed(() => Math.round(this.player.intensity() * 100));

  readonly zoneColor = computed(() => {
    const p = this.sensors.power3s();
    return p === null ? 'transparent' : zoneFor(p, this.player.ftp()).color;
  });

  /** Puissance trop loin de la consigne (> 15 %) : chiffre en jaune. */
  readonly offTarget = computed(() => {
    const p = this.sensors.power3s();
    const t = this.player.target();
    if (p === null || t === null || this.freeSegment() || this.player.status() !== 'running') return false;
    return Math.abs(p - t) > Math.max(15, t * 0.15);
  });

  readonly cadenceOk = computed(() => {
    const c = this.sensors.cadence();
    const t = this.player.segment()?.cadence;
    return c !== null && t !== undefined && Math.abs(c - t) <= 5;
  });

  readonly nextLabel = computed(() => {
    const n = this.player.nextSegment();
    if (!n || this.player.isFreeRide()) return null;
    if (n.mode === 'free') return this.label(n.label);
    const w = n.unit === 'watts' ? n.start : Math.round(n.start * this.player.ftp() * this.player.intensity());
    return `${this.label(n.label)} — ${w} W`;
  });

  /** Rampe : on affiche les paliers jusqu'à 3 au-delà du palier courant. */
  readonly rampShown = computed(() =>
    this.player.workout()?.testType === 'rampe' ? Math.max(12, this.player.segIndex() + 3) : null,
  );

  readonly profilePosition = computed(() => {
    const w = this.player.workout();
    if (w?.testType === 'rampe' && this.player.segment()?.kind === 'cooldown') return null;
    return this.player.position();
  });

  ngOnInit(): void {
    if (!this.player.active) void this.router.navigateByUrl('/');
  }

  stop(): void {
    if (!this.confirmStop()) {
      this.confirmStop.set(true);
      this.confirmTimer = setTimeout(() => this.confirmStop.set(false), 3000);
      return;
    }
    if (this.confirmTimer) clearTimeout(this.confirmTimer);
    this.confirmStop.set(false);
    void this.player.stop();
  }
}
