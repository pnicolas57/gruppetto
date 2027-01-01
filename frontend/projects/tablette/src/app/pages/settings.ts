import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDate, tr, LANGS, Lang, _t } from '@gruppetto/core';
import { BeepService } from '../services/beep.service';
import { DataService } from '../services/data.service';
import { LogService } from '../services/log.service';
import { DiagnosticsService } from '../services/diagnostics.service';
import { PlayerService } from '../services/player.service';
import { SensorsService } from '../services/sensors.service';
import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { DeviceService } from '../services/device.service';
import { UpdateService } from '../services/update.service';
import { TopBar } from '../shared/top-bar';
import { I18nService } from '../services/i18n.service';

const SOURCE_LABEL: Record<string, string> = {
  manuel: _t('saisie'),
  estimation: _t('estimation'),
  rampe: _t('test rampe'),
  '20min': _t('test 20 min'),
};

/** Plugin natif (AppExitPlugin.java) : ferme l'appli et arrête son processus. */
const AppExit = registerPlugin<{ quit(): Promise<void> }>('AppExit');

/** Attente maximale de la déconnexion des capteurs avant de fermer (le Bluetooth peut rester bloqué). */
const SHUTDOWN_TIMEOUT_MS = 2000;

@Component({
  selector: 'app-settings',
  imports: [TopBar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-top-bar [title]="t('Réglages')" />
    <div class="page cols">
      <div class="grid">
        <section class="panel grid">
          <h2>{{ t('Moi') }}</h2>
          <label class="field">
            {{ t('FTP (W)') }}
            <div class="row">
              <input type="number" inputmode="numeric" [value]="data.ftp()" #ftp min="50" max="600" />
              <button class="btn" (click)="saveFtp(ftp.valueAsNumber)">{{ t('Enregistrer') }}</button>
            </div>
          </label>
          <label class="field">
            {{ t('Poids (kg) — pour les W/kg et la simulation de relief') }}
            <div class="row">
              <input type="number" inputmode="decimal" [value]="data.weightKg() ?? ''" #weight min="30" max="250" />
              <button class="btn" (click)="saveWeight(weight.valueAsNumber)">{{ t('Enregistrer') }}</button>
            </div>
          </label>
          @if (saved()) {
            <p class="notice ok">{{ saved() }}</p>
          }
          <div>
            <div class="muted small">{{ t('Historique de la FTP') }}</div>
            <ul class="ftp-history">
              @for (e of history(); track e.id) {
                <li class="num">{{ day(e.date) }} — <b>{{ e.ftp }} W</b> <span class="muted">({{ t(src(e.source)) }})</span></li>
              }
            </ul>
          </div>
        </section>

        <section class="panel grid">
          <h2>{{ t('Sons') }}</h2>
          <p class="muted">{{ t('Un bip court à chaque seconde des 5 dernières secondes d’un intervalle, puis un bip long au changement. Le son suit le volume de la tablette.') }}</p>
          <div class="row sound">
            <button class="btn" [class.primary]="data.beeps()" [attr.aria-pressed]="data.beeps()" (click)="toggleBeeps()">
              {{ data.beeps() ? t('Bips activés') : t('Bips désactivés') }}
            </button>
            <button class="btn ghost" (click)="testBeeps()">{{ t('Essayer') }}</button>
          </div>
        </section>

        <section class="panel grid">
          <h2>{{ t('Langue') }}</h2>
          <div class="langs" role="group" [attr.aria-label]="t('Langue')">
            @for (l of langs; track l.id) {
              <button class="btn" [class.primary]="i18n.lang() === l.id" [attr.aria-pressed]="i18n.lang() === l.id" [attr.lang]="l.id" (click)="changeLang(l.id)">
                {{ l.label }}
              </button>
            }
          </div>
          @if (langMessage(); as m) {
            <p class="muted">{{ m }}</p>
          }
        </section>

        <section class="panel grid">
          <h2>{{ t('Apparence') }}</h2>
          <div class="themes">
            @for (th of themes(); track th.id) {
              <button class="theme" [class.on]="data.theme() === th.id" (click)="data.setTheme(th.id)" [attr.aria-pressed]="data.theme() === th.id">
                <span class="swatch" aria-hidden="true">
                  @for (c of th.swatches; track $index) {
                    <i [style.background]="c" [style.border-radius]="th.corner"></i>
                  }
                </span>
                <b>{{ t(th.label) }}</b>
                <span class="muted">{{ t(th.description) }}</span>
                @if (th.custom) {
                  <span class="tag">{{ t('Perso') }}</span>
                }
              </button>
            }
          </div>
          <div class="row theme-actions">
            <a class="btn primary" routerLink="/theme-ia">{{ t('Créer un thème avec une IA') }} <span class="tag">Pro</span></a>
            <button class="btn" (click)="copyTheme()">{{ themeCopied() ? t('Copié !') : t('Copier le JSON du thème') }}</button>
            <button class="btn" (click)="shareTheme()">{{ t('Partager le fichier du thème') }}</button>
            @if (currentCustom()) {
              <button class="btn danger" (click)="deleteTheme()">{{ confirmDelete() ? t('Toucher encore pour supprimer') : t('Supprimer ce thème') }}</button>
            }
          </div>
          <p class="muted">{{ t('Le JSON d’un thème sert de point de départ : donne-le à l’IA avec le prompt pour le modifier.') }}</p>
        </section>

        <section class="panel grid">
          <h2>{{ t('Capteurs') }}</h2>
          <a class="btn" routerLink="/capteurs">{{ t('Gérer le home trainer et la ceinture cardio') }}</a>
        </section>

        <section class="panel grid">
          <h2>{{ t('Contexte pour Claude') }}</h2>
          <p class="muted small">
            {{ t('Ajouté à la fin du résumé « Copier pour Claude » : ta forme, tes objectifs, tes contraintes…') }}
          </p>
          <textarea rows="3" #ctx [value]="data.claudeContext()"
            [placeholder]="t('Ex. : je reprends le vélo après une longue pause, objectif 3 séances par semaine.')"></textarea>
          <button class="btn" (click)="saveContext(ctx.value)">{{ t('Enregistrer') }}</button>
          @if (contextSaved()) {
            <p class="notice ok">{{ t('Contexte enregistré.') }}</p>
          }
        </section>
      </div>

      <div class="grid">
        <section class="panel grid">
          <h2>{{ t('Application') }}</h2>
          <div class="row">
            <span>{{ t('Version installée :') }} <b class="num">{{ update.currentVersion() }}</b></span>
            <span class="spacer"></span>
            <button class="btn" (click)="update.check()" [disabled]="update.checking()">
              {{ update.checking() ? t('Recherche…') : t('Rechercher une mise à jour') }}
            </button>
          </div>
          @if (update.latest(); as l) {
            @if (update.updateAvailable()) {
              <div class="notice ok">
                <b>{{ t('Version {a} disponible', { a: l.version }) }}</b>
                @if (l.sizeMb) {
                  <span> {{ t('({a} Mo)', { a: l.sizeMb }) }}</span>
                }
                @if (l.notes) {
                  <pre class="notes">{{ l.notes }}</pre>
                }
              </div>
              @if (update.downloading()) {
                <div class="progress"><i [style.width.%]="update.progress()"></i></div>
                <div class="muted num">{{ t('Téléchargement… {a} %', { a: update.progress() }) }}</div>
              } @else {
                <button class="btn primary" (click)="update.install()">{{ t('Installer la version {a}', { a: l.version }) }}</button>
              }
            } @else {
              <p class="muted">{{ t('Tu as la dernière version ({a}).', { a: l.version }) }}</p>
            }
          }
          @if (update.error(); as err) {
            <p class="notice error">{{ err }}</p>
          }
        </section>

        <section class="panel grid">
          <h2>{{ t('Signaler un problème') }}</h2>
          <p class="muted small">
            {{ t("Décris ce qui s'est passé, puis envoie le rapport (il contient la version, l'appareil, l'état des capteurs et les derniers événements, mais aucune séance).") }}
          </p>
          <textarea rows="3" #problem [placeholder]="t('Ex. : le home trainer s\\'est déconnecté au milieu de la séance Paliers.')"></textarea>
          <div class="row wrap-row">
            <button class="btn" (click)="copyReport(problem.value)">{{ reportCopied() ? t('Rapport copié !') : t('Copier le rapport') }}</button>
            <button class="btn ghost" (click)="shareReport(problem.value)">{{ t('Partager…') }}</button>
          </div>
        </section>

        <section class="panel grid">
          <h2>{{ t('Sauvegarde') }}</h2>
          <p class="muted small">
            {{ t('En attendant le serveur, exporte régulièrement tes données dans un fichier (Drive, mail…). Tu pourras les restaurer sur cette tablette ou une autre.') }}
          </p>
          <div class="row">
            <button class="btn" (click)="backup()">{{ t('Exporter mes données') }}</button>
            <button class="btn ghost" (click)="restore()">
              {{ confirmRestore() ? t('Toucher encore : tout sera remplacé') : t('Restaurer un fichier') }}
            </button>
          </div>
          @if (backupMessage(); as m) {
            <p class="notice" [class.error]="m.error" [class.ok]="!m.error">{{ m.text }}</p>
          }
        </section>

        <section class="panel grid">
          <h2>{{ t("Quitter l'application") }}</h2>
          <p class="muted small">
            {{ t('Déconnecte le home trainer et la ceinture, puis ferme Gruppetto (rien ne continue en arrière-plan).') }}
          </p>
          @if (quitMessage(); as m) {
            <p class="notice error">{{ m }}</p>
          }
          <button class="btn danger" (click)="quit()" [disabled]="quitting()">
            {{ quitting() ? t('Fermeture…') : confirmQuit() ? t('Toucher encore pour quitter') : t('Quitter Gruppetto') }}
          </button>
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
      font-size: 26px;
    }
    .langs {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .langs .btn {
      flex: 1 1 160px;
    }
    .sound {
      flex-wrap: wrap;
    }
    .theme-actions {
      flex-wrap: wrap;
    }
    .theme-actions .tag {
      font-size: 13px;
    }
    .themes {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .theme {
      appearance: none;
      font: inherit;
      text-align: left;
      display: grid;
      gap: 8px;
      align-content: start;
      padding: 14px;
      min-height: 44px;
      background: transparent;
      color: var(--text);
      border: 2px solid var(--line);
      cursor: pointer;
    }
    .theme.on {
      border: 4px solid var(--highlight);
      padding: 12px;
    }
    .theme b {
      overflow-wrap: anywhere;
      hyphens: auto;
      font-size: 20px;
    }
    .theme .muted {
      font-size: 15px;
      line-height: 1.35;
    }
    .swatch {
      display: flex;
      height: 34px;
    }
    .swatch {
      gap: 4px;
    }
    .swatch i {
      flex: 1;
      outline: 1px solid rgba(127, 127, 127, 0.5);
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
      border-radius: var(--radius);
      overflow: hidden;
    }
    .progress i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
    @media (max-width: 700px) {
      .cols {
        grid-template-columns: 1fr;
        gap: 14px;
      }
      .row {
        flex-wrap: wrap;
      }
      input {
        max-width: none;
        flex: 1;
      }
    }
    .wrap-row {
      flex-wrap: wrap;
    }
  `,
})
export class SettingsPage {
  readonly i18n = inject(I18nService);
  readonly t = this.i18n.t;
  readonly data = inject(DataService);
  private readonly beep = inject(BeepService);
  readonly themes = computed(() => this.data.themes());
  readonly themeCopied = signal(false);
  readonly confirmDelete = signal(false);
  readonly currentCustom = computed(() => this.data.themes().find((th) => th.id === this.data.theme() && th.custom) ?? null);
  private readonly currentThemeDoc = computed(() => (this.data.themes().find((th) => th.id === this.data.theme()) ?? this.data.themes()[0]).doc);
  readonly langs = LANGS;
  readonly langMessage = signal<string | null>(null);
  readonly update = inject(UpdateService);
  private readonly device = inject(DeviceService);
  private readonly diagnostics = inject(DiagnosticsService);
  private readonly player = inject(PlayerService);
  private readonly sensors = inject(SensorsService);
  private readonly log = inject(LogService);
  readonly confirmQuit = signal(false);
  readonly quitMessage = signal<string | null>(null);
  readonly quitting = signal(false);

  /** Change la langue puis recharge l'appli : tous les textes (calculés ou non) repartent dans la nouvelle langue. */
  async changeLang(lang: Lang): Promise<void> {
    if (lang === this.i18n.lang()) return;
    if (this.player.active) {
      this.langMessage.set(tr('Une séance est en cours : termine-la avant de changer de langue.'));
      return;
    }
    await this.data.setLang(lang);
    location.reload();
  }

  async toggleBeeps(): Promise<void> {
    await this.data.setBeeps(!this.data.beeps());
  }

  /** Fait entendre le décompte : cinq bips courts puis le bip long. */
  testBeeps(): void {
    this.beep.unlock();
    for (let i = 0; i < 5; i++) setTimeout(() => this.beep.play('short'), i * 1000);
    setTimeout(() => this.beep.play('long'), 5000);
  }

  async copyTheme(): Promise<void> {
    await this.device.copy(JSON.stringify(this.currentThemeDoc(), null, 2));
    this.themeCopied.set(true);
    setTimeout(() => this.themeCopied.set(false), 2500);
  }

  async shareTheme(): Promise<void> {
    const doc = this.currentThemeDoc();
    const slug = doc.name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'theme';
    await this.device.shareJson(`gruppetto-theme-${slug}.json`, JSON.stringify(doc, null, 2), doc.name);
  }

  async deleteTheme(): Promise<void> {
    const th = this.currentCustom();
    if (!th) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      setTimeout(() => this.confirmDelete.set(false), 4000);
      return;
    }
    this.confirmDelete.set(false);
    await this.data.deleteCustomTheme(th.id);
  }

  async quit(): Promise<void> {
    this.quitMessage.set(null);
    if (this.player.active) {
      this.quitMessage.set(tr("Une séance est en cours : termine-la avant de quitter l'application."));
      return;
    }
    if (!this.device.native) {
      this.quitMessage.set(tr("Dans un navigateur, il suffit de fermer l'onglet."));
      return;
    }
    if (!this.confirmQuit()) {
      this.confirmQuit.set(true);
      setTimeout(() => this.confirmQuit.set(false), 3000);
      return;
    }
    this.quitting.set(true);
    this.log.info('Fermeture demandée');
    // Les capteurs sont déconnectés proprement si possible, sans jamais bloquer la fermeture :
    // un home trainer absent peut occuper le Bluetooth plusieurs secondes (tentatives de reconnexion).
    await Promise.race([
      this.sensors.shutdown().catch((e) => this.log.warn(`Déconnexion des capteurs incomplète : ${String(e)}`)),
      new Promise((resolve) => setTimeout(resolve, SHUTDOWN_TIMEOUT_MS)),
    ]);
    try {
      await AppExit.quit();
    } catch {
      // Ancienne version de l'appli native sans le plugin : fermeture standard de Capacitor.
      await App.exitApp();
    }
  }
  readonly contextSaved = signal(false);
  readonly reportCopied = signal(false);

  async saveContext(text: string): Promise<void> {
    await this.data.setClaudeContext(text);
    this.contextSaved.set(true);
    setTimeout(() => this.contextSaved.set(false), 2500);
  }

  async copyReport(description: string): Promise<void> {
    await this.device.copy(await this.diagnostics.buildReport(description));
    this.reportCopied.set(true);
    setTimeout(() => this.reportCopied.set(false), 2500);
  }

  async shareReport(description: string): Promise<void> {
    const report = await this.diagnostics.buildReport(description);
    if (!(await this.device.shareText('Rapport Gruppetto', report))) await this.copyReport(description);
  }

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
    if (!Number.isFinite(v) || v < 50 || v > 600) return this.flash(tr('FTP invalide (entre 50 et 600 W).'));
    await this.data.setFtp(v, 'manuel');
    this.flash(tr('FTP enregistrée : {w} W. Les zones et les séances sont recalculées.', { w: Math.round(v) }));
  }

  async saveWeight(v: number): Promise<void> {
    if (!Number.isFinite(v) || v < 30 || v > 250) return this.flash(tr('Poids invalide.'));
    await this.data.setWeight(Math.round(v * 10) / 10);
    this.flash(tr('Poids enregistré.'));
  }

  async backup(): Promise<void> {
    try {
      const data = await this.data.exportBackup();
      const name = `gruppetto-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
      await this.device.shareJson(name, JSON.stringify(data));
      this.backupMessage.set({ text: tr('{n} séance(s) exportée(s).', { n: data.sessions.length }), error: false });
    } catch (e) {
      this.backupMessage.set({ text: tr('Export impossible : {e}', { e: String(e) }), error: true });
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
      this.backupMessage.set({ text: tr('Restauration terminée : {n} séance(s).', { n }), error: false });
    } catch (e) {
      this.backupMessage.set({ text: tr('Restauration impossible : {e}', { e: String(e) }), error: true });
    }
  }
}
