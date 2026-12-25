import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  CustomWorkoutDoc,
  EDITOR_LIMITS,
  EditorBlock,
  IntervalPart,
  WORKOUT_TYPE_LABELS,
  WorkoutType,
  blockDuration,
  blocksDuration,
  customToWorkout,
  duplicateWorkout,
  formatDuration,
  levelInfo,
  newCustomWorkout,
  validateCustomWorkout,
} from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { newId } from '../services/storage';
import { Stepper } from '../shared/stepper';
import { TopBar } from '../shared/top-bar';
import { WorkoutProfile } from '../shared/workout-profile';

const EDITABLE_TYPES: WorkoutType[] = [
  'recuperation',
  'endurance',
  'technique',
  'tempo',
  'sweetspot',
  'seuil',
  'overunder',
  'vo2max',
  'anaerobie',
  'pyramide',
];

const BLOCK_NAMES: Record<EditorBlock['kind'], string> = {
  steady: 'Palier',
  ramp: 'Progression',
  repeat: 'Répétitions',
};

/** Pas d'une durée selon sa valeur : fin pour les efforts courts, à la minute pour les longs. */
function durationStep(sec: number, up: boolean): number {
  const ref = up ? sec : sec - 1;
  return ref < 120 ? 10 : ref < 600 ? 30 : 60;
}

const clampPct = (p: number) =>
  Math.round(Math.min(EDITOR_LIMITS.maxPct, Math.max(EDITOR_LIMITS.minPct, p)) * 100) / 100;

