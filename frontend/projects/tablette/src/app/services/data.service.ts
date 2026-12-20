import { Injectable, computed, signal } from '@angular/core';
import {
  CustomWorkoutDoc,
  FtpEntry,
  WORKOUTS,
  Workout,
  customToWorkout,
  Session,
  SessionPoint,
  computeFtpTest,
  estimateStartingFtp,
  findWorkout,
  summarize,
} from '@gruppetto/core';
import { BackupData, StorageBackend, createStorage, newId } from './storage';

export type DurationFilter = 'toutes' | 'courte' | 'moyenne' | 'longue' | 'tres-longue';
export type WorkoutSort = 'difficulte' | 'duree' | 'nom';
export type OriginFilter = 'toutes' | 'app' | 'perso';

/** Filtres et tri de l'écran Séances (mémorisés). */
export interface WorkoutFilters {
  /** Niveaux affichés ; vide = tous. */
  levels: number[];
  duration: DurationFilter;
  sort: WorkoutSort;
  origin: OriginFilter;
}

export const DEFAULT_WORKOUT_FILTERS: WorkoutFilters = {
  levels: [],
  duration: 'toutes',
  sort: 'difficulte',
  origin: 'toutes',
};

export interface SavedDevice {
  id: string;
  name: string;
}

/**
 * Données de l'application : réglages, historique de FTP et séances.
 * Point d'entrée unique vers le stockage local.
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  private storage: StorageBackend = createStorage();

  readonly ftp = signal(120);
  readonly weightKg = signal<number | null>(null);
  readonly ftpHistory = signal<FtpEntry[]>([]);
  readonly trainer = signal<SavedDevice | null>(null);
  readonly heartRate = signal<SavedDevice | null>(null);
  readonly freeRideWatts = signal(80);
  /** Premier lancement guidé terminé. */
  readonly onboarded = signal(false);
  /** Contexte personnel ajouté à l'export pour Claude (objectifs, forme…). */
  readonly claudeContext = signal('');
  readonly workoutFilters = signal<WorkoutFilters>(DEFAULT_WORKOUT_FILTERS);
  /** Séances perso (format de l'éditeur). */
  readonly customDocs = signal<CustomWorkoutDoc[]>([]);
  /** Séances perso jouables, notées automatiquement. */
  readonly customWorkouts = computed<Workout[]>(() => this.customDocs().map(customToWorkout));
  /** Séances livrées puis séances perso. */
  readonly allWorkouts = computed<Workout[]>(() => [...WORKOUTS, ...this.customWorkouts()]);
  readonly ftpIsEstimate = computed(() => {
    const h = this.ftpHistory();
    return h.length === 0 || h[h.length - 1].source === 'estimation';
  });
  readonly ready = signal(false);
  /** Message affiché à l'accueil après la récupération d'une séance interrompue. */
  readonly recoveredSession = signal<string | null>(null);

  async init(): Promise<void> {
    await this.storage.init();
    await this.loadSettings();
    await this.loadCustomWorkouts();
    await this.recoverInterrupted();
    this.ready.set(true);
  }

  private async loadSettings(): Promise<void> {
    const s = await this.storage.getSettings();
    const weight = s['weightKg'] ? Number(s['weightKg']) : null;
    this.weightKg.set(weight);
    this.trainer.set(s['trainer'] ? JSON.parse(s['trainer']) : null);
    this.heartRate.set(s['heartRate'] ? JSON.parse(s['heartRate']) : null);
    if (s['freeRideWatts']) this.freeRideWatts.set(Number(s['freeRideWatts']));
    this.claudeContext.set(s['claudeContext'] ?? '');
    try {
      this.workoutFilters.set({ ...DEFAULT_WORKOUT_FILTERS, ...JSON.parse(s['workoutFilters'] ?? '{}') });
    } catch {
      this.workoutFilters.set(DEFAULT_WORKOUT_FILTERS);
    }
    const history = await this.storage.listFtp();
    await this.migrateExistingInstall(s, history);
    if (history.length === 0) {
      const entry: FtpEntry = {
        id: newId(),
        date: new Date().toISOString(),
        ftp: estimateStartingFtp(weight),
        source: 'estimation',
      };
      await this.storage.addFtp(entry);
      history.push(entry);
    }
    this.ftpHistory.set(history);
    this.ftp.set(history[history.length - 1].ftp);
  }

  /**
   * Installations antérieures au premier lancement guidé : on ne le réaffiche pas,
   * et on reprend le contexte qui était écrit en dur dans l'export pour Claude.
   */
  private async migrateExistingInstall(s: Record<string, string>, history: FtpEntry[]): Promise<void> {
    if (s['onboarded'] === '1') {
      this.onboarded.set(true);
      return;
    }
    const sessions = await this.storage.listSessions();
    const existing = !!s['trainer'] || sessions.length > 0 || history.some((e) => e.source !== 'estimation');
    if (!existing) return;
    await this.storage.setSetting('onboarded', '1');
    this.onboarded.set(true);
    if (s['claudeContext'] === undefined) {
      await this.setClaudeContext(
        'je reprends le vélo sur home trainer (Wahoo Kickr Core), je suis hors de forme et en surpoids, je veux progresser sans me décourager.',
      );
    }
  }

  async completeOnboarding(): Promise<void> {
    await this.storage.setSetting('onboarded', '1');
    this.onboarded.set(true);
  }

  async setClaudeContext(text: string): Promise<void> {
    const value = text.trim().slice(0, 1000);
    await this.storage.setSetting('claudeContext', value);
    this.claudeContext.set(value);
  }

  // --- Séances perso ---

  private async loadCustomWorkouts(): Promise<void> {
    this.customDocs.set(await this.storage.listCustomWorkouts());
  }

  getCustomDoc(id: string): CustomWorkoutDoc | undefined {
    return this.customDocs().find((d) => d.id === id);
  }

  /** Séance livrée ou perso, par identifiant. */
  findAnyWorkout(id: string): Workout | undefined {
    return findWorkout(id) ?? this.customWorkouts().find((w) => w.id === id);
  }

  async saveCustomWorkout(doc: CustomWorkoutDoc): Promise<void> {
    const saved = { ...doc, updatedAt: new Date().toISOString() };
    await this.storage.saveCustomWorkout(saved);
    this.customDocs.update((list) => [saved, ...list.filter((d) => d.id !== saved.id)]);
  }

  async deleteCustomWorkout(id: string): Promise<void> {
    await this.storage.deleteCustomWorkout(id);
    this.customDocs.update((list) => list.filter((d) => d.id !== id));
  }

  async setWorkoutFilters(f: WorkoutFilters): Promise<void> {
    this.workoutFilters.set(f);
    await this.storage.setSetting('workoutFilters', JSON.stringify(f));
  }

  async sessionCount(): Promise<number> {
    return (await this.listDoneSessions()).length;
  }

  async setFtp(ftp: number, source: FtpEntry['source']): Promise<void> {
    const entry: FtpEntry = { id: newId(), date: new Date().toISOString(), ftp: Math.round(ftp), source };
    await this.storage.addFtp(entry);
    this.ftpHistory.update((h) => [...h, entry]);
    this.ftp.set(entry.ftp);
  }

  async setWeight(kg: number | null): Promise<void> {
    await this.storage.setSetting('weightKg', kg ? String(kg) : '');
    this.weightKg.set(kg);
    // Tant qu'aucune FTP n'a été mesurée ou saisie, on recalcule l'estimation.
    if (this.ftpIsEstimate()) await this.setFtp(estimateStartingFtp(kg), 'estimation');
  }

  async setDevice(kind: 'trainer' | 'heartRate', device: SavedDevice | null): Promise<void> {
    await this.storage.setSetting(kind, device ? JSON.stringify(device) : '');
    (kind === 'trainer' ? this.trainer : this.heartRate).set(device);
  }

  async setFreeRideWatts(w: number): Promise<void> {
    this.freeRideWatts.set(w);
    await this.storage.setSetting('freeRideWatts', String(w));
  }

  // --- Séances ---

  saveSession(s: Session): Promise<void> {
    return this.storage.saveSession(s);
  }

  appendPoints(id: string, points: SessionPoint[]): Promise<void> {
    return this.storage.appendPoints(id, points);
  }

  getPoints(id: string): Promise<SessionPoint[]> {
    return this.storage.getPoints(id);
  }

  getSession(id: string): Promise<Session | null> {
    return this.storage.getSession(id);
  }

  async listDoneSessions(): Promise<Session[]> {
    return (await this.storage.listSessions()).filter((s) => s.status === 'done');
  }

  deleteSession(id: string): Promise<void> {
    return this.storage.deleteSession(id);
  }

  /** Calcule le résumé et le résultat de test d'une séance à partir de ses points. */
  async finalize(session: Session): Promise<Session> {
    const points = await this.storage.getPoints(session.id);
    const workout = findWorkout(session.workoutId);
    const done: Session = {
      ...session,
      status: 'done',
      endedAt: session.endedAt ?? new Date().toISOString(),
      summary: summarize(points, session.ftp),
      testResult: workout ? computeFtpTest(workout, points) : null,
    };
    await this.storage.saveSession(done);
    return done;
  }

  /** Une séance restée « en cours » (plantage, redémarrage) est clôturée avec ses points. */
  private async recoverInterrupted(): Promise<void> {
    const sessions = await this.storage.listSessions();
    for (const s of sessions.filter((x) => x.status === 'in_progress')) {
      const points = await this.storage.getPoints(s.id);
      if (points.length < 30) {
        await this.storage.deleteSession(s.id);
        continue;
      }
      const done = await this.finalize(s);
      this.recoveredSession.set(done.id);
    }
  }

  /** Séances terminées des 7 jours précédant une date. */
  async previousWeek(beforeIso: string): Promise<Session[]> {
    const end = new Date(beforeIso).getTime();
    const start = end - 7 * 24 * 3600 * 1000;
    return (await this.listDoneSessions()).filter((s) => {
      const t = new Date(s.startedAt).getTime();
      return t >= start && t < end;
    });
  }

  /** FTP en vigueur à une date donnée. */
  ftpAt(iso: string): number | null {
    const t = new Date(iso).getTime();
    const before = this.ftpHistory().filter((e) => new Date(e.date).getTime() <= t);
    return before.length ? before[before.length - 1].ftp : null;
  }

  // --- Sauvegarde ---

  async exportBackup(): Promise<BackupData> {
    const sessions = await this.storage.listSessions();
    return {
      app: 'gruppetto',
      format: 1,
      exportedAt: new Date().toISOString(),
      settings: await this.storage.getSettings(),
      ftpHistory: await this.storage.listFtp(),
      sessions: await Promise.all(
        sessions.map(async (session) => ({ session, points: await this.storage.getPoints(session.id) })),
      ),
      customWorkouts: await this.storage.listCustomWorkouts(),
    };
  }

  async importBackup(data: BackupData): Promise<number> {
    if (data?.app !== 'gruppetto' || data.format !== 1) throw new Error("Ce fichier n'est pas une sauvegarde Gruppetto.");
    await this.storage.clearAll();
    for (const [k, v] of Object.entries(data.settings)) await this.storage.setSetting(k, v);
    for (const e of data.ftpHistory) await this.storage.addFtp(e);
    for (const { session, points } of data.sessions) {
      await this.storage.saveSession(session);
      for (let i = 0; i < points.length; i += 500) await this.storage.appendPoints(session.id, points.slice(i, i + 500));
    }
    for (const doc of data.customWorkouts ?? []) await this.storage.saveCustomWorkout(doc);
    await this.loadSettings();
    await this.loadCustomWorkouts();
    return data.sessions.length;
  }
}
