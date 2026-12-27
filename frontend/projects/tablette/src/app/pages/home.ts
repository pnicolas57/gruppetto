import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ZONES, displayDurationMin, formatDecimal, nextSlot, programCompletion, zoneRange, _t } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { UpdateService } from '../services/update.service';
import { SensorsService } from '../services/sensors.service';
import { ProgramsService } from '../services/programs.service';
import { SensorPills } from '../shared/sensor-pills';
import { I18nService } from '../services/i18n.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink, SensorPills],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="row">
        <div class="brand">{{ t('Gruppetto') }}</div>
        <span class="spacer"></span>
        <app-sensor-pills />
        <a class="btn small ghost" routerLink="/reglages">
          {{ t('Réglages') }}
          @if (update.updateAvailable()) {
            <span class="badge">1</span>
          }
        </a>
      </header>

      @if (data.recoveredSession(); as id) {
        <a class="notice ok" [routerLink]="['/seance', id]" (click)="data.recoveredSession.set(null)">
          {{ t('Ta dernière séance a été interrompue ; elle a été récupérée et enregistrée. Touche ici pour la voir.') }}
        </a>
      }
      @if (sensors.trainerState() === 'absent') {
        <a class="notice" routerLink="/capteurs">
          {{ t('Aucun home trainer associé. Touche ici pour associer ton home trainer et ta ceinture cardio.') }}
        </a>
      }

      <div class="layout">
        <section class="panel ftp">
          <div class="muted">{{ t('Ma FTP') }}</div>
          <div class="ftp-value"><span class="fig">{{ data.ftp() }}</span> <small>W</small></div>
          @if (wkg(); as v) {
            <div class="muted num">{{ v }} W/kg</div>
          }
          @if (data.ftpIsEstimate()) {
            <p class="muted hint">
              {{ t('Valeur estimée. Fais quelques séances, puis le test en rampe dans 2 ou 3 semaines.') }}
            </p>
          }
          <table class="zones">
            @for (z of zones(); track z.zone) {
              <tr>
                <td><span class="sw" [style.background]="z.color"></span>Z{{ z.zone }}</td>
                <td>{{ t(z.name) }}</td>
                <td class="num">{{ z.range }}</td>
              </tr>
            }
          </table>
        </section>

        <nav class="actions">
          @if (next(); as n) {
            <div class="tile next-card sign">
              <a class="next-link" [routerLink]="['/programme', n.programId]">
                <span class="t-sub">{{ t('{a}, semaine {b}, séance {c}', { a: t(n.programName), b: n.week, c: n.slot }) }}</span>
                <span class="t-title">{{ t(n.name) }}</span>
                <span class="t-sub num">{{ t('{a} minutes, {b} séances faites sur {c}', { a: n.minutes, b: n.done, c: n.total }) }}</span>
              </a>
              <button class="btn go" (click)="startNext()">{{ t('Démarrer') }}</button>
            </div>
          } @else if (finishedProgram(); as f) {
            <a class="tile next-card" [routerLink]="['/programme', f.id]">
              <span class="t-sub">{{ t('Programme terminé') }}</span>
              <span class="t-title">{{ t('Bravo pour « {a} » !', { a: f.name }) }}</span>
            </a>
          }
          <a class="tile primary" routerLink="/seances">
            <span class="t-title">{{ t('Séances') }}</span>
            <span class="t-sub">{{ t('60 séances sur 4 niveaux, et les tiennes') }}</span>
          </a>
          <a class="tile" routerLink="/programmes">
            <span class="t-title">{{ t('Programmes') }}</span>
            <span class="t-sub">{{ t('Des semaines de séances à suivre') }}</span>
          </a>
          <a class="tile" routerLink="/circuits">
            <span class="t-title">{{ t('Circuits') }}</span>
            <span class="t-sub">{{ t('Montées célèbres et circuits générés') }}</span>
          </a>
          <a class="tile" routerLink="/libre">
            <span class="t-title">{{ t('Sortie libre') }}</span>
            <span class="t-sub">{{ t('Puissance fixe, réglable à ±10 W') }}</span>
          </a>
          <a class="tile" routerLink="/tests">
            <span class="t-title">{{ t('Test FTP') }}</span>
            <span class="t-sub">{{ t('Rampe ou 20 minutes') }}</span>
          </a>
          <a class="tile" routerLink="/historique">
            <span class="t-title">{{ t('Historique') }}</span>
            <span class="t-sub">{{ t("Mes séances et l'export pour Claude") }}</span>
          </a>
        </nav>
      </div>
    </div>
  `,
  styles: `
    header {
      margin-bottom: 18px;
    }
    .brand {
      font-family: var(--font-num);
      font-stretch: var(--head-stretch);
      font-size: 38px;
      font-weight: 900;
      color: var(--text);
    }
    .badge {
      background: var(--accent);
      color: var(--accent-ink);
      border-radius: var(--radius-pill);
      padding: 0 8px;
      font-size: 14px;
    }
    .notice {
      display: block;
      text-decoration: none;
      margin-bottom: 16px;
    }
    .layout {
      display: grid;
      grid-template-columns: 420px 1fr;
      gap: 20px;
    }
    .ftp-value {
      margin: 6px 0;
    }
    .ftp-value .fig {
      font-size: calc(120px * var(--fig-scale));
    }
    .ftp-value small {
      font-size: 32px;
      font-weight: 800;
    }
    .hint {
      font-size: 15px;
      line-height: 1.4;
    }
    .zones {
      width: 100%;
      border-collapse: collapse;
      margin-top: 14px;
      font-size: 16px;
    }
    .zones td {
      padding: 5px 4px;
      border-top: 1px solid var(--line);
    }
    .zones td:last-child {
      text-align: right;
    }
    .sw {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: var(--radius);
      margin-right: 8px;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }
    .tile {
      background: var(--panel);
      border: var(--tile-border);
      border-top: var(--tile-top);
      border-radius: var(--radius);
      clip-path: var(--clip);
      padding: 24px 26px;
      text-decoration: none;
      color: var(--text);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 8px;
      min-height: 150px;
    }
    .tile:active {
      filter: brightness(1.15);
    }
    :host-context([data-surfaces='rules']) .tile {
      background: transparent;
      border-bottom: 1px solid var(--line);
      padding: 18px 0;
    }
    :host-context([data-surfaces='rules']) .tile:active {
      filter: none;
      background: var(--panel-2);
    }
    :host-context([data-surfaces='rules']) .ftp {
      border: 0;
      border-right: 1px solid var(--text);
      padding: 0 24px 0 0;
    }
    @media (max-width: 700px) {
      :host-context([data-surfaces='rules']) .ftp {
        border-right: 0;
        border-top: 3px solid var(--text);
        padding: 14px 0 0;
      }
    }
    .tile.wide {
      grid-column: 1 / -1;
      min-height: 110px;
    }
    .next-card {
      grid-column: 1 / -1;
      min-height: 0;
      flex-direction: row;
      align-items: center;
      gap: 16px;
      border-top: 14px solid var(--danger);
      background: var(--sign);
      color: var(--sign-ink);
    }
    :host-context([data-surfaces='rules']) .next-card {
      border-top: 3px solid var(--text);
      border-bottom: 3px solid var(--text);
      background: transparent;
      padding: 18px 0;
    }
    .next-card .t-title {
      font-size: 48px;
    }
    .next-link {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 6px;
      color: inherit;
      text-decoration: none;
    }
    .next-card .go {
      background: var(--sign-ink);
      color: var(--sign);
      border-color: var(--sign-ink);
      min-width: 160px;
      min-height: 70px;
      font-size: 22px;
    }
    :host-context([data-surfaces='rules']) .next-card .go {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink);
    }
    .t-title {
      font-family: var(--font-num);
      font-stretch: var(--head-stretch);
      font-size: 38px;
      font-weight: var(--head-weight);
      line-height: 1;
    }
    .t-sub {
      font-size: 18px;
      color: var(--muted);
    }
    .next-card .t-sub {
      color: var(--sign-muted);
    }
    @media (max-width: 700px) {
      header {
        flex-wrap: wrap;
      }
      .brand {
        font-size: 28px;
      }
      .layout {
        grid-template-columns: 1fr;
        gap: 14px;
      }
      .actions {
        gap: 12px;
        order: -1;
      }
      .tile {
        min-height: 120px;
        padding: 16px;
      }
      .t-title {
        font-size: 24px;
      }
      .t-sub {
        font-size: 14px;
      }
      .ftp-value {
        font-size: 60px;
      }
      .ftp-value small {
        font-size: 24px;
      }
    }
    @media (max-height: 500px) {
      .layout {
        grid-template-columns: 300px 1fr;
      }
      .tile {
        min-height: 110px;
        padding: 16px;
      }
      .t-title {
        font-size: 24px;
      }
      .ftp-value {
        font-size: 56px;
      }
    }
  `,
})
export class HomePage {
  readonly t = inject(I18nService).t;
  readonly data = inject(DataService);
  readonly update = inject(UpdateService);
  readonly sensors = inject(SensorsService);
  private readonly programs = inject(ProgramsService);

  /** Prochaine séance du programme en cours. */
  readonly next = computed(() => {
    const p = this.data.activeProgram();
    const pr = this.data.progress();
    if (!p || !pr) return null;
    const ref = nextSlot(p, pr);
    if (!ref) return null;
    const w = this.programs.slotWorkout(p, ref);
    const c = programCompletion(p, pr);
    return {
      programId: p.id,
      programName: p.name,
      week: ref.week + 1,
      slot: ref.slot + 1,
      name: w?.name ?? _t('Séance introuvable'),
      minutes: w ? displayDurationMin(w) : 0,
      done: c.done,
      total: c.total,
      ref,
    };
  });

  readonly finishedProgram = computed(() => {
    const p = this.data.activeProgram();
    const pr = this.data.progress();
    return p && pr && programCompletion(p, pr).finished ? p : null;
  });

  startNext(): void {
    const n = this.next();
    const p = this.data.activeProgram();
    if (n && p) void this.programs.startSlot(p, n.ref);
  }

  readonly wkg = computed(() => {
    const w = this.data.weightKg();
    return w ? formatDecimal(this.data.ftp() / w) : null;
  });

  readonly zones = computed(() =>
    ZONES.map((z) => {
      const r = zoneRange(z, this.data.ftp());
      return { ...z, range: r.max === null ? `> ${r.min} W` : `${r.min}–${r.max} W` };
    }),
  );
}
