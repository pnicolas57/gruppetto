import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { estimateStartingFtp } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { SensorsService } from '../services/sensors.service';
import { SensorsPage } from './sensors';
import { I18nService } from '../services/i18n.service';

/** Premier lancement guidé : profil, FTP, capteurs, contexte pour Claude. */
@Component({
  selector: 'app-onboarding',
  imports: [SensorsPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page wrap">
      <div class="steps">
        @for (s of stepNames; track $index) {
          <span class="step" [class.on]="$index <= step()"></span>
        }
      </div>

      @switch (step()) {
        @case (0) {
          <section class="panel grid">
            <div class="brand">gruppetto</div>
            <h1>{{ t('Bienvenue !') }}</h1>
            <p>
              {{ t('Gruppetto pilote ton home trainer en Bluetooth : séances en mode ERG, tests FTP et sortie libre. Tout reste sur cet appareil, sans compte ni connexion à internet.') }}
            </p>
            <p class="muted">{{ t("Trois petites étapes avant de pédaler : ton profil, tes capteurs, et c'est parti.") }}</p>
            <button class="btn primary big" (click)="next()">{{ t('Commencer') }}</button>
          </section>
        }

        @case (1) {
          <section class="panel grid">
            <h1>{{ t('Ton profil') }}</h1>
            <label class="field">
              {{ t('Poids (kg) — facultatif, pour afficher les W/kg') }}
              <input type="number" inputmode="decimal" min="30" max="250" [value]="weight() ?? ''"
                (input)="weight.set(num($event))" />
            </label>

            <div class="field">
              {{ t('Ta FTP (puissance que tu peux tenir environ une heure)') }}
              <div class="choice">
                <button class="btn" [class.primary]="knowsFtp()" (click)="knowsFtp.set(true)">{{ t('Je la connais') }}</button>
                <button class="btn" [class.primary]="!knowsFtp()" (click)="knowsFtp.set(false)">{{ t('Je ne la connais pas') }}</button>
              </div>
            </div>
            @if (knowsFtp()) {
              <label class="field">
                {{ t('FTP (W)') }}
                <input type="number" inputmode="numeric" min="50" max="600" [value]="ftp() ?? ''"
                  (input)="ftp.set(num($event))" />
              </label>
            } @else {
              <p class="notice">
                {{ t('On part sur une estimation prudente de') }} <b>{{ estimate() }} W</b>{{ t('. Après quelques séances, fais le test FTP en rampe pour obtenir ta vraie valeur.') }}
              </p>
            }
            @if (error()) {
              <p class="notice error">{{ error() }}</p>
            }
            <div class="nav">
              <button class="btn ghost" (click)="back()">{{ t('Retour') }}</button>
              <button class="btn primary" (click)="saveProfile()">{{ t('Continuer') }}</button>
            </div>
          </section>
        }

        @case (2) {
          <section class="grid">
            <div class="panel">
              <h1>{{ t('Tes capteurs') }}</h1>
              <p class="muted">
                {{ t('Associe ton home trainer (et ta ceinture cardio si tu en as une). Ils se reconnecteront tout seuls ensuite. Tu pourras aussi le faire plus tard depuis les réglages.') }}
              </p>
            </div>
            <app-sensors [embedded]="true" />
            <div class="nav">
              <button class="btn ghost" (click)="back()">{{ t('Retour') }}</button>
              <button class="btn primary" (click)="next()">
                {{ sensors.trainerState() === 'absent' ? t('Plus tard') : t('Continuer') }}
              </button>
            </div>
          </section>
        }

        @case (3) {
          <section class="panel grid">
            <h1>{{ t("Pour l'analyse par Claude") }}</h1>
            <p class="muted">
              {{ t('Après chaque séance, le bouton « Copier pour Claude » prépare un résumé à coller dans une conversation. Tu peux y ajouter quelques mots sur toi pour des conseils adaptés. Facultatif, modifiable dans les réglages.') }}
            </p>
            <textarea rows="4" [value]="context()" (input)="context.set($any($event.target).value)"
              [placeholder]="t('Ex. : je reprends le vélo après une longue pause, objectif 3 séances par semaine.')"></textarea>
            <div class="nav">
              <button class="btn ghost" (click)="back()">{{ t('Retour') }}</button>
              <button class="btn primary" (click)="finish()">{{ t('Terminer') }}</button>
            </div>
          </section>
        }
      }
    </div>
  `,
  styles: `
    .wrap {
      max-width: 760px;
    }
    .steps {
      display: flex;
      gap: 8px;
      margin: 8px 0 18px;
    }
    .step {
      flex: 1;
      height: 6px;
      border-radius: var(--radius);
      background: var(--panel-2);
    }
    .step.on {
      background: var(--accent);
    }
    .brand {
      font-size: 34px;
      font-weight: 800;
      color: var(--accent);
    }
    h1 {
      font-size: 28px;
    }
    p {
      margin: 0;
      line-height: 1.5;
    }
    .big {
      min-height: 72px;
      font-size: 22px;
    }
    .choice {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .nav {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-top: 4px;
    }
    .nav .btn {
      flex: 1;
    }
    input {
      max-width: 240px;
    }
    @media (max-width: 700px) {
      h1 {
        font-size: 24px;
      }
      .choice .btn {
        font-size: 16px;
      }
    }
  `,
})
export class OnboardingPage {
  readonly t = inject(I18nService).t;
  private readonly data = inject(DataService);
  readonly sensors = inject(SensorsService);
  private readonly router = inject(Router);

  readonly stepNames = ['Bienvenue', 'Profil', 'Capteurs', 'Claude'];
  readonly step = signal(0);
  readonly weight = signal<number | null>(this.data.weightKg());
  readonly knowsFtp = signal(!this.data.ftpIsEstimate());
  readonly ftp = signal<number | null>(this.data.ftpIsEstimate() ? null : this.data.ftp());
  readonly context = signal(this.data.claudeContext());
  readonly error = signal<string | null>(null);
  readonly estimate = computed(() => estimateStartingFtp(this.weight()));

  num(e: Event): number | null {
    const v = (e.target as HTMLInputElement).valueAsNumber;
    return Number.isFinite(v) ? v : null;
  }

  next(): void {
    this.step.update((s) => Math.min(3, s + 1));
  }

  back(): void {
    this.step.update((s) => Math.max(0, s - 1));
  }

  async saveProfile(): Promise<void> {
    const w = this.weight();
    if (w !== null && (w < 30 || w > 250)) return this.error.set('Poids invalide (entre 30 et 250 kg).');
    const f = this.ftp();
    if (this.knowsFtp() && (f === null || f < 50 || f > 600)) {
      return this.error.set('FTP invalide (entre 50 et 600 W).');
    }
    this.error.set(null);
    await this.data.setWeight(w === null ? null : Math.round(w * 10) / 10);
    if (this.knowsFtp() && f !== null) await this.data.setFtp(f, 'manuel');
    else if (!this.data.ftpIsEstimate()) await this.data.setFtp(this.estimate(), 'estimation');
    this.next();
  }

  async finish(): Promise<void> {
    await this.data.setClaudeContext(this.context());
    await this.data.completeOnboarding();
    await this.router.navigateByUrl('/', { replaceUrl: true });
  }
}
