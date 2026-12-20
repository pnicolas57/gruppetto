import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { FTP_TESTS, WORKOUTS, Workout, displayDurationMin } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { PlayerService } from '../services/player.service';
import { SensorsService } from '../services/sensors.service';
import { TopBar } from '../shared/top-bar';
import { WorkoutProfile } from '../shared/workout-profile';

/** Liste des séances (route /seances) ou des tests FTP (route /tests). */
@Component({
  selector: 'app-workouts',
  imports: [TopBar, WorkoutProfile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="mode() === 'tests' ? 'Test FTP' : 'Séances'" />
    <div class="page">
      @if (mode() === 'tests') {
        <p class="notice">
          Commence par la rampe : elle est courte et tu t'arrêtes quand tu ne peux plus suivre. Garde le test de
          20 minutes pour quand la forme sera revenue. Si tu n'as pas fait de sport depuis longtemps, demande
          l'avis d'un médecin avant un premier effort à fond.
        </p>
      } @else {
        <p class="muted intro">
          Commence par les séances de niveau 1, et passe au niveau suivant quand ça devient facile. Pendant la
          séance, les boutons −5 % / +5 % ajustent l'intensité.
        </p>
      }
      @if (sensors.trainerState() !== 'connecte') {
        <p class="notice error">Le home trainer n'est pas connecté : la séance démarrera dès qu'il le sera.</p>
      }
      <div class="list">
        @for (w of list(); track w.id) {
          <button class="card" (click)="start(w)">
            <div class="row head">
              <h2>{{ w.name }}</h2>
              <span class="spacer"></span>
              <span class="tag num">{{ duration(w) }} min</span>
              @if (mode() === 'seances') {
                <span class="level">
                  @for (i of [1, 2, 3]; track i) {
                    <i [class.on]="i <= w.level"></i>
                  }
                </span>
              }
            </div>
            <p class="muted">{{ w.description }}</p>
            <app-workout-profile [workout]="w" [ftp]="data.ftp()" [height]="70" />
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .intro {
      margin-top: 0;
    }
    .notice {
      margin-top: 0;
    }
    .list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 18px;
    }
    .card {
      appearance: none;
      border: 0;
      text-align: left;
      font: inherit;
      color: var(--text);
      background: var(--panel);
      border-radius: var(--radius);
      padding: 20px;
      cursor: pointer;
    }
    .card:active {
      filter: brightness(1.25);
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
    .level {
      display: inline-flex;
      gap: 4px;
    }
    .level i {
      width: 10px;
      height: 22px;
      border-radius: 3px;
      background: var(--panel-2);
    }
    .level i.on {
      background: var(--accent);
    }
    @media (max-width: 700px) {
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
  readonly mode = input<'seances' | 'tests'>('seances');
  readonly data = inject(DataService);
  readonly sensors = inject(SensorsService);
  private readonly player = inject(PlayerService);
  private readonly router = inject(Router);

  readonly list = computed<readonly Workout[]>(() => (this.mode() === 'tests' ? FTP_TESTS : WORKOUTS));

  duration(w: Workout): number {
    return displayDurationMin(w);
  }

  async start(w: Workout): Promise<void> {
    await this.player.start(w);
    await this.router.navigateByUrl('/effort');
  }
}
