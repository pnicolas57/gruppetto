import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { formatDateTime } from '@gruppetto/core';
import { DataService } from './data.service';
import { LinkState } from './sensors.service';
import { LogService } from './log.service';
import { SensorsService } from './sensors.service';
import { UpdateService } from './update.service';

const STATE: Record<LinkState, string> = {
  absent: 'non associé',
  deconnecte: 'déconnecté',
  connexion: 'connexion en cours',
  connecte: 'connecté',
};

/** Heure locale hh:mm:ss d'un horodatage ISO. */
const localTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR');

/** Rapport texte à envoyer quand quelque chose ne marche pas. Aucune donnée n'est envoyée automatiquement. */
@Injectable({ providedIn: 'root' })
export class DiagnosticsService {
  private readonly data = inject(DataService);
  private readonly sensors = inject(SensorsService);
  private readonly update = inject(UpdateService);
  private readonly log = inject(LogService);

  async buildReport(description: string): Promise<string> {
    const lines: string[] = [];
    const now = new Date().toISOString();
    lines.push(`Rapport Gruppetto — ${formatDateTime(now)}`);
    lines.push('');
    lines.push('Problème décrit :');
    lines.push(description.trim() || '(non décrit)');
    lines.push('');
    lines.push('Appli');
    lines.push(`- Version : ${this.update.currentVersion()} (${Capacitor.getPlatform()})`);
    lines.push(`- Dernière version publiée : ${this.update.latest()?.version ?? 'inconnue'}`);
    lines.push(`- Appareil : ${navigator.userAgent}`);
    lines.push(
      `- Écran : ${window.innerWidth}×${window.innerHeight} px (densité ${window.devicePixelRatio}), ${
        window.innerWidth > window.innerHeight ? 'paysage' : 'portrait'
      }`,
    );
    lines.push('');
    lines.push('Capteurs');
    lines.push(
      `- Home trainer : ${this.data.trainer()?.name ?? 'non associé'} — ${STATE[this.sensors.trainerState()]}, pilotage ${
        this.sensors.controlGranted() ? 'accepté' : 'non accepté'
      }`,
    );
    lines.push(`- Ceinture cardio : ${this.data.heartRate()?.name ?? 'non associée'} — ${STATE[this.sensors.hrState()]}`);
    lines.push(
      `- Valeurs actuelles : ${this.sensors.power3s() ?? '—'} W, ${this.sensors.cadence() ?? '—'} rpm, ${
        this.sensors.heartRate() ?? '—'
      } bpm`,
    );
    if (this.sensors.lastError()) lines.push(`- Dernière erreur : ${this.sensors.lastError()}`);
    lines.push('');
    lines.push('Données');
    lines.push(`- FTP : ${this.data.ftp()} W${this.data.ftpIsEstimate() ? ' (estimée)' : ''}`);
    lines.push(`- Séances enregistrées : ${await this.data.sessionCount()}`);
    lines.push('');
    lines.push('Journal (événements récents)');
    const entries = this.log.recent();
    if (!entries.length) lines.push('- (vide)');
    for (const e of entries) {
      lines.push(`${localTime(e.at)} ${e.level.toUpperCase()} ${e.message}`);
    }
    return lines.join('\n');
  }
}
