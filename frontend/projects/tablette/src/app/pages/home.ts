import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ZONES, displayDurationMin, formatDecimal, nextSlot, programCompletion, zoneRange } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { UpdateService } from '../services/update.service';
import { SensorsService } from '../services/sensors.service';
import { ProgramsService } from '../services/programs.service';
import { SensorPills } from '../shared/sensor-pills';

@Component({
  selector: 'app-home',
  imports: [RouterLink, SensorPills],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="row">
        <div class="brand">gruppetto</div>
        <span class="spacer"></span>
        <app-sensor-pills />
        <a class="btn small ghost" routerLink="/reglages">
          Réglages
          @if (update.updateAvailable()) {
            <span class="badge">1</span>
          }
        </a>
      </header>

      @if (data.recoveredSession(); as id) {
        <a class="notice ok" [routerLink]="['/seance', id]" (click)="data.recoveredSession.set(null)">
          Ta dernière séance a été interrompue ; elle a été récupérée et enregistrée. Touche ici pour la voir.
        </a>
      }
      @if (sensors.trainerState() === 'absent') {
        <a class="notice" routerLink="/capteurs">
          Aucun home trainer associé. Touche ici pour associer ton home trainer et ta ceinture cardio.
        </a>
      }

      <div class="layout">
        <section class="panel ftp">
          <div class="muted">Ma FTP</div>
          <div class="ftp-value num">{{ data.ftp() }} <small>W</small></div>
          @if (wkg(); as v) {
            <div class="muted num">{{ v }} W/kg</div>
          }
          @if (data.ftpIsEstimate()) {
            <p class="muted hint">
              Valeur estimée. Fais quelques séances, puis le test en rampe dans 2 ou 3 semaines.
            </p>
          }
          <table class="zones">
            @for (z of zones(); track z.zone) {
              <tr>
                <td><span class="sw" [style.background]="z.color"></span>Z{{ z.zone }}</td>
                <td>{{ z.name }}</td>
                <td class="num">{{ z.range }}</td>
              </tr>
            }
          </table>
        </section>

        <nav class="actions">
          @if (next(); as n) {
            <div class="tile next-card">
              <a class="next-link" [routerLink]="['/programme', n.programId]">
                <span class="t-sub">{{ n.programName }} · semaine {{ n.week }} · séance {{ n.slot }}</span>
                <span class="t-title">{{ n.name }}</span>
                <span class="t-sub num">{{ n.minutes }} min · {{ n.done }}/{{ n.total }} séances faites</span>
              </a>
              <button class="btn go" (click)="startNext()">Démarrer</button>
            </div>
          } @else if (finishedProgram(); as f) {
            <a class="tile next-card" [routerLink]="['/programme', f.id]">
              <span class="t-sub">Programme terminé</span>
              <span class="t-title">Bravo pour « {{ f.name }} » !</span>
            </a>
          }
          <a class="tile primary" routerLink="/seances">
            <span class="t-title">Séances</span>
            <span class="t-sub">60 séances sur 4 niveaux, et les tiennes</span>
          </a>
          <a class="tile" routerLink="/programmes">
            <span class="t-title">Programmes</span>
            <span class="t-sub">Des semaines de séances à suivre</span>
          </a>
          <a class="tile" routerLink="/circuits">
            <span class="t-title">Circuits</span>
            <span class="t-sub">Montées célèbres et circuits générés</span>
          </a>
          <a class="tile" routerLink="/libre">
            <span class="t-title">Sortie libre</span>
            <span class="t-sub">Puissance fixe, réglable à ±10 W</span>
          </a>
          <a class="tile" routerLink="/tests">
            <span class="t-title">Test FTP</span>
            <span class="t-sub">Rampe ou 20 minutes</span>
          </a>
          <a class="tile" routerLink="/historique">
            <span class="t-title">Historique</span>
            <span class="t-sub">Mes séances et l'export pour Claude</span>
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
      font-size: 34px;
      font-weight: 800;
      letter-spacing: -1px;
      color: var(--accent);
    }
    .badge {
      background: var(--accent);
      color: var(--accent-ink);
      border-radius: 999px;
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
      font-size: 84px;
      font-weight: 700;
      line-height: 1;
      margin: 6px 0;
    }
    .ftp-value small {
      font-size: 32px;
      color: var(--muted);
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
      border-radius: 3px;
      margin-right: 8px;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }
    .tile {
      background: var(--panel);
      border-radius: var(--radius);
      padding: 28px;
      text-decoration: none;
      color: var(--text);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 8px;
      min-height: 150px;
    }
    .tile:active {
      filter: brightness(1.2);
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
      border: 2px solid var(--accent);
    }
    .next-link {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 6px;
      color: var(--text);
      text-decoration: none;
    }
    .next-card .go {
      background: var(--accent);
      color: var(--accent-ink);
      min-width: 160px;
      min-height: 70px;
      font-size: 22px;
    }
    .tile.primary {
      background: var(--accent);
      color: var(--accent-ink);
    }
    .t-title {
      font-size: 34px;
      font-weight: 700;
    }
    .t-sub {
      font-size: 18px;
      opacity: 0.8;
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
      name: w?.name ?? 'Séance introuvable',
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
