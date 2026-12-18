import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDate } from '@gruppetto/core';
import { DataService } from '../services/data.service';
import { DeviceService } from '../services/device.service';
import { UpdateService } from '../services/update.service';
import { TopBar } from '../shared/top-bar';

const SOURCE_LABEL: Record<string, string> = {
  manuel: 'saisie',
  estimation: 'estimation',
  rampe: 'test rampe',
  '20min': 'test 20 min',
};

@Component({
  selector: 'app-settings',
  imports: [TopBar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar title="Réglages" />
    <div class="page cols">
      <div class="grid">
        <section class="panel grid">
          <h2>Moi</h2>
          <label class="field">
            FTP (W)
            <div class="row">
              <input type="number" inputmode="numeric" [value]="data.ftp()" #ftp min="50" max="600" />
              <button class="btn" (click)="saveFtp(ftp.valueAsNumber)">Enregistrer</button>
            </div>
          </label>
          <label class="field">
            Poids (kg) — pour les W/kg et la simulation de relief
            <div class="row">
              <input type="number" inputmode="decimal" [value]="data.weightKg() ?? ''" #weight min="30" max="250" />
              <button class="btn" (click)="saveWeight(weight.valueAsNumber)">Enregistrer</button>
            </div>
          </label>
          @if (saved()) {
            <p class="notice ok">{{ saved() }}</p>
          }
          <div>
            <div class="muted small">Historique de la FTP</div>
            <ul class="ftp-history">
              @for (e of history(); track e.id) {
                <li class="num">{{ day(e.date) }} — <b>{{ e.ftp }} W</b> <span class="muted">({{ src(e.source) }})</span></li>
              }
            </ul>
          </div>
        </section>

        <section class="panel grid">
          <h2>Capteurs</h2>
          <a class="btn" routerLink="/capteurs">Gérer le Kickr et la ceinture cardio</a>
        </section>
      </div>

      <div class="grid">
        <section class="panel grid">
          <h2>Application</h2>
          <div class="row">
            <span>Version installée : <b class="num">{{ update.currentVersion() }}</b></span>
            <span class="spacer"></span>
            <button class="btn" (click)="update.check()" [disabled]="update.checking()">
              {{ update.checking() ? 'Recherche…' : 'Rechercher une mise à jour' }}
            </button>
          </div>
          @if (update.latest(); as l) {
            @if (update.updateAvailable()) {
              <div class="notice ok">
                <b>Version {{ l.version }} disponible</b>
                @if (l.sizeMb) {
                  <span> ({{ l.sizeMb }} Mo)</span>
                }
                @if (l.notes) {
                  <pre class="notes">{{ l.notes }}</pre>
                }
              </div>
              @if (update.downloading()) {
                <div class="progress"><i [style.width.%]="update.progress()"></i></div>
                <div class="muted num">Téléchargement… {{ update.progress() }} %</div>
              } @else {
                <button class="btn primary" (click)="update.install()">Installer la version {{ l.version }}</button>
              }
            } @else {
              <p class="muted">Tu as la dernière version ({{ l.version }}).</p>
            }
          }
          @if (update.error(); as err) {
            <p class="notice error">{{ err }}</p>
          }
        </section>

        <section class="panel grid">
          <h2>Sauvegarde</h2>
          <p class="muted small">
            En attendant le serveur, exporte régulièrement tes données dans un fichier (Drive, mail…). Tu pourras
            les restaurer sur cette tablette ou une autre.
          </p>
          <div class="row">
            <button class="btn" (click)="backup()">Exporter mes données</button>
            <button class="btn ghost" (click)="restore()">
              {{ confirmRestore() ? 'Toucher encore : tout sera remplacé' : 'Restaurer un fichier' }}
            </button>
          </div>
          @if (backupMessage(); as m) {
            <p class="notice" [class.error]="m.error" [class.ok]="!m.error">{{ m.text }}</p>
          }
        </section>
      </div>
    </div>
  `,
  styles: `
    .cols {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      align-items: start;
    }
    h2 {
      font-size: 22px;
    }
    .small {
      font-size: 16px;
      line-height: 1.4;
    }
    input {
      max-width: 200px;
    }
    .ftp-history {
      margin: 6px 0 0;
      padding-left: 20px;
      font-size: 16px;
      line-height: 1.6;
      max-height: 160px;
      overflow: auto;
    }
    .notes {
      white-space: pre-wrap;
      font-family: inherit;
      font-size: 15px;
      margin: 8px 0 0;
    }
    .progress {
      height: 14px;
      background: var(--panel-2);
      border-radius: 7px;
      overflow: hidden;
    }
    .progress i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
  `,
})
export class SettingsPage {
  readonly data = inject(DataService);
  readonly update = inject(UpdateService);
  private readonly device = inject(DeviceService);

  readonly saved = signal<string | null>(null);
  readonly confirmRestore = signal(false);
  readonly backupMessage = signal<{ text: string; error: boolean } | null>(null);
  readonly history = () => [...this.data.ftpHistory()].reverse();
  readonly day = formatDate;
  readonly src = (s: string) => SOURCE_LABEL[s] ?? s;

  private flash(msg: string): void {
    this.saved.set(msg);
    setTimeout(() => this.saved.set(null), 2500);
  }

  async saveFtp(v: number): Promise<void> {
    if (!Number.isFinite(v) || v < 50 || v > 600) return this.flash('FTP invalide (entre 50 et 600 W).');
    await this.data.setFtp(v, 'manuel');
    this.flash(`FTP enregistrée : ${Math.round(v)} W. Les zones et les séances sont recalculées.`);
  }

  async saveWeight(v: number): Promise<void> {
    if (!Number.isFinite(v) || v < 30 || v > 250) return this.flash('Poids invalide.');
    await this.data.setWeight(Math.round(v * 10) / 10);
    this.flash('Poids enregistré.');
  }

  async backup(): Promise<void> {
    try {
      const data = await this.data.exportBackup();
      const name = `gruppetto-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
      await this.device.shareJson(name, JSON.stringify(data));
      this.backupMessage.set({ text: `${data.sessions.length} séance(s) exportée(s).`, error: false });
    } catch (e) {
      this.backupMessage.set({ text: `Export impossible : ${String(e)}`, error: true });
    }
  }

  async restore(): Promise<void> {
    if (!this.confirmRestore()) {
      this.confirmRestore.set(true);
      setTimeout(() => this.confirmRestore.set(false), 4000);
      return;
    }
    this.confirmRestore.set(false);
    const content = await this.device.pickJson();
    if (!content) return;
    try {
      const n = await this.data.importBackup(JSON.parse(content));
      this.backupMessage.set({ text: `Restauration terminée : ${n} séance(s).`, error: false });
    } catch (e) {
      this.backupMessage.set({ text: `Restauration impossible : ${String(e)}`, error: true });
    }
  }
}
