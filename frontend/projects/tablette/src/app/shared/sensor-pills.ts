import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LinkState, SensorsService } from '../services/sensors.service';
import { I18nService } from '../services/i18n.service';

/** État des capteurs : vert = connecté, orange = connexion, rouge = perdu, gris = non associé. */
@Component({
  selector: 'app-sensor-pills',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="pills" routerLink="/capteurs">
      <span class="pill" [class]="sensors.trainerState()">
        <span class="dot"></span>{{ t('Trainer') }}
        @if (sensors.trainerState() === 'connecte' && sensors.power() !== null) {
          <b class="num">{{ sensors.power3s() }} W</b>
        }
      </span>
      <span class="pill" [class]="sensors.hrState()">
        <span class="dot"></span>{{ t('Cardio') }}
        @if (sensors.heartRate() !== null) {
          <b class="num">{{ sensors.heartRate() }}</b>
        }
      </span>
    </a>
  `,
  styles: `
    .pills {
      display: flex;
      gap: 10px;
      text-decoration: none;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      border-radius: var(--radius-pill);
      background: var(--panel-2);
      color: var(--text);
      font-size: 16px;
    }
    .dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--muted);
    }
    .connecte .dot {
      background: var(--ok);
    }
    .connexion .dot {
      background: var(--warn);
      animation: blink 1s infinite;
    }
    .deconnecte .dot {
      background: var(--danger);
      animation: blink 1s infinite;
    }
    @keyframes blink {
      50% {
        opacity: 0.3;
      }
    }
    @media (max-width: 700px) {
      .pill {
        padding: 6px 10px;
        font-size: 14px;
      }
    }
  `,
})
export class SensorPills {
  readonly t = inject(I18nService).t;
  readonly sensors = inject(SensorsService);
  protected readonly states: LinkState[] = ['absent', 'deconnecte', 'connexion', 'connecte'];
}
