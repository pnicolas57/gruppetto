import { Injectable, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { compareVersions, tr } from '@gruppetto/core';

/** Plugin natif (android/app/.../ApkInstallerPlugin.java) : télécharge et installe un APK. */
interface ApkInstallerPlugin {
  install(options: { url: string }): Promise<void>;
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<void>;
  addListener(event: 'progress', cb: (e: { percent: number }) => void): Promise<PluginListenerHandle>;
}

const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller');

export const GITHUB_REPO = 'pnicolas57/gruppetto';

export interface ReleaseInfo {
  version: string;
  notes: string;
  apkUrl: string | null;
  sizeMb: number | null;
  publishedAt: string;
}

/** Mise à jour de l'application depuis les GitHub Releases du dépôt. */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  readonly currentVersion = signal('dev');
  readonly latest = signal<ReleaseInfo | null>(null);
  readonly updateAvailable = signal(false);
  readonly checking = signal(false);
  readonly downloading = signal(false);
  readonly progress = signal(0);
  readonly error = signal<string | null>(null);

  async init(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      this.currentVersion.set((await App.getInfo()).version);
    }
    // Vérification discrète au démarrage (sans effet hors réseau).
    void this.check(true);
  }

  async check(silent = false): Promise<void> {
    this.checking.set(true);
    if (!silent) this.error.set(null);
    try {
      const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.status === 404) {
        this.latest.set(null);
        this.updateAvailable.set(false);
        if (!silent) this.error.set(tr('Aucune version publiée pour le moment.'));
        return;
      }
      if (!res.ok) throw new Error(tr('GitHub a répondu {s}', { s: res.status }));
      const json = await res.json();
      const apk = (json.assets as { name: string; browser_download_url: string; size: number }[]).find((a) =>
        a.name.endsWith('.apk'),
      );
      // Les builds sont publiés dans une release « dev » nommée « Gruppetto 0.9.N » :
      // la version se lit dans le nom (repli sur le tag pour les anciennes releases vX.Y.Z).
      const fromName = /(\d+\.\d+\.\d+)/.exec(String(json.name ?? ''));
      const info: ReleaseInfo = {
        version: fromName ? fromName[1] : String(json.tag_name).replace(/^v/, ''),
        notes: json.body ?? '',
        apkUrl: apk?.browser_download_url ?? null,
        sizeMb: apk ? Math.round((apk.size / 1024 / 1024) * 10) / 10 : null,
        publishedAt: json.published_at,
      };
      this.latest.set(info);
      const current = this.currentVersion();
      this.updateAvailable.set(current !== 'dev' && compareVersions(info.version, current) > 0 && !!info.apkUrl);
    } catch (e) {
      if (!silent) this.error.set(tr('Impossible de vérifier les mises à jour (réseau ?) : {e}', { e: String(e) }));
    } finally {
      this.checking.set(false);
    }
  }

  async install(): Promise<void> {
    const url = this.latest()?.apkUrl;
    if (!url || !Capacitor.isNativePlatform()) return;
    this.error.set(null);
    const { allowed } = await ApkInstaller.canInstall();
    if (!allowed) {
      this.error.set(
        tr("Android doit d'abord autoriser Gruppetto à installer des applications. Active l'option dans l'écran qui s'ouvre, reviens ici et relance la mise à jour."),
      );
      await ApkInstaller.openInstallSettings();
      return;
    }
    this.downloading.set(true);
    this.progress.set(0);
    const handle = await ApkInstaller.addListener('progress', (e) => this.progress.set(e.percent));
    try {
      await ApkInstaller.install({ url });
    } catch (e) {
      this.error.set(tr('Échec de la mise à jour : {e}', { e: String(e) }));
    } finally {
      this.downloading.set(false);
      await handle.remove();
    }
  }
}
