import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { zoneFor } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { PlayerService } from '../services/player.service';
import { TopBar } from '../shared/top-bar';
import { I18nService } from '../services/i18n.service';

@Component({
  selector: 'app-free-ride',
  imports: [TopBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="t('Sortie libre')" />
    <div class="page">
      <section class="panel box">
        <p class="muted">
          {{ t("Choisis une puissance de départ. Tu pourras l'ajuster de 10 W en 10 W pendant la sortie, qui dure aussi longtemps que tu veux.") }}
        </p>
        <div class="picker">
          <button class="btn" (click)="change(-10)">−10</button>
          <div class="value num" [style.color]="color()">{{ watts() }} <small>W</small></div>
          <button class="btn" (click)="change(10)">+10</button>
        </div>
        <div class="muted center">{{ t('{a} % de ta FTP — zone {b} ({c})', { a: pct(), b: zone().zone, c: t(zone().name) }) }}</div>
        <button class="btn primary go" (click)="start()">{{ t('Démarrer la sortie') }}</button>
      </section>
    </div>
  `,
  styles: `
    .box {
      max-width: 720px;
      margin: 20px auto;
      display: grid;
      gap: 20px;
    }
    .picker {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 30px;
    }
    .picker .btn {
      min-width: 120px;
      min-height: 80px;
      font-size: 28px;
    }
    .value {
      font-size: 110px;
      font-weight: 800;
      min-width: 280px;
      text-align: center;
    }
    .value small {
      font-size: 36px;
      color: var(--muted);
    }
    .center {
      text-align: center;
    }
    .go {
      min-height: 76px;
      font-size: 24px;
    }
    @media (max-width: 700px) {
      .picker {
        gap: 12px;
      }
      .picker .btn {
        min-width: 76px;
        min-height: 64px;
        font-size: 22px;
      }
      .value {
        font-size: 64px;
        min-width: 0;
      }
      .value small {
        font-size: 24px;
      }
    }
  `,
})
export class FreeRidePage {
  readonly t = inject(I18nService).t;
  private readonly data = inject(DataService);
  private readonly player = inject(PlayerService);
  private readonly router = inject(Router);

  readonly watts = signal(this.data.freeRideWatts());
  readonly pct = computed(() => Math.round((this.watts() / this.data.ftp()) * 100));
  readonly zone = computed(() => zoneFor(this.watts(), this.data.ftp()));
  readonly color = computed(() => this.zone().color);

  change(d: number): void {
    this.watts.update((w) => Math.min(600, Math.max(30, w + d)));
  }

  async start(): Promise<void> {
    await this.data.setFreeRideWatts(this.watts());
    await this.player.startFreeRide(this.watts());
    await this.router.navigateByUrl('/effort');
  }
}
