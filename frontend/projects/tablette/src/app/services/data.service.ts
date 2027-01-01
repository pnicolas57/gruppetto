import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Course,
  Lang,
  CustomCourseDoc,
  CustomProgramDoc,
  customToCourse,
  findCourse,
  PROGRAMS,
  Program,
  ProgramProgress,
  SlotRef,
  SlotState,
  countsAsDone,
  customToProgram,
  setSlot,
  workoutDuration,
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
  summarize, _t, tr, BUILTIN_THEMES, ResolvedTheme, ThemeDoc, resolveTheme, themeAttrs, themeVars, validateTheme } from '@gruppetto/core';
import { I18nService } from './i18n.service';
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
/** Identifiant de thème : un des six thèmes livrés, ou « theme-… » pour un thème importé. */
export type AppTheme = string;

/** Thème importé (fonction Pro), conservé dans les réglages (`customThemes`) et donc dans la sauvegarde. */
export interface CustomTheme {
  id: string;
  doc: ThemeDoc;
  importedAt: string;
}

export interface ThemeInfo {
  id: AppTheme;
  label: string;
  description: string;
  /** Trois couleurs pour l'aperçu dans les réglages : fond, panneau, accent. */
  swatches: [string, string, string];
  /** Forme des coins, montrée dans l'aperçu. */
  corner: string;
  /** Thème importé (supprimable). */
  custom: boolean;
  doc: ThemeDoc;
}

/** Thèmes importés relus depuis les réglages (les entrées devenues invalides sont écartées). */
function parseCustomThemes(raw: string | undefined): CustomTheme[] {
  try {
    const list = JSON.parse(raw ?? '[]') as CustomTheme[];
    return Array.isArray(list)
      ? list.flatMap((c) => {
          const check = validateTheme(c?.doc);
          return check.doc && typeof c.id === 'string' ? [{ ...c, doc: check.doc }] : [];
        })
      : [];
  } catch {
    return [];
  }
}

/** Coins de l'aperçu dans les réglages, d'après l'arrondi des panneaux. */
function previewCorner(radius: number): string {
  return radius >= 30 ? '999px' : radius >= 20 ? '18px' : radius >= 10 ? '8px' : '0';
}

function themeInfo(id: string, doc: ThemeDoc, custom: boolean): ThemeInfo {
  const r = resolveTheme(doc);
  return { id, label: doc.name, description: doc.description ?? '', swatches: r.swatches, corner: previewCorner(r.shape.radius), custom, doc };
}

/** Les six thèmes livrés (nom et description traduits à l'affichage). */
export const THEMES: readonly ThemeInfo[] = BUILTIN_THEMES.map((b) => themeInfo(b.id, b.doc, false));

// Textes des thèmes livrés, pour les traductions.
_t('Borne');
_t("Sombre, comme l'asphalte et les panneaux de col. Coins droits.");
_t('Road book');
_t('Clair, papier, encre et filets. Le plus contrasté.');
_t('Galet');
_t('Sombre et tout en rondeurs : cadran de pente, boutons arrondis.');
_t('Vélodrome');
_t('Clair, bois de piste et ovales cernés des lignes bleue, noire et rouge.');
_t('Dossard');
_t("Bleu marine, gros chiffres sur des dossards à coins coupés et trous d'épingle.");
_t('Topo');
_t("Clair, couleurs de carte de randonnée, angles doux et teintes d'altitude.");

/** Pose un thème sur un élément : variables CSS et attributs data-* des options de style. */
export function applyThemeTo(el: HTMLElement, theme: ResolvedTheme): { vars: Record<string, string>; attrs: Record<string, string> } {
  const vars = themeVars(theme);
  const attrs = themeAttrs(theme);
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  for (const [k, v] of Object.entries(attrs)) el.dataset[k] = v;
  return { vars, attrs };
}

@Injectable({ providedIn: 'root' })
export class DataService {
  private storage: StorageBackend = createStorage();
  private readonly i18n = inject(I18nService);

  readonly ftp = signal(120);
  readonly weightKg = signal<number | null>(null);
  readonly ftpHistory = signal<FtpEntry[]>([]);
  readonly trainer = signal<SavedDevice | null>(null);
  readonly heartRate = signal<SavedDevice | null>(null);
  readonly freeRideWatts = signal(80);
  /** Circuits : pentes ressenties (50 à 100 % de la pente réelle). */
  readonly feltPct = signal(100);
  /** Apparence : identifiant du thème choisi (livré ou importé). */
  readonly theme = signal<AppTheme>('borne');
  /** Bips de décompte avant les changements d'intervalle (activés par défaut). */
  readonly beeps = signal(true);

