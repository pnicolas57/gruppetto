import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ThemeCheck, buildThemePrompt, findCourse, validateTheme } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { DeviceService } from '../services/device.service';
import { I18nService } from '../services/i18n.service';
import { ElevationProfile } from '../shared/elevation-profile';
import { TopBar } from '../shared/top-bar';

/**
 * Créer un thème avec une IA (fonction Pro) : copier le prompt, coller le fichier rendu par l'IA,
 * voir l'appli avec ce thème, puis l'enregistrer.
 */
@Component({
  selector: 'app-theme-ai',
  imports: [TopBar, ElevationProfile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="t('Créer un thème avec une IA')" />
    <div class="page grid">
      <section class="panel grid">
        <div class="row">
          <h2>{{ t('1. Copier le prompt') }}</h2>
          <span class="tag">Pro</span>
        </div>
        <p class="muted">
          {{ t("Colle-le dans une conversation avec Claude, ChatGPT ou une autre IA, puis décris ton idée à la fin : ambiance, couleurs, formes. L'IA te montre d'abord un écran test, ajuste le thème avec toi, puis te donne le fichier à importer.") }}
        </p>
        <div class="row actions">
          <button class="btn primary" (click)="copyPrompt()">{{ copied() ? t('Prompt copié !') : t('Copier le prompt') }}</button>
          <button class="btn" (click)="sharePrompt()">{{ t('Partager…') }}</button>
        </div>
      </section>

      <section class="panel grid">
        <h2>{{ t('2. Importer le thème') }}</h2>
        <textarea rows="6" [value]="text()" (input)="text.set($any($event.target).value)" [placeholder]="t('Colle ici le texte donné par l’IA (le fichier JSON).')"></textarea>
        <div class="row actions">
          <button class="btn primary" [disabled]="!text().trim()" (click)="check()">{{ t('Vérifier et voir l’aperçu') }}</button>
          <label class="btn pick">
            {{ t('Choisir un fichier') }}
            <input type="file" accept=".json,application/json,text/plain" (change)="pick($event)" />
          </label>
        </div>
        @if (result(); as r) {
          @if (r.errors.length) {
            <div class="notice error">
              <b>{{ t('Ce thème ne peut pas être importé :') }}</b>
              <ul>
                @for (e of r.errors; track $index) {
                  <li>{{ e }}</li>
                }
              </ul>
              <span>{{ t('Tu peux recopier ces messages à l’IA pour qu’elle corrige le fichier.') }}</span>
            </div>
          }
          @if (r.warnings.length) {
            <div class="notice">
              <ul>
                @for (w of r.warnings; track $index) {
                  <li>{{ w }}</li>
                }
              </ul>
            </div>
          }
        }
      </section>

      @if (result()?.doc; as d) {
        <section class="panel grid">
          <h2>{{ t('3. Aperçu : « {a} »', { a: d.name }) }}</h2>
          <p class="muted">{{ t('Toute la page est affichée avec ce thème. Rien n’est enregistré tant que tu ne l’as pas choisi.') }}</p>
          <div class="sample">
            <div class="sign power" style="--sign-cap: #eab308">
              <span class="muted">{{ t('Puissance') }}</span>
              <span class="fig big">212<small> W</small></span>
              <span class="off">{{ t('Consigne') }} 220 W</span>
            </div>
            <div class="panel metric">
              <span class="muted">{{ t('Cadence') }}</span>
              <span class="fig mid">91</span>
              <span class="muted">rpm</span>
            </div>
            <div class="panel metric">
              <span class="muted">{{ t('Cardio') }}</span>
              <span class="fig mid">148</span>
              <span class="muted">bpm</span>
            </div>
          </div>
          @if (climb; as c) {
            <app-elevation-profile [course]="c" [height]="120" [profileStyle]="resolvedStyle()" />
          }
          <div class="row actions">
            <span class="tag">60 min</span>
            <span class="tag">{{ t('Soutenu') }}</span>
            <button class="btn small">{{ t('Dupliquer') }}</button>
            <button class="btn small ghost">{{ t('Modifier') }}</button>
            <button class="btn small danger">{{ t('Arrêter') }}</button>
          </div>
          <div class="notice ok">{{ t('Nouveau record sur ce circuit !') }}</div>
          <div class="row actions">
            <button class="btn primary" [disabled]="saving()" (click)="save()">{{ t('Enregistrer et utiliser ce thème') }}</button>
            <button class="btn ghost" (click)="cancel()">{{ t('Annuler l’aperçu') }}</button>
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .actions {
      flex-wrap: wrap;
    }
    .pick input {
      display: none;
    }
    textarea {
      font-family: ui-monospace, monospace;
      font-size: 14px;
      user-select: text;
    }
    ul {
      margin: 8px 0;
      padding-left: 22px;
    }
    .sample {
      display: grid;
      grid-template-columns: 2fr 1fr 1fr;
      gap: 14px;
    }
    .sample > * {
      display: grid;
      align-content: center;
      justify-items: center;
      text-align: center;
      gap: 4px;
      min-height: 170px;
      padding: 18px;
    }
    .big {
      font-size: calc(110px * var(--fig-scale));
    }
    .big small {
      font-size: 30%;
    }
    .mid {
      font-size: calc(64px * var(--fig-scale));
    }
    .off {
      color: var(--off);
      font-weight: 700;
    }
    @media (max-width: 700px) {
      .sample {
        grid-template-columns: 1fr 1fr;
      }
      .sample .power {
        grid-column: span 2;
      }
      .actions .btn {
        flex: 1 1 100%;
      }
    }
  `,
})
export class ThemeAiPage implements OnDestroy {
  private readonly i18n = inject(I18nService);
  readonly t = this.i18n.t;
  private readonly data = inject(DataService);
  private readonly device = inject(DeviceService);
  private readonly router = inject(Router);

  readonly text = signal('');
  readonly result = signal<ThemeCheck | null>(null);
  readonly copied = signal(false);
  readonly saving = signal(false);
  readonly climb = findCourse('alpe-dhuez');
  readonly resolvedStyle = computed(() => this.result()?.doc?.style?.profile ?? 'ski');

  async copyPrompt(): Promise<void> {
    await this.device.copy(buildThemePrompt(this.i18n.lang()));
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2500);
  }

  async sharePrompt(): Promise<void> {
    const prompt = buildThemePrompt(this.i18n.lang());
    if (!(await this.device.shareText(this.t('Créer un thème avec une IA'), prompt))) await this.copyPrompt();
  }

  async pick(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.text.set(await file.text());
    this.check();
  }

  check(): void {
    const r = validateTheme(this.text());
    this.result.set(r);
    this.data.previewTheme(r.doc);
  }

  cancel(): void {
    this.result.set(null);
    this.data.previewTheme(null);
  }

  async save(): Promise<void> {
    const doc = this.result()?.doc;
    if (!doc) return;
    this.saving.set(true);
    await this.data.saveCustomTheme(doc);
    this.saving.set(false);
    this.result.set(null);
    await this.router.navigateByUrl('/reglages');
  }

  ngOnDestroy(): void {
    this.data.previewTheme(null);
  }
}
