import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { SensorPills } from './sensor-pills';

/** Barre du haut : retour, titre, état des capteurs. */
@Component({
  selector: 'app-top-bar',
  imports: [SensorPills],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      @if (back()) {
        <button class="btn small ghost" (click)="location.back()" aria-label="Retour">‹ Retour</button>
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
  `,
})
export class TopBar {
  readonly title = input.required<string>();
  readonly back = input(true);
  readonly location = inject(Location);
}