  async setBeeps(on: boolean): Promise<void> {
    this.beeps.set(on);
    await this.storage.setSetting('beeps', on ? '1' : '0');
  }

  /** Fonctions Pro débloquées. L'achat intégré n'existe pas encore : tout est ouvert en attendant. */
  readonly proUnlocked = signal(true);
  /** Thèmes importés (fonction Pro). */
  readonly customThemes = signal<CustomTheme[]>([]);
  /** Tous les thèmes proposés : les six livrés puis les thèmes importés. */
  readonly themes = computed<ThemeInfo[]>(() => [...THEMES, ...this.customThemes().map((c) => themeInfo(c.id, c.doc, true))]);
  /** Thème en cours, complet. */
  readonly themeResolved = computed(() => resolveTheme((this.themes().find((t) => t.id === this.theme()) ?? THEMES[0]).doc));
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
  /** Programmes perso (format de l'éditeur). */
  readonly customProgramDocs = signal<CustomProgramDoc[]>([]);
  /** Circuits importés depuis un fichier GPX ou TCX. */
  readonly customCourseDocs = signal<CustomCourseDoc[]>([]);
  readonly customCourses = computed(() => this.customCourseDocs().map((d) => customToCourse(d)));
  readonly allPrograms = computed<Program[]>(() => [...PROGRAMS, ...this.customProgramDocs().map(customToProgram)]);
  /** Programme en cours (un seul à la fois). */
  readonly progress = signal<ProgramProgress | null>(null);
  readonly activeProgram = computed<Program | null>(() => {
    const p = this.progress();
    return p ? (this.allPrograms().find((x) => x.id === p.programId) ?? null) : null;
  });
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
    await this.loadPrograms();
    await this.loadCustomCourses();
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
    if (s['feltPct']) this.feltPct.set(Math.min(100, Math.max(50, Number(s['feltPct']) || 100)));
    this.customThemes.set(parseCustomThemes(s['customThemes']));
    this.applyTheme(this.themes().some((t) => t.id === s['theme']) ? s['theme'] : 'borne');
    this.i18n.init(s['lang']);
    this.claudeContext.set(s['claudeContext'] ?? '');
    this.beeps.set(s['beeps'] !== '0');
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

  // --- Circuits perso ---

  private async loadCustomCourses(): Promise<void> {
    this.customCourseDocs.set(await this.storage.listCustomCourses());
  }

  /** Circuit par identifiant : montée célèbre, chrono, circuit généré ou circuit importé. */
  findAnyCourse(id: string): Course | undefined {
    return findCourse(id) ?? this.customCourses().find((c) => c.id === id);
  }

  async saveCustomCourse(doc: CustomCourseDoc): Promise<void> {
    await this.storage.saveCustomCourse(doc);
    this.customCourseDocs.update((list) => [doc, ...list.filter((d) => d.id !== doc.id)]);
  }

  async deleteCustomCourse(id: string): Promise<void> {
    await this.storage.deleteCustomCourse(id);
    this.customCourseDocs.update((list) => list.filter((d) => d.id !== id));
  }

  // --- Programmes ---

  private async loadPrograms(): Promise<void> {
    this.customProgramDocs.set(await this.storage.listCustomPrograms());
    const s = await this.storage.getSettings();
    try {
      this.progress.set(s['programProgress'] ? (JSON.parse(s['programProgress']) as ProgramProgress) : null);
    } catch {
      this.progress.set(null);
    }
  }

  findProgram(id: string): Program | undefined {
    return this.allPrograms().find((p) => p.id === id);
  }

  getCustomProgramDoc(id: string): CustomProgramDoc | undefined {
    return this.customProgramDocs().find((d) => d.id === id);
  }

  async saveCustomProgram(doc: CustomProgramDoc): Promise<void> {
    const saved = { ...doc, updatedAt: new Date().toISOString() };
    await this.storage.saveCustomProgram(saved);
    this.customProgramDocs.update((list) => [saved, ...list.filter((d) => d.id !== saved.id)]);
  }

  async deleteCustomProgram(id: string): Promise<void> {
    await this.storage.deleteCustomProgram(id);
    this.customProgramDocs.update((list) => list.filter((d) => d.id !== id));
    if (this.progress()?.programId === id) await this.setProgress(null);
  }

  private async setProgress(p: ProgramProgress | null): Promise<void> {
    this.progress.set(p);
    await this.storage.setSetting('programProgress', p ? JSON.stringify(p) : '');
  }

  /** Démarre (ou recommence) un programme : l'éventuel programme en cours est abandonné. */
  async startProgram(programId: string): Promise<void> {
    await this.setProgress({ programId, startedAt: new Date().toISOString(), slots: {} });
  }

