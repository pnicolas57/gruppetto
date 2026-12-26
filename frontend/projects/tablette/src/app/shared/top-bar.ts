import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { SensorPills } from './sensor-pills';
import { I18nService } from '../services/i18n.service';

/** Barre du haut : retour, titre, état des capteurs. */
@Component({
  selector: 'app-top-bar',
  imports: [SensorPills],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      @if (back()) {
        <button class="btn small ghost" (click)="location.back()" [attr.aria-label]="t('Retour')">{{ t('‹ Retour') }}</button>
      }
      <h1>{{ title() }}</h1>
      <span class="spacer"></span>
      <app-sensor-pills />
    </header>
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 16px 28px;
      max-width: 1400px;
      margin: 0 auto;
    }
    h1 {
      font-size: 28px;
    }
    .spacer {
      flex: 1;
    }
    @media (max-width: 700px) {
      header {
        flex-wrap: wrap;
        gap: 10px 12px;
        padding: 10px 14px;
      }
      h1 {
        font-size: 22px;
      }
    }
    @media (max-height: 500px) {
      header {
        padding: 8px 16px;
      }
      h1 {
        font-size: 22px;
      }
    }
  `,
})
export class TopBar {
  readonly t = inject(I18nService).t;
  readonly title = input.required<string>();
  readonly back = input(true);
  readonly location = inject(Location);
}
