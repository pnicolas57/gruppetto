import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  CustomProgramDoc,
  DIFFICULTY_LEVELS,
  FTP_TESTS,
  PROGRAM_LIMITS,
  Workout,
  displayDurationMin,
  duplicateProgram,
  newCustomProgram,
  programStats,
  validateProgram,
  workoutRating,
} from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { newId } from '../services/storage';
import { LevelBadge } from '../shared/level-badge';
import { TopBar } from '../shared/top-bar';
import { WeekBars } from '../shared/week-bars';
import { I18nService } from '../services/i18n.service';

/** Éditeur de programme perso : création, duplication, modification. */
@Component({
  selector: 'app-program-editor',
  imports: [TopBar, LevelBadge, WeekBars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="isEdit() ? t('Modifier le programme') : t('Nouveau programme')" />
    @if (doc(); as d) {
      <div class="page layout">
        <section class="panel preview">
          <app-week-bars [stats]="stats()" [weeks]="d.weeks" [height]="64" />
          <div class="row summary">
            @if (stats().sessions) {
              <app-level-badge [level]="stats().level" [from]="stats().levelFrom" [to]="stats().levelTo" />
            }
            <span class="num">{{ t('{a} sem., {b} séances, environ {c} par semaine', { a: d.weeks.length, b: stats().sessions, c: hours(stats().avgWeeklyMinutes) }) }}</span>
          </div>
        </section>

        <section class="panel grid">
          <label class="field">
            {{ t('Nom') }}
            <input type="text" [value]="d.name" maxlength="60" [placeholder]="t('Ex. : Mon hiver au seuil')"
              (input)="patch({ name: $any($event.target).value })" />
          </label>
          <label class="field">
            {{ t('Description (facultatif)') }}
            <textarea rows="2" [value]="d.description" [placeholder]="t('Objectif, public, conseils…')"
              (input)="patch({ description: $any($event.target).value })"></textarea>
          </label>
        </section>

        @for (w of d.weeks; track $index; let wi = $index) {
          <section class="panel week">
            <div class="row whead">
              <h3>{{ t('Semaine {a}', { a: wi + 1 }) }}</h3>
              <span class="muted num">{{ stats().perWeek[wi]?.minutes ?? 0 }} min</span>
              <label class="check">
                <input type="checkbox" [checked]="!!w.recovery" (change)="toggleRecovery(wi)" />
                {{ t('Récupération') }}
              </label>
              <span class="spacer"></span>
              <button type="button" class="icon" (click)="moveWeek(wi, -1)" [disabled]="wi === 0" [attr.aria-label]="t('Monter la semaine')">↑</button>
              <button type="button" class="icon" (click)="moveWeek(wi, 1)" [disabled]="wi === d.weeks.length - 1"
                [attr.aria-label]="t('Descendre la semaine')">↓</button>
              <button type="button" class="icon" (click)="duplicateWeek(wi)" [attr.aria-label]="t('Dupliquer la semaine')">⧉</button>
              <button type="button" class="icon danger" (click)="removeWeek(wi)" [attr.aria-label]="t('Supprimer la semaine')">✕</button>
            </div>

            @for (id of w.workoutIds; track $index; let si = $index) {
              <div class="slot">
                <span class="num idx">{{ si + 1 }}.</span>
                <div class="sinfo">
                  @if (resolve(id); as wk) {
                    <div class="sname">{{ t(wk.name) }}</div>
                    <div class="row smeta">
                      <span class="muted num">{{ minutes(wk) }} min</span>
                      @if (wk.category === 'seance') {
                        <app-level-badge [level]="rating(wk).level" [score]="rating(wk).score" />
                      } @else {
                        <span class="tag">{{ t('Test FTP') }}</span>
                      }
                    </div>
                  } @else {
                    <div class="sname missing">{{ t('Séance introuvable') }}</div>
                  }
                </div>
                <button type="button" class="icon" (click)="moveSlot(wi, si, -1)" [disabled]="si === 0" [attr.aria-label]="t('Monter la séance')">↑</button>
                <button type="button" class="icon" (click)="moveSlot(wi, si, 1)" [disabled]="si === w.workoutIds.length - 1"
                  [attr.aria-label]="t('Descendre la séance')">↓</button>
                <button type="button" class="icon danger" (click)="removeSlot(wi, si)" [attr.aria-label]="t('Retirer la séance')">✕</button>
              </div>
            }

            @if (picker() === wi) {
              <div class="picker">
                <div class="row ptop">
                  <input type="text" [placeholder]="t('Rechercher une séance…')" [value]="query()"
                    (input)="query.set($any($event.target).value)" />
                  <button type="button" class="btn small ghost" (click)="closePicker()">{{ t('Fermer') }}</button>
                </div>
                <div class="chips">
                  @for (l of levels; track l.level) {
                    <button type="button" class="chip" [class.on]="pickLevel() === l.level" (click)="toggleLevel(l.level)">
                      <i [style.background]="l.color"></i>{{ t(l.name) }}
                    </button>
                  }
                  <button type="button" class="chip" [class.on]="pickLevel() === 0" (click)="toggleLevel(0)">{{ t('Tests FTP') }}</button>
                </div>
                <div class="candidates">
                  @for (c of candidates(); track c.id) {
                    <button type="button" class="cand" (click)="addSlot(wi, c.id)">
                      <span class="cname">{{ t(c.name) }}</span>
                      <span class="muted num">{{ minutes(c) }} min</span>
                      @if (c.category === 'seance') {
                        <app-level-badge [level]="rating(c).level" [score]="rating(c).score" />
                      } @else {
                        <span class="tag">{{ t('Test FTP') }}</span>
                      }
                      @if (c.origin === 'perso') {
                        <span class="perso">{{ t('Perso') }}</span>
                      }
                    </button>
                  } @empty {
                    <p class="muted">{{ t('Aucune séance trouvée.') }}</p>
                  }
                </div>
              </div>
            } @else if (w.workoutIds.length < maxPerWeek) {
              <button type="button" class="btn small" (click)="openPicker(wi)">{{ t('+ Ajouter une séance') }}</button>
            }
          </section>
        }

        <div class="row">
          <button type="button" class="btn" (click)="addWeek()" [disabled]="d.weeks.length >= maxWeeks">{{ t('+ Ajouter une semaine') }}</button>
        </div>

        @if (showErrors() && errors().length) {
          <div class="notice error">
            @for (e of errors(); track e) {
              <div>{{ e }}</div>
            }
          </div>
        }

        <div class="row actions">
          @if (isEdit()) {
            <button type="button" class="btn danger" (click)="deleteDoc()">
              {{ confirmDelete() ? t('Toucher encore pour supprimer') : t('Supprimer le programme') }}
            </button>
          }
          <span class="spacer"></span>
          <button type="button" class="btn ghost" (click)="cancel()">{{ t('Annuler') }}</button>
          <button type="button" class="btn primary" (click)="save()">{{ t('Enregistrer') }}</button>
        </div>
      </div>
    } @else if (notFound()) {
      <div class="page"><p class="notice error">{{ t('Programme introuvable ou non modifiable.') }}</p></div>
    }
  `,
  styles: `
    .layout {
      display: grid;
      gap: 16px;
      max-width: 1100px;
    }
    .preview {
      position: sticky;
      top: 0;
      z-index: 2;
      display: grid;
      gap: 10px;
      box-shadow: 0 6px 0 var(--bg);
    }
    .summary {
      gap: 12px;
      flex-wrap: wrap;
      font-size: 17px;
    }
    .week {
      display: grid;
      gap: 8px;
    }
    .whead {
      gap: 10px;
      flex-wrap: wrap;
    }
    .whead h3 {
      font-size: 20px;
    }
    .check {
      display: flex;
      gap: 8px;
      align-items: center;
      font-size: 15px;
      color: var(--muted);
    }
    .check input {
      width: 22px;
      height: 22px;
      accent-color: var(--accent);
    }
    .icon {
      appearance: none;
      border: 0;
      background: var(--panel-2);
      color: var(--text);
      font: inherit;
      font-size: 19px;
      width: 44px;
      height: 44px;
      border-radius: var(--radius);
      cursor: pointer;
    }
    .icon:disabled {
      opacity: 0.3;
    }
    .icon.danger {
      color: var(--err-ink);
    }
    .slot {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: var(--radius);
      background: var(--panel-2);
    }
    .slot .icon {
      background: var(--panel);
    }
    .idx {
      width: 26px;
      color: var(--muted);
    }
    .sinfo {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 4px;
    }
    .sname {
      font-size: 17px;
      font-weight: 600;
    }
    .missing {
      color: var(--err-ink);
    }
    .smeta {
      gap: 10px;
      font-size: 14px;
    }
    .picker {
      display: grid;
      gap: 10px;
      padding: 12px;
      border: 2px solid var(--accent);
      border-radius: var(--radius);
    }
    .ptop {
      gap: 10px;
    }
    .ptop input {
      flex: 1;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .chip {
      appearance: none;
      border: 2px solid var(--line);
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: 15px;
      border-radius: var(--radius-pill);
      min-height: 40px;
      padding: 0 12px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
    }
    .chip.on {
      background: var(--panel-2);
      border-color: var(--accent);
    }
    .chip i {
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }
    .candidates {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .cand {
      appearance: none;
      border: 0;
      background: var(--panel-2);
      color: var(--text);
      font: inherit;
      text-align: left;
      border-radius: var(--radius);
      padding: 10px 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      min-height: 52px;
    }
    .cand:active {
      filter: brightness(1.3);
    }
    .cname {
      font-weight: 600;
      flex-basis: 100%;
    }
    .perso {
      font-size: 13px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: var(--radius-pill);
      background: var(--note-bg);
      color: var(--note-ink);
    }
    .actions {
      gap: 12px;
      flex-wrap: wrap;
    }
    @media (max-width: 700px) {
      .candidates {
        grid-template-columns: 1fr;
      }
      .slot {
        flex-wrap: wrap;
      }
      .sinfo {
        flex-basis: calc(100% - 40px);
      }
      .actions .btn {
        flex: 1;
      }
      .actions .spacer {
        display: none;
      }
    }
    @media (max-height: 500px) {
      .preview {
        position: static;
      }
    }
  `,
})
export class ProgramEditorPage implements OnInit {
  readonly t = inject(I18nService).t;
  readonly id = input<string | undefined>();
  readonly copie = input<string | undefined>();

  readonly data = inject(DataService);
  private readonly router = inject(Router);

  readonly doc = signal<CustomProgramDoc | null>(null);
  readonly notFound = signal(false);
  readonly showErrors = signal(false);
  readonly confirmDelete = signal(false);
  readonly picker = signal<number | null>(null);
  readonly query = signal('');
  /** Filtre du sélecteur : niveau 1–4, 0 = tests FTP, null = tout. */
  readonly pickLevel = signal<number | null>(null);
  readonly isEdit = computed(() => !!this.id());

  readonly levels = DIFFICULTY_LEVELS;
  readonly maxPerWeek = PROGRAM_LIMITS.maxPerWeek;
  readonly maxWeeks = PROGRAM_LIMITS.maxWeeks;
  readonly resolve = (id: string) => this.data.findAnyWorkout(id);

  readonly stats = computed(() => programStats(this.doc() ?? { weeks: [] }, this.resolve));
  readonly errors = computed(() => {
    const d = this.doc();
    return d ? validateProgram(d, this.resolve) : [];
  });

  readonly candidates = computed<Workout[]>(() => {
    const q = this.query().trim().toLowerCase();
    const lvl = this.pickLevel();
    const pool: Workout[] = [...this.data.allWorkouts(), ...FTP_TESTS];
    return pool
      .filter((w) => !q || this.t(w.name).toLowerCase().includes(q))
      .filter((w) => {
        if (lvl === null) return true;
        if (lvl === 0) return w.category === 'test';
        return w.category === 'seance' && workoutRating(w).level === lvl;
      })
      .sort((a, b) => (a.category === 'test' ? 1 : 0) - (b.category === 'test' ? 1 : 0) || score(a) - score(b));

    function score(w: Workout): number {
      return w.category === 'seance' ? workoutRating(w).score : 0;
    }
  });

  ngOnInit(): void {
    const now = new Date().toISOString();
    const id = this.id();
    const copy = this.copie();
    if (id) {
      const existing = this.data.getCustomProgramDoc(id);
      if (!existing) return this.notFound.set(true);
      this.doc.set(structuredClone(existing));
    } else if (copy) {
      const source = this.data.findProgram(copy);
      if (!source) return this.notFound.set(true);
      this.doc.set(duplicateProgram(source, newId(), now));
    } else {
      this.doc.set(newCustomProgram(newId(), now));
      this.picker.set(0);
    }
  }

  rating(w: Workout) {
    return workoutRating(w);
  }

  minutes(w: Workout): number {
    return displayDurationMin(w);
  }

  hours(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return h ? `${h} h ${m.toString().padStart(2, '0')}` : `${m} min`;
  }

  // --- Modifications ---

  patch(p: Partial<CustomProgramDoc>): void {
    this.doc.update((d) => (d ? { ...d, ...p } : d));
  }

  private updateWeeks(fn: (weeks: CustomProgramDoc['weeks']) => CustomProgramDoc['weeks']): void {
    this.doc.update((d) => (d ? { ...d, weeks: fn(d.weeks.map((w) => ({ ...w, workoutIds: [...w.workoutIds] }))) } : d));
  }

  addWeek(): void {
    this.updateWeeks((ws) => [...ws, { workoutIds: [] }]);
    this.openPicker((this.doc()?.weeks.length ?? 1) - 1);
  }

  duplicateWeek(i: number): void {
    this.updateWeeks((ws) => [...ws.slice(0, i + 1), structuredClone(ws[i]), ...ws.slice(i + 1)]);
  }

  removeWeek(i: number): void {
    this.updateWeeks((ws) => ws.filter((_, j) => j !== i));
    this.picker.set(null);
  }

  moveWeek(i: number, dir: number): void {
    this.updateWeeks((ws) => {
      const j = i + dir;
      if (j < 0 || j >= ws.length) return ws;
      [ws[i], ws[j]] = [ws[j], ws[i]];
      return ws;
    });
    this.picker.set(null);
  }

  toggleRecovery(i: number): void {
    this.updateWeeks((ws) => {
      const { recovery, ...rest } = ws[i];
      ws[i] = recovery ? rest : { ...rest, recovery: true };
      return ws;
    });
  }

  addSlot(week: number, workoutId: string): void {
    this.updateWeeks((ws) => {
      if (ws[week].workoutIds.length < PROGRAM_LIMITS.maxPerWeek) ws[week].workoutIds.push(workoutId);
      return ws;
    });
    if ((this.doc()?.weeks[week].workoutIds.length ?? 0) >= PROGRAM_LIMITS.maxPerWeek) this.closePicker();
  }

  removeSlot(week: number, slot: number): void {
    this.updateWeeks((ws) => {
      ws[week].workoutIds.splice(slot, 1);
      return ws;
    });
  }

  moveSlot(week: number, slot: number, dir: number): void {
    this.updateWeeks((ws) => {
      const ids = ws[week].workoutIds;
      const j = slot + dir;
      if (j < 0 || j >= ids.length) return ws;
      [ids[slot], ids[j]] = [ids[j], ids[slot]];
      return ws;
    });
  }

  openPicker(week: number): void {
    this.picker.set(week);
    this.query.set('');
  }

  closePicker(): void {
    this.picker.set(null);
  }

  toggleLevel(level: number): void {
    this.pickLevel.update((l) => (l === level ? null : level));
  }

  // --- Enregistrement ---

  async save(): Promise<void> {
    const d = this.doc();
    if (!d) return;
    if (this.errors().length) {
      this.showErrors.set(true);
      return;
    }
    await this.data.saveCustomProgram(d);
    await this.router.navigate(['/programme', d.id], { replaceUrl: true });
  }

  cancel(): void {
    void this.router.navigateByUrl('/programmes', { replaceUrl: true });
  }

  async deleteDoc(): Promise<void> {
    const d = this.doc();
    if (!d) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      setTimeout(() => this.confirmDelete.set(false), 3000);
      return;
    }
    await this.data.deleteCustomProgram(d.id);
    await this.router.navigateByUrl('/programmes', { replaceUrl: true });
  }
}
