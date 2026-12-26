import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DifficultyLevel, levelInfo, tr } from '@gruppetto/core';

/** Pastille de niveau (Facile, Modéré…), avec la note ou une plage de niveaux. */
@Component({
  selector: 'app-level-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [style.background]="info().color + '26'" [style.color]="info().color">{{ text() }}</span>`,
  styles: `
    .badge {
      font-size: 15px;
      font-weight: 600;
      padding: 4px 12px;
      border-radius: var(--radius-pill);
      white-space: nowrap;
    }
  `,
})
export class LevelBadge {
  readonly level = input.required<DifficultyLevel>();
  readonly score = input<number | null>(null);
  /** Plage à afficher (« Facile → Modéré ») ; la couleur reste celle de « level ». */
  readonly from = input<DifficultyLevel | null>(null);
  readonly to = input<DifficultyLevel | null>(null);

  readonly info = computed(() => levelInfo(this.level()));
  readonly text = computed(() => {
    const from = this.from() ?? this.level();
    const to = this.to();
    if (to && to !== from) return `${tr(levelInfo(from).name)} → ${tr(levelInfo(to).name)}`;
    const s = this.score();
    return s === null ? tr(this.info().name) : `${tr(this.info().name)} (${s})`;
  });
}