/** Éditeur de séance perso : création, duplication d'une séance existante, modification. */
@Component({
  selector: 'app-editor',
  imports: [TopBar, WorkoutProfile, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="isEdit() ? 'Modifier la séance' : 'Nouvelle séance'" />
    @if (doc(); as d) {
      <div class="page layout">
        <section class="panel preview">
          @if (preview(); as w) {
            <app-workout-profile [workout]="w" [ftp]="data.ftp()" [height]="90" />
            <div class="row summary">
              <span class="num"><b>{{ fmt(total()) }}</b></span>
              @if (w.rating; as r) {
                <span class="badge" [style.background]="level().color + '26'" [style.color]="level().color">
                  {{ level().name }} ({{ r.score }})
                </span>
                <span class="muted small">note calculée par l'appli</span>
              }
            </div>
          } @else {
            <p class="muted">Ajoute un bloc pour voir le profil de la séance.</p>
          }
        </section>

        <section class="panel grid infos">
          <label class="field">
            Nom
            <input type="text" [value]="d.name" maxlength="60" placeholder="Ex. : Mes intervalles du mardi"
              (input)="patch({ name: $any($event.target).value })" />
          </label>
          <label class="field">
            Description (facultatif)
            <textarea rows="2" [value]="d.description" placeholder="Objectif, conseils…"
              (input)="patch({ description: $any($event.target).value })"></textarea>
          </label>
          <div class="field">
            Type
            <div class="chips">
              @for (t of types; track t) {
                <button type="button" class="chip" [class.on]="d.type === t" (click)="patch({ type: t })">
                  {{ typeLabel(t) }}
                </button>
              }
            </div>
          </div>
        </section>

        <section class="blocks">
          @for (b of d.blocks; track $index; let i = $index) {
            <div class="panel block">
              <div class="row bhead">
                <b>{{ i + 1 }}. {{ blockName(b) }}</b>
                <span class="muted num">{{ fmt(blockDur(b)) }}</span>
                <span class="spacer"></span>
                <button type="button" class="icon" (click)="move(i, -1)" [disabled]="i === 0" aria-label="Monter le bloc">↑</button>
                <button type="button" class="icon" (click)="move(i, 1)" [disabled]="i === d.blocks.length - 1"
                  aria-label="Descendre le bloc">↓</button>
                <button type="button" class="icon" (click)="duplicate(i)" aria-label="Dupliquer le bloc">⧉</button>
                <button type="button" class="icon danger" (click)="remove(i)" aria-label="Supprimer le bloc">✕</button>
              </div>

              @switch (b.kind) {
                @case ('steady') {
                  <div class="fields">
                    <app-stepper label="Durée" [text]="fmt(b.durationSec)"
                      (dec)="setDur(i, 'durationSec', -1)" (inc)="setDur(i, 'durationSec', 1)" />
                    <app-stepper label="Intensité (% FTP)" [text]="pct(b.pct) + ' (' + watts(b.pct) + ')'"
                      (dec)="setPct(i, 'pct', -1)" (inc)="setPct(i, 'pct', 1)" />
                    <app-stepper label="Cadence" [text]="cad(b.cadence)"
                      (dec)="setCad(i, null, -1)" (inc)="setCad(i, null, 1)" />
                  </div>
                }
                @case ('ramp') {
                  <div class="fields">
                    <app-stepper label="Durée" [text]="fmt(b.durationSec)"
                      (dec)="setDur(i, 'durationSec', -1)" (inc)="setDur(i, 'durationSec', 1)" />
                    <app-stepper label="Départ (% FTP)" [text]="pct(b.from)"
                      (dec)="setPct(i, 'from', -1)" (inc)="setPct(i, 'from', 1)" />
                    <app-stepper label="Arrivée (% FTP)" [text]="pct(b.to)"
                      (dec)="setPct(i, 'to', -1)" (inc)="setPct(i, 'to', 1)" />
                  </div>
                }
                @case ('repeat') {
                  <div class="fields">
                    <app-stepper label="Nombre de répétitions" [text]="b.times + ' ×'"
                      (dec)="setTimes(i, -1)" (inc)="setTimes(i, 1)" />
                  </div>
                  <div class="sub">{{ partTitle(b.work.pct, b.rest.pct, 1) }}</div>
                  <div class="fields">
                    <app-stepper label="Durée" [text]="fmt(b.work.durationSec)"
                      (dec)="setPartDur(i, 'work', -1)" (inc)="setPartDur(i, 'work', 1)" />
                    <app-stepper label="Intensité (% FTP)" [text]="pct(b.work.pct) + ' (' + watts(b.work.pct) + ')'"
                      (dec)="setPartPct(i, 'work', -1)" (inc)="setPartPct(i, 'work', 1)" />
                    <app-stepper label="Cadence" [text]="cad(b.work.cadence)"
                      (dec)="setCad(i, 'work', -1)" (inc)="setCad(i, 'work', 1)" />
                  </div>
                  <div class="sub">{{ partTitle(b.work.pct, b.rest.pct, 2) }}</div>
                  <div class="fields">
                    <app-stepper label="Durée" [text]="fmt(b.rest.durationSec)"
                      (dec)="setPartDur(i, 'rest', -1)" (inc)="setPartDur(i, 'rest', 1)" />
                    <app-stepper label="Intensité (% FTP)" [text]="pct(b.rest.pct) + ' (' + watts(b.rest.pct) + ')'"
                      (dec)="setPartPct(i, 'rest', -1)" (inc)="setPartPct(i, 'rest', 1)" />
                    <label class="check">
                      <input type="checkbox" [checked]="b.restAfterLast" (change)="toggleRestAfterLast(i)" />
                      {{ b.work.pct >= b.rest.pct ? 'Récupération aussi après la dernière' : '2e partie aussi après la dernière' }}
                    </label>
                  </div>
                }
              }
            </div>
          }

          <div class="add">
            <span class="muted">Ajouter :</span>
            <button type="button" class="btn" (click)="add('steady')">+ Palier</button>
            <button type="button" class="btn" (click)="add('ramp')">+ Progression</button>
            <button type="button" class="btn" (click)="add('repeat')">+ Répétitions</button>
          </div>
        </section>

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
              {{ confirmDelete() ? 'Toucher encore pour supprimer' : 'Supprimer la séance' }}
            </button>
          }
          <span class="spacer"></span>
          <button type="button" class="btn ghost" (click)="cancel()">Annuler</button>
          <button type="button" class="btn primary" (click)="save()">Enregistrer</button>
        </div>
      </div>
    } @else if (notFound()) {
      <div class="page"><p class="notice error">Séance introuvable ou non modifiable.</p></div>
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
      box-shadow: 0 6px 0 var(--bg);
      display: grid;
      gap: 10px;
    }
    .summary {
      gap: 14px;
      font-size: 20px;
    }
    .badge {
      font-size: 15px;
      font-weight: 600;
      padding: 4px 12px;
      border-radius: var(--radius-pill);
      white-space: nowrap;
    }
    .small {
      font-size: 14px;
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
      font-size: 16px;
      border-radius: var(--radius-pill);
      min-height: 42px;
      padding: 0 14px;
      cursor: pointer;
    }
    .chip.on {
      background: var(--panel-2);
      border-color: var(--accent);
    }
    .blocks {
      display: grid;
      gap: 12px;
    }
    .block {
      display: grid;
      gap: 12px;
    }
    .bhead {
      gap: 10px;
      font-size: 19px;
    }
    .icon {
      appearance: none;
      border: 0;
      background: var(--panel-2);
      color: var(--text);
      font: inherit;
      font-size: 20px;
      width: 46px;
      height: 46px;
      border-radius: var(--radius);
      cursor: pointer;
    }
    .icon:disabled {
      opacity: 0.3;
    }
    .icon.danger {
      color: var(--err-ink);
    }
    .fields {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      align-items: end;
    }
    .sub {
      color: var(--accent);
      font-weight: 600;
      font-size: 16px;
      margin-bottom: -4px;
    }
    .check {
      display: flex;
      gap: 10px;
      align-items: center;
      font-size: 15px;
      color: var(--muted);
      min-height: 52px;
    }
    .check input {
      width: 24px;
      height: 24px;
      accent-color: var(--accent);
    }
    .add {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }
    .actions {
      gap: 12px;
      flex-wrap: wrap;
    }
    @media (max-width: 700px) {
      .fields {
        grid-template-columns: 1fr;
        gap: 10px;
      }
      .bhead {
        flex-wrap: wrap;
        font-size: 17px;
      }
      .icon {
        width: 42px;
        height: 42px;
      }
      .add .btn {
        flex: 1 1 calc(50% - 10px);
      }
      .actions .btn {
        flex: 1;
      }
      .actions .spacer {
        display: none;
      }
      .chip {
        font-size: 15px;
        min-height: 38px;
      }
    }
    @media (max-height: 500px) {
      .preview {
        position: static;
      }
    }
  `,
})
export class EditorPage implements OnInit {
  /** Séance perso à modifier (route /editeur/:id). */
  readonly id = input<string | undefined>();
  /** Séance à dupliquer (route /editeur?copie=…). */
  readonly copie = input<string | undefined>();

  readonly data = inject(DataService);
  private readonly router = inject(Router);

  readonly doc = signal<CustomWorkoutDoc | null>(null);
  readonly notFound = signal(false);
  readonly showErrors = signal(false);
  readonly confirmDelete = signal(false);
  readonly isEdit = computed(() => !!this.id());

  readonly types = EDITABLE_TYPES;
  readonly fmt = formatDuration;

  readonly preview = computed(() => {
    const d = this.doc();
    return d && d.blocks.length ? customToWorkout({ ...d, name: d.name || 'Aperçu' }) : null;
  });
  readonly total = computed(() => blocksDuration(this.doc()?.blocks ?? []));
  readonly level = computed(() => levelInfo(this.preview()?.rating?.level ?? 1));
  readonly errors = computed(() => {
    const d = this.doc();
    return d ? validateCustomWorkout(d) : [];
  });

  ngOnInit(): void {
    const now = new Date().toISOString();
    const id = this.id();
    const copy = this.copie();
    if (id) {
      const existing = this.data.getCustomDoc(id);
      if (!existing) return this.notFound.set(true);
      this.doc.set(structuredClone(existing));
    } else if (copy) {
      const source = this.data.findAnyWorkout(copy);
      if (!source) return this.notFound.set(true);
      this.doc.set(duplicateWorkout(source, newId(), now));
    } else {
      this.doc.set(newCustomWorkout(newId(), now));
    }
  }

  typeLabel(t: WorkoutType): string {
    return WORKOUT_TYPE_LABELS[t];
  }

  blockName(b: EditorBlock): string {
    return BLOCK_NAMES[b.kind];
  }

  blockDur(b: EditorBlock): number {
    return blockDuration(b);
  }

  pct(p: number): string {
    return `${Math.round(p * 100)} %`;
  }

  watts(p: number): string {
    return `${Math.round(p * this.data.ftp())} W`;
  }

  /** « Effort » / « Récupération », ou « 1re / 2e partie » quand la 2e est la plus intense. */
  partTitle(first: number, second: number, n: 1 | 2): string {
    if (first >= second) return n === 1 ? 'Effort' : 'Récupération';
    return n === 1 ? '1re partie' : '2e partie (plus intense)';
  }

  cad(c: number | undefined): string {
    return c ? `${c} rpm` : 'libre';
  }

  // --- Modifications ---

  patch(p: Partial<CustomWorkoutDoc>): void {
    this.doc.update((d) => (d ? { ...d, ...p } : d));
  }

  private updateBlock(i: number, fn: (b: EditorBlock) => EditorBlock): void {
    this.doc.update((d) => (d ? { ...d, blocks: d.blocks.map((b, j) => (j === i ? fn(b) : b)) } : d));
  }

  private nextDur(sec: number, dir: number): number {
    const next = sec + dir * durationStep(sec, dir > 0);
    return Math.max(EDITOR_LIMITS.minBlockSec, Math.min(3 * 3600, next));
  }

  setDur(i: number, key: 'durationSec', dir: number): void {
    this.updateBlock(i, (b) => (b.kind === 'repeat' ? b : { ...b, [key]: this.nextDur(b[key], dir) }));
  }

  setPct(i: number, key: 'pct' | 'from' | 'to', dir: number): void {
    this.updateBlock(i, (b) => {
      const current = (b as unknown as Record<string, number>)[key];
      return current === undefined ? b : ({ ...b, [key]: clampPct(current + dir * 0.05) } as EditorBlock);
    });
  }

  setTimes(i: number, dir: number): void {
    this.updateBlock(i, (b) =>
      b.kind === 'repeat' ? { ...b, times: Math.max(1, Math.min(EDITOR_LIMITS.maxTimes, b.times + dir)) } : b,
    );
  }

  private updatePart(i: number, which: 'work' | 'rest', fn: (p: IntervalPart) => IntervalPart): void {
    this.updateBlock(i, (b) => (b.kind === 'repeat' ? { ...b, [which]: fn(b[which]) } : b));
  }

  setPartDur(i: number, which: 'work' | 'rest', dir: number): void {
    this.updatePart(i, which, (p) => ({ ...p, durationSec: this.nextDur(p.durationSec, dir) }));
  }

  setPartPct(i: number, which: 'work' | 'rest', dir: number): void {
    this.updatePart(i, which, (p) => ({ ...p, pct: clampPct(p.pct + dir * 0.05) }));
  }

  /** Cadence : « libre », puis de 60 à 130 rpm par pas de 5. */
  private nextCad(c: number | undefined, dir: number): number | undefined {
    if (!c) return dir > 0 ? 80 : undefined;
    const next = c + dir * 5;
    return next < 60 ? undefined : Math.min(130, next);
  }

  setCad(i: number, which: 'work' | null, dir: number): void {
    if (which) {
      this.updatePart(i, which, (p) => {
        const cadence = this.nextCad(p.cadence, dir);
        const { cadence: _old, ...rest } = p;
        return cadence ? { ...rest, cadence } : rest;
      });
    } else {
      this.updateBlock(i, (b) => {
        if (b.kind !== 'steady') return b;
        const cadence = this.nextCad(b.cadence, dir);
        const { cadence: _old, ...rest } = b;
        return cadence ? { ...rest, cadence } : rest;
      });
    }
  }

  toggleRestAfterLast(i: number): void {
    this.updateBlock(i, (b) => (b.kind === 'repeat' ? { ...b, restAfterLast: !b.restAfterLast } : b));
  }

  move(i: number, dir: number): void {
    this.doc.update((d) => {
      if (!d) return d;
      const j = i + dir;
      if (j < 0 || j >= d.blocks.length) return d;
      const blocks = [...d.blocks];
      [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
      return { ...d, blocks };
    });
  }

  duplicate(i: number): void {
    this.doc.update((d) =>
      d ? { ...d, blocks: [...d.blocks.slice(0, i + 1), structuredClone(d.blocks[i]), ...d.blocks.slice(i + 1)] } : d,
    );
  }

  remove(i: number): void {
    this.doc.update((d) => (d ? { ...d, blocks: d.blocks.filter((_, j) => j !== i) } : d));
  }

  add(kind: EditorBlock['kind']): void {
    const block: EditorBlock =
      kind === 'steady'
        ? { kind: 'steady', durationSec: 300, pct: 0.65 }
        : kind === 'ramp'
          ? { kind: 'ramp', durationSec: 300, from: 0.5, to: 0.7 }
          : {
              kind: 'repeat',
              times: 4,
              work: { durationSec: 180, pct: 1.05 },
              rest: { durationSec: 180, pct: 0.55 },
              restAfterLast: false,
            };
    this.doc.update((d) => (d ? { ...d, blocks: [...d.blocks, block] } : d));
  }

  // --- Enregistrement ---

  async save(): Promise<void> {
    const d = this.doc();
    if (!d) return;
    if (this.errors().length) {
      this.showErrors.set(true);
      return;
    }
    await this.data.saveCustomWorkout(d);
    await this.router.navigateByUrl('/seances', { replaceUrl: true });
  }

  cancel(): void {
    void this.router.navigateByUrl('/seances', { replaceUrl: true });
  }

  async deleteDoc(): Promise<void> {
    const d = this.doc();
    if (!d) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      setTimeout(() => this.confirmDelete.set(false), 3000);
      return;
    }
    await this.data.deleteCustomWorkout(d.id);
    await this.router.navigateByUrl('/seances', { replaceUrl: true });
  }
}