  async abandonProgram(): Promise<void> {
    await this.setProgress(null);
  }

  async setSlotState(ref: SlotRef, state: SlotState, sessionId?: string): Promise<void> {
    const p = this.progress();
    if (!p) return;
    await this.setProgress(setSlot(p, ref, state, new Date().toISOString(), sessionId));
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
  async setLang(lang: Lang): Promise<void> {
    this.i18n.apply(lang);
    await this.storage.setSetting('lang', lang);
  }

  async setTheme(theme: AppTheme): Promise<void> {
    this.applyTheme(theme);
    await this.storage.setSetting('theme', theme);
  }

  /** Aperçu d'un thème sans l'enregistrer (null : revient au thème choisi). */
  previewTheme(doc: ThemeDoc | null): void {
    if (doc) applyThemeTo(document.documentElement, resolveTheme(doc));
    else this.applyTheme(this.theme());
  }

  /** Enregistre un thème importé (validé) et le choisit. */
  async saveCustomTheme(doc: ThemeDoc): Promise<string> {
    const id = `theme-${newId()}`;
    const list = [...this.customThemes(), { id, doc, importedAt: new Date().toISOString() }];
    this.customThemes.set(list);
    await this.storage.setSetting('customThemes', JSON.stringify(list));
    await this.setTheme(id);
    return id;
  }

  /** Supprime un thème importé ; revient au thème Borne s'il était choisi. */
  async deleteCustomTheme(id: string): Promise<void> {
    const list = this.customThemes().filter((t) => t.id !== id);
    this.customThemes.set(list);
    await this.storage.setSetting('customThemes', JSON.stringify(list));
    if (this.theme() === id) await this.setTheme('borne');
  }

  private applyTheme(theme: AppTheme): void {
    this.theme.set(theme);
    const el = document.documentElement;
    el.dataset['theme'] = theme;
    const applied = applyThemeTo(el, this.themeResolved());
    // Copie synchrone, relue par index.html au démarrage pour éviter un flash d'un autre thème.
    try {
      localStorage.setItem('gruppetto-theme', JSON.stringify({ id: theme, ...applied }));
    } catch {
      /* stockage indisponible : le thème sera appliqué après le chargement des réglages */
    }
  }

  async setFeltPct(pct: number): Promise<void> {
    const v = Math.min(100, Math.max(50, Math.round(pct / 10) * 10));
    this.feltPct.set(v);
    await this.storage.setSetting('feltPct', String(v));
  }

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
    // Circuit interrompu (plantage) : la distance parcourue se retrouve dans les points.
    if (done.course && !done.course.completed) {
      const dist = points.reduce((a, p) => Math.max(a, p.dist ?? 0), 0);
      done.course = { ...done.course, distanceM: Math.max(done.course.distanceM, dist) };
    }
    await this.storage.saveSession(done);
    await this.markProgramSlot(done, workout ?? this.findAnyWorkout(done.workoutId));
    return done;
  }

  /** Coche la séance du programme si elle a été faite au moins à moitié. */
  private async markProgramSlot(s: Session, workout: Workout | undefined): Promise<void> {
    const ref = s.program;
    const p = this.progress();
    if (!ref || !p || p.programId !== ref.programId || !s.summary) return;
    const planned = workout ? (workout.testType === 'rampe' ? 600 : workoutDuration(workout)) : 0;
    if (!countsAsDone(planned, s.summary.durationSec)) return;
    await this.setSlotState({ week: ref.week, slot: ref.slot }, 'done', s.id);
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
      customPrograms: await this.storage.listCustomPrograms(),
      customCourses: await this.storage.listCustomCourses(),
    };
  }

  async importBackup(data: BackupData): Promise<number> {
    if (data?.app !== 'gruppetto' || data.format !== 1) throw new Error(tr("Ce fichier n'est pas une sauvegarde Gruppetto."));
    await this.storage.clearAll();
    for (const [k, v] of Object.entries(data.settings)) await this.storage.setSetting(k, v);
    for (const e of data.ftpHistory) await this.storage.addFtp(e);
    for (const { session, points } of data.sessions) {
      await this.storage.saveSession(session);
      for (let i = 0; i < points.length; i += 500) await this.storage.appendPoints(session.id, points.slice(i, i + 500));
    }
    for (const doc of data.customWorkouts ?? []) await this.storage.saveCustomWorkout(doc);
    for (const doc of data.customPrograms ?? []) await this.storage.saveCustomProgram(doc);
    for (const doc of data.customCourses ?? []) await this.storage.saveCustomCourse(doc);
    await this.loadSettings();
    await this.loadCustomWorkouts();
    await this.loadPrograms();
    await this.loadCustomCourses();
    return data.sessions.length;
  }
}
