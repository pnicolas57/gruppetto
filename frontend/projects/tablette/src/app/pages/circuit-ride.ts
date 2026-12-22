import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TRAINER_MAX_GRADE, courseTitle, formatDuration } from '@gruppetto/core';
import { CoursePlayerService } from '../services/course-player.service';
import { SensorsService } from '../services/sensors.service';
import { ElevationProfile, gradeColor } from '../shared/elevation-profile';

/** Écran d'effort d'un circuit en mode simulation. */
@Component({
  selector: 'app-circuit-ride',
  imports: [ElevationProfile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (player.course(); as c) {
      <div class="ride">
        @if (sensors.trainerState() !== 'connecte') {
          <div class="alert danger">Home trainer déconnecté — reconnexion en cours…</div>
        } @else if (player.status() === 'waiting') {
          <div class="alert go">Commence à pédaler pour démarrer</div>
        } @else if (player.status() === 'paused') {
          <div class="alert">En pause</div>
        }

        <section class="top">
          <div class="panel">
            <div class="muted name">{{ title(c) }}</div>
            <div class="left num">{{ km(player.remaining()) }} <small>km restants</small></div>
            <div class="muted num">
              {{ km(player.distance()) }} / {{ km(player.length()) }} km · altitude {{ player.elevation() }} m ·
              encore {{ player.climbLeft() }} m de montée
            </div>
          </div>
          <div class="panel total">
            <div class="total-time num">{{ fmt(player.elapsed()) }}</div>
            @if (player.gapToBest(); as gap) {
              <div class="gap num" [class.ahead]="gap < 0">
                {{ gap < 0 ? '−' : '+' }}{{ fmt(abs(gap)) }} sur ton record
              </div>
            } @else if (player.bestTime(); as best) {
              <div class="muted num">record {{ fmt(best) }}</div>
            } @else {
              <div class="muted num">moy. {{ dec(player.avgSpeed()) }} km/h</div>
            }
          </div>
        </section>

        <section class="metrics">
          <div class="panel grade" [style.border-color]="color()">
            <div class="label">Pente</div>
            <div class="big num" [style.color]="color()">{{ gradeText() }}</div>
            <div class="unit">
              %
              @if (capped()) {
                <span class="chip">trainer à {{ player.sentGrade() }} %</span>
              } @else if (player.feltPct() < 100 && player.grade() > 0) {
                <span class="chip">ressentie {{ player.sentGrade() }} %</span>
              }
            </div>
          </div>
          <div class="panel">
            <div class="label">Puissance</div>
            <div class="big num">{{ sensors.power3s() ?? '—' }}</div>
            <div class="unit">W</div>
          </div>
          <div class="panel">
            <div class="label">Vitesse</div>
            <div class="mid num">{{ dec(player.speedKmh()) }}</div>
            <div class="unit">km/h</div>
          </div>
          <div class="panel">
            <div class="label">Cadence</div>
            <div class="mid num">{{ sensors.cadence() ?? '—' }}</div>
            <div class="unit">rpm</div>
          </div>
          <div class="panel">
            <div class="label">Cardio</div>
            <div class="mid num">{{ sensors.heartRate() ?? '—' }}</div>
            <div class="unit">bpm</div>
          </div>
        </section>

        <div class="profiles">
          <app-elevation-profile
            [course]="c"
            [position]="player.distance()"
            [window]="3000"
            [height]="zoomHeight()"
          />
          <app-elevation-profile [course]="c" [position]="player.distance()" [height]="40" [labels]="false" />
        </div>

        <section class="controls">
          @if (player.status() === 'paused') {
            <button class="btn primary" (click)="player.resume()">Reprendre</button>
          } @else {
            <button class="btn" (click)="player.pause()" [disabled]="player.status() !== 'running'">Pause</button>
          }
          <div class="adjust">
            <button class="btn" (click)="player.adjustFelt(-10)" [disabled]="player.feltPct() <= 50">−10 %</button>
            <span class="felt">
              <span class="num">{{ player.feltPct() }} %</span>
              <small class="muted">pentes ressenties</small>
            </span>
            <button class="btn" (click)="player.adjustFelt(10)" [disabled]="player.feltPct() >= 100">+10 %</button>
          </div>
          <button class="btn danger" (click)="stop()">
            {{ confirmStop() ? 'Toucher encore pour arrêter' : 'Arrêter' }}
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
      border-radius: 12px;
      padding: 12px 18px;
      font-size: 22px;
      font-weight: 600;
      text-align: center;
      background: #2a2412;
      color: #f6e3a1;
    }
    .alert.danger {
      background: #5a1414;
      color: #fff;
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
      font-size: 64px;
      font-weight: 700;
      line-height: 1.05;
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
      font-size: 56px;
      font-weight: 600;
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
    .metrics .panel {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      border: 4px solid transparent;
    }
    .label {
      color: var(--muted);
      font-size: 22px;
    }
    .big {
      font-size: 120px;
      font-weight: 800;
      line-height: 1;
    }
    .mid {
      font-size: 64px;
      font-weight: 700;
      line-height: 1.05;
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
      border-radius: 999px;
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
        font-size: 36px;
      }
      .left small {
        font-size: 15px;
      }
      .top .muted {
        font-size: 13px;
      }
      .total-time {
        font-size: 28px;
      }
      .gap {
        font-size: 14px;
      }
      .metrics {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      .metrics .grade,
      .metrics .panel:nth-child(2) {
        grid-column: span 1;
      }
      .metrics .panel {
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
        font-size: 72px;
      }
      .mid {
        font-size: 40px;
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
        font-size: 32px;
      }
      .left small {
        font-size: 15px;
      }
      .top .muted {
        font-size: 13px;
      }
      .total-time {
        font-size: 28px;
      }
      .gap {
        font-size: 14px;
      }
      .metrics {
        gap: 6px;
      }
      .metrics .panel {
        padding: 4px;
        border-width: 3px;
      }
      .label,
      .unit {
        font-size: 13px;
      }
      .big {
        font-size: 60px;
      }
      .mid {
        font-size: 36px;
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
  readonly player = inject(CoursePlayerService);
  readonly sensors = inject(SensorsService);
  private readonly router = inject(Router);

  readonly confirmStop = signal(false);
  private readonly viewport = signal({ w: window.innerWidth, h: window.innerHeight });

  readonly fmt = formatDuration;
  readonly title = courseTitle;
  readonly abs = Math.abs;
  readonly dec = (v: number) => v.toFixed(1).replace('.', ',');
  readonly km = (m: number) => (m / 1000).toFixed(2).replace('.', ',');

  readonly color = computed(() => gradeColor(this.player.grade()));
  readonly gradeText = computed(() => this.player.grade().toFixed(1).replace('.', ',').replace(/^-/, '−'));
  readonly capped = computed(() => this.player.grade() * (this.player.feltPct() / 100) > TRAINER_MAX_GRADE);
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
