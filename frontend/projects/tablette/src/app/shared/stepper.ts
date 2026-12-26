import { ChangeDetectionStrategy, Component, input, output, inject } from '@angular/core';
import { I18nService } from '../services/i18n.service';

/** Réglage tactile : libellé, valeur affichée, gros boutons − et +. */
@Component({
  selector: 'app-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="label">{{ label() }}</span>
    <div class="ctrl">
      <button type="button" class="b" (click)="dec.emit()" [attr.aria-label]="label() + t(' moins')">−</button>
      <span class="value num">{{ text() }}</span>
      <button type="button" class="b" (click)="inc.emit()" [attr.aria-label]="label() + t(' plus')">+</button>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: 4px;
    }
    .label {
      font-size: 14px;
      color: var(--muted);
    }
    .ctrl {
      display: flex;
      align-items: center;
      background: var(--panel-2);
      border-radius: var(--radius);
      overflow: hidden;
    }
    .b {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: 26px;
      width: 52px;
      height: 52px;
      cursor: pointer;
    }
    .b:active {
      background: var(--line);
    }
    .value {
      flex: 1;
      text-align: center;
      font-size: 20px;
      font-weight: 600;
      white-space: nowrap;
    }
  `,
})
export class Stepper {
  readonly t = inject(I18nService).t;
  readonly label = input.required<string>();
  readonly text = input.required<string>();
  readonly dec = output<void>();
  readonly inc = output<void>();
}
