import { ChangeDetectionStrategy, Component, OnDestroy, inject, input, signal } from '@angular/core';
import { DataService } from '../services/data.service';
import { FoundDevice, SensorKind } from '../services/sensor-backend';
import { LinkState, SensorsService } from '../services/sensors.service';
import { TopBar } from '../shared/top-bar';
import { _t, tr } from '@gruppetto/core';
import { I18nService } from '../services/i18n.service';

const STATE_LABEL: Record<LinkState, string> = {
  absent: _t('Non associé'),
  deconnecte: _t('Déconnecté, nouvelle tentative…'),
  connexion: _t('Connexion…'),
  connecte: _t('Connecté'),
};

@Component({
  selector: 'app-sensors',
  imports: [TopBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!embedded()) {
      <app-top-bar [title]="t('Capteurs')" />
    }
    <div [class.page]="!embedded()">
      @if (sensors.backend.simulated) {
        <p class="notice">{{ t('Mode navigateur : les capteurs sont simulés.') }}</p>
      }
      @if (sensors.lastError(); as err) {
        <p class="notice error">{{ err }}</p>
      }
      <div class="cols">
        @for (k of kinds; track k.kind) {
          <section class="panel">
            <div class="row">
              <h2>{{ t(k.title) }}</h2>
              <span class="spacer"></span>
              <span class="state" [class]="state(k.kind)">{{ label(k.kind) }}</span>
            </div>
            @if (saved(k.kind); as dev) {
              <p class="dev">{{ dev.name }}</p>
              @if (k.kind === 'trainer' && sensors.trainerState() === 'connecte') {
                <div class="live num">
                  <span><b>{{ sensors.power3s() ?? '—' }}</b> W</span>
                  <span><b>{{ sensors.cadence() ?? '—' }}</b> {{ 'rpm' }}</span>
                  <span>{{ t('Pilotage : {a}', { a: sensors.controlGranted() ? t('OK') : t('en attente') }) }}</span>
                </div>
              }
              @if (k.kind === 'hr' && sensors.hrState() === 'connecte') {
                <div class="live num">
                  <span><b>{{ sensors.heartRate() ?? '—' }}</b> bpm</span>
                </div>
              }
            } @else {
              <p class="muted">{{ t(k.help) }}</p>
            }

            <div class="row actions">
              @if (scanning() === k.kind) {
                <button class="btn" (click)="stop()">{{ t('Arrêter la recherche') }}</button>
              } @else {
                <button class="btn primary" (click)="scan(k.kind)">
                  {{ saved(k.kind) ? t('Changer') : t('Rechercher') }}
                </button>
              }
              @if (saved(k.kind)) {
                <button class="btn ghost" (click)="sensors.forget(k.kind)">{{ t('Oublier') }}</button>
              }
            </div>

            @if (scanning() === k.kind) {
              <ul class="found">
                @for (d of found(); track d.id) {
                  <li>
                    <button class="btn" (click)="pair(k.kind, d)">
                      {{ d.name }} <span class="muted num">{{ t('{a} dBm', { a: d.rssi ?? '' }) }}</span>
                    </button>
                  </li>
                } @empty {
                  <li class="muted">{{ t('Recherche en cours… {a}', { a: t(k.wake) }) }}</li>
                }
              </ul>
            }
          </section>
        }
      </div>
      <p class="muted tip">
        {{ t("Le home trainer ne peut être piloté que par une seule application à la fois : ferme Zwift ou l'appli du fabricant avant d'utiliser Gruppetto. Les capteurs associés se reconnectent tout seuls au démarrage.") }}
      </p>
    </div>
  `,
  styles: `
    .cols {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }
    .state {
      font-size: 16px;
      padding: 6px 12px;
      border-radius: var(--radius-pill);
      background: var(--panel-2);
    }
    .state.connecte {
      background: var(--okbox-bg);
      color: var(--okbox-ink);
    }
    .state.deconnecte {
      background: var(--err-bg);
      color: var(--err-ink);
    }
    .state.connexion {
      background: var(--note-bg);
      color: var(--note-ink);
    }
    .dev {
      font-size: 22px;
      margin: 16px 0 8px;
    }
    .live {
      display: flex;
      gap: 24px;
      color: var(--muted);
    }
    .live b {
      color: var(--text);
      font-size: 30px;
    }
    .actions {
      margin-top: 18px;
    }
    .found {
      list-style: none;
      padding: 0;
      margin: 16px 0 0;
      display: grid;
      gap: 10px;
    }
    .found .btn {
      width: 100%;
      justify-content: space-between;
    }
    .tip {
      margin-top: 24px;
      font-size: 16px;
      line-height: 1.5;
    }
    @media (max-width: 700px) {
      .cols {
        grid-template-columns: 1fr;
        gap: 14px;
      }
      .live b {
        font-size: 24px;
      }
      .dev {
        font-size: 19px;
      }
    }
  `,
})
export class SensorsPage implements OnDestroy {
  readonly t = inject(I18nService).t;
  /** Affiché dans le premier lancement guidé (sans barre du haut). */
  readonly embedded = input(false);
  readonly sensors = inject(SensorsService);
  private readonly data = inject(DataService);

  readonly kinds: { kind: SensorKind; title: string; help: string; wake: string }[] = [
    {
      kind: 'trainer',
      title: _t('Home trainer'),
      help: _t('Recherche ton home trainer connecté (Bluetooth FTMS), par exemple un Wahoo Kickr.'),
      wake: _t('Donne un coup de pédale pour réveiller le home trainer.'),
    },
    {
      kind: 'hr',
      title: _t('Ceinture cardio'),
      help: _t('Recherche ta ceinture cardio Bluetooth.'),
      wake: _t('Humidifie les électrodes et mets la ceinture pour la réveiller.'),
    },
  ];

  readonly scanning = signal<SensorKind | null>(null);
  readonly found = signal<FoundDevice[]>([]);

  saved(kind: SensorKind) {
    return kind === 'trainer' ? this.data.trainer() : this.data.heartRate();
  }

  state(kind: SensorKind): LinkState {
    return kind === 'trainer' ? this.sensors.trainerState() : this.sensors.hrState();
  }

  label(kind: SensorKind): string {
    return tr(STATE_LABEL[this.state(kind)]);
  }

  async scan(kind: SensorKind): Promise<void> {
    await this.stop();
    this.found.set([]);
    this.scanning.set(kind);
    await this.sensors.scan(kind, (d) =>
      this.found.update((list) => (list.some((x) => x.id === d.id) ? list : [...list, d])),
    );
  }

  async stop(): Promise<void> {
    this.scanning.set(null);
    await this.sensors.stopScan();
  }

  async pair(kind: SensorKind, d: FoundDevice): Promise<void> {
    this.scanning.set(null);
    await this.sensors.pair(kind, d);
  }

  ngOnDestroy(): void {
    void this.sensors.stopScan();
  }
}
