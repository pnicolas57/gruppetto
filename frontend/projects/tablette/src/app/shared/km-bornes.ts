import { ChangeDetectionStrategy, Component, computed, input, inject } from '@angular/core';
import { Course, courseLength, elevationAt, formatDecimal } from '@gruppetto/core';
import { gradeColor } from './elevation-profile';
import { I18nService } from '../services/i18n.service';

interface Borne {
  km: number;
  pct: string;
  color: string;
  done: boolean;
  here: boolean;
}

/**
 * Bornes kilométriques, comme au bord des cols : la pente moyenne de chaque kilomètre, avec le code
 * couleur des pistes de ski. La borne du kilomètre en cours est agrandie, celles déjà passées grisées.
 */
@Component({
  selector: 'app-km-bornes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="strip" role="list" [attr.aria-label]="t('Pente moyenne de chaque kilomètre')">
      @for (b of bornes(); track b.km) {
        <div class="borne" role="listitem" [class.done]="b.done" [class.here]="b.here" [style.--cap]="b.color">
          <span class="pct num">{{ b.pct }}</span>
          <span class="km">km {{ b.km }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .strip {
      display: flex;
      gap: 6px;
      align-items: flex-end;
    }
    .borne {
      flex: 1 1 0;
      min-width: 0;
      background: var(--sign);
      color: var(--sign-ink);
      border-top: 12px solid var(--cap);
      padding: 6px 2px;
      text-align: center;
      display: grid;
    }
    .borne.done {
      background: #9a9ea2;
    }
    .borne.here {
      flex-grow: 1.8;
      border-top-width: 18px;
      outline: 3px solid var(--text);
      outline-offset: 3px;
    }
    .pct {
      font-family: var(--font-num);
      font-stretch: var(--num-stretch);
      font-weight: 800;
      font-size: 22px;
      line-height: 1.05;
      white-space: nowrap;
    }
    .here .pct {
      font-size: 34px;
    }
    .km {
      font-size: 14px;
      color: var(--sign-muted);
    }
    .done .km {
      color: #2c3034;
    }
    @media (max-width: 700px), (max-height: 500px) {
      .strip {
        gap: 4px;
      }
      .borne {
        border-top-width: 8px;
        padding: 3px 1px;
      }
      .borne.here {
        border-top-width: 12px;
      }
      .pct {
        font-size: 15px;
      }
      .here .pct {
        font-size: 22px;
      }
      .km {
        font-size: 11px;
      }
    }
  `,
})
export class KmBornes {
  readonly t = inject(I18nService).t;
  readonly course = input.required<Course>();
  readonly position = input(0);
  /** Nombre de bornes affichées autour de la position. */
  readonly count = input(12);

  readonly bornes = computed<Borne[]>(() => {
    const c = this.course();
    const len = courseLength(c);
    const total = Math.ceil(len / 1000);
    const current = Math.min(total - 1, Math.floor(this.position() / 1000));
    const n = Math.min(this.count(), total);
    // Deux bornes déjà passées, puis celles à venir.
    const first = Math.max(0, Math.min(total - n, current - 2));
    const out: Borne[] = [];
    for (let k = first; k < first + n; k++) {
      const a = k * 1000;
      const b = Math.min(len, a + 1000);
      const g = b > a ? ((elevationAt(c, b) - elevationAt(c, a)) / (b - a)) * 100 : 0;
      out.push({
        km: k + 1,
        pct: `${formatDecimal(g, 1).replace(/^-/, '−')} %`,
        color: gradeColor(g),
        done: k < current,
        here: k === current,
      });
    }
    return out;
  });
}
