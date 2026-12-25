import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { CustomCourseDoc, CustomProgramDoc, CustomWorkoutDoc, FtpEntry, Session, SessionPoint } from '@gruppetto/core';

export interface BackupData {
  app: 'gruppetto';
  format: 1;
  exportedAt: string;
  settings: Record<string, string>;
  ftpHistory: FtpEntry[];
  sessions: { session: Session; points: SessionPoint[] }[];
  /** Séances perso (absent dans les sauvegardes antérieures à l'éditeur). */
  customWorkouts?: CustomWorkoutDoc[];
  /** Programmes perso (absent dans les sauvegardes antérieures aux programmes). */
  customPrograms?: CustomProgramDoc[];
  customCourses?: CustomCourseDoc[];
}

/** Stockage local. SQLite sur la tablette, localStorage dans un navigateur (développement). */
export interface StorageBackend {
  init(): Promise<void>;
  getSettings(): Promise<Record<string, string>>;
  setSetting(key: string, value: string): Promise<void>;
  saveSession(s: Session): Promise<void>;
  appendPoints(sessionId: string, points: SessionPoint[]): Promise<void>;
  getPoints(sessionId: string): Promise<SessionPoint[]>;
  listSessions(): Promise<Session[]>;
  getSession(id: string): Promise<Session | null>;
  deleteSession(id: string): Promise<void>;
  addFtp(entry: FtpEntry): Promise<void>;
  listFtp(): Promise<FtpEntry[]>;
  saveCustomWorkout(doc: CustomWorkoutDoc): Promise<void>;
  listCustomWorkouts(): Promise<CustomWorkoutDoc[]>;
  deleteCustomWorkout(id: string): Promise<void>;
  saveCustomProgram(doc: CustomProgramDoc): Promise<void>;
  listCustomPrograms(): Promise<CustomProgramDoc[]>;
  deleteCustomProgram(id: string): Promise<void>;
  saveCustomCourse(doc: CustomCourseDoc): Promise<void>;
  listCustomCourses(): Promise<CustomCourseDoc[]>;
  deleteCustomCourse(id: string): Promise<void>;
  clearAll(): Promise<void>;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  started_at TEXT NOT NULL,
  status TEXT NOT NULL,
  sync_status TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions (started_at);
CREATE TABLE IF NOT EXISTS points (
  session_id TEXT NOT NULL,
  t INTEGER NOT NULL,
  power INTEGER,
  cadence INTEGER,
  hr INTEGER,
  target INTEGER,
  seg INTEGER NOT NULL,
  PRIMARY KEY (session_id, t)
);
CREATE TABLE IF NOT EXISTS custom_workouts (
  id TEXT PRIMARY KEY NOT NULL,
  updated_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS custom_programs (
  id TEXT PRIMARY KEY NOT NULL,
  updated_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS custom_courses (
  id TEXT PRIMARY KEY NOT NULL,
  updated_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ftp_history (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  ftp INTEGER NOT NULL,
  source TEXT NOT NULL
);
`;

export class SqliteStorage implements StorageBackend {
  private db!: SQLiteDBConnection;

  async init(): Promise<void> {
    const sqlite = new SQLiteConnection(CapacitorSQLite);
    const consistent = (await sqlite.checkConnectionsConsistency()).result;
    const exists = (await sqlite.isConnection('gruppetto', false)).result;
    this.db =
      consistent && exists
        ? await sqlite.retrieveConnection('gruppetto', false)
        : await sqlite.createConnection('gruppetto', false, 'no-encryption', 1, false);
    await this.db.open();
    await this.db.execute(SCHEMA);
    await this.migrate();
  }

  /** Colonnes ajoutées après la première version (circuits : distance, vitesse, pente). */
  private async migrate(): Promise<void> {
    const cols = ((await this.db.query('PRAGMA table_info(points)')).values ?? []).map((c) => c.name as string);
    for (const [name, type] of [
      ['dist', 'INTEGER'],
      ['speed', 'REAL'],
      ['grade', 'REAL'],
    ]) {
      if (!cols.includes(name)) await this.db.execute(`ALTER TABLE points ADD COLUMN ${name} ${type}`);
    }
  }

  async getSettings(): Promise<Record<string, string>> {
    const rows = (await this.db.query('SELECT key, value FROM settings')).values ?? [];
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  }

  async saveSession(s: Session): Promise<void> {
    await this.db.run(
      'INSERT OR REPLACE INTO sessions (id, started_at, status, sync_status, data) VALUES (?, ?, ?, ?, ?)',
      [s.id, s.startedAt, s.status, s.syncStatus, JSON.stringify(s)],
    );
  }

  async appendPoints(sessionId: string, points: SessionPoint[]): Promise<void> {
    if (!points.length) return;
    await this.db.executeSet(
      points.map((p) => ({
        statement:
          'INSERT OR REPLACE INTO points (session_id, t, power, cadence, hr, target, seg, dist, speed, grade) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        values: [
          sessionId, p.t, p.power, p.cadence, p.hr, p.target, p.seg,
          p.dist ?? null, p.speed ?? null, p.grade ?? null,
        ],
      })),
      true,
    );
  }

  async getPoints(sessionId: string): Promise<SessionPoint[]> {
    const rows =
      (
        await this.db.query(
          'SELECT t, power, cadence, hr, target, seg, dist, speed, grade FROM points WHERE session_id = ? ORDER BY t',
          [sessionId],
        )
      ).values ?? [];
    // Les colonnes vides des séances classiques ne sont pas renvoyées comme champs.
    return rows.map((r) => {
      const p: SessionPoint = { t: r.t, power: r.power, cadence: r.cadence, hr: r.hr, target: r.target, seg: r.seg };
      if (r.dist !== null && r.dist !== undefined) p.dist = r.dist;
      if (r.speed !== null && r.speed !== undefined) p.speed = r.speed;
      if (r.grade !== null && r.grade !== undefined) p.grade = r.grade;
      return p;
    });
  }

  async listSessions(): Promise<Session[]> {
    const rows = (await this.db.query('SELECT data FROM sessions ORDER BY started_at DESC')).values ?? [];
    return rows.map((r) => JSON.parse(r.data) as Session);
  }

  async getSession(id: string): Promise<Session | null> {
    const rows = (await this.db.query('SELECT data FROM sessions WHERE id = ?', [id])).values ?? [];
    return rows.length ? (JSON.parse(rows[0].data) as Session) : null;
  }

  async deleteSession(id: string): Promise<void> {
    await this.db.run('DELETE FROM points WHERE session_id = ?', [id]);
    await this.db.run('DELETE FROM sessions WHERE id = ?', [id]);
  }

  async addFtp(e: FtpEntry): Promise<void> {
    await this.db.run('INSERT OR REPLACE INTO ftp_history (id, date, ftp, source) VALUES (?, ?, ?, ?)', [
      e.id,
      e.date,
      e.ftp,
      e.source,
    ]);
  }

  async listFtp(): Promise<FtpEntry[]> {
    return ((await this.db.query('SELECT id, date, ftp, source FROM ftp_history ORDER BY date')).values ??
      []) as FtpEntry[];
  }

  async saveCustomWorkout(doc: CustomWorkoutDoc): Promise<void> {
    await this.db.run('INSERT OR REPLACE INTO custom_workouts (id, updated_at, data) VALUES (?, ?, ?)', [
      doc.id,
      doc.updatedAt,
      JSON.stringify(doc),
    ]);
  }

  async listCustomWorkouts(): Promise<CustomWorkoutDoc[]> {
    const rows = (await this.db.query('SELECT data FROM custom_workouts ORDER BY updated_at DESC')).values ?? [];
    return rows.map((r) => JSON.parse(r.data) as CustomWorkoutDoc);
  }

  async deleteCustomWorkout(id: string): Promise<void> {
    await this.db.run('DELETE FROM custom_workouts WHERE id = ?', [id]);
  }

  async saveCustomProgram(doc: CustomProgramDoc): Promise<void> {
    await this.db.run('INSERT OR REPLACE INTO custom_programs (id, updated_at, data) VALUES (?, ?, ?)', [
      doc.id,
      doc.updatedAt,
      JSON.stringify(doc),
    ]);
  }

  async listCustomPrograms(): Promise<CustomProgramDoc[]> {
    const rows = (await this.db.query('SELECT data FROM custom_programs ORDER BY updated_at DESC')).values ?? [];
    return rows.map((r) => JSON.parse(r.data) as CustomProgramDoc);
  }

  async deleteCustomProgram(id: string): Promise<void> {
    await this.db.run('DELETE FROM custom_programs WHERE id = ?', [id]);
  }

  async saveCustomCourse(doc: CustomCourseDoc): Promise<void> {
    await this.db.run('INSERT OR REPLACE INTO custom_courses (id, updated_at, data) VALUES (?, ?, ?)', [
      doc.id,
      doc.importedAt,
      JSON.stringify(doc),
    ]);
  }

  async listCustomCourses(): Promise<CustomCourseDoc[]> {
    const rows = (await this.db.query('SELECT data FROM custom_courses ORDER BY updated_at DESC')).values ?? [];
    return rows.map((r) => JSON.parse(r.data) as CustomCourseDoc);
  }

  async deleteCustomCourse(id: string): Promise<void> {
    await this.db.run('DELETE FROM custom_courses WHERE id = ?', [id]);
  }

  async clearAll(): Promise<void> {
    await this.db.execute(
      'DELETE FROM points; DELETE FROM sessions; DELETE FROM ftp_history; DELETE FROM custom_workouts; DELETE FROM custom_programs; DELETE FROM custom_courses; DELETE FROM settings;',
    );
  }
}

/** Version navigateur, pour développer sans tablette. */
export class BrowserStorage implements StorageBackend {
  private key = (k: string) => `gruppetto.${k}`;

  private read<T>(k: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(this.key(k));
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private write(k: string, v: unknown): void {
    try {
      localStorage.setItem(this.key(k), JSON.stringify(v));
    } catch {
      /* stockage plein ou indisponible */
    }
  }

  async init(): Promise<void> {}

  async getSettings(): Promise<Record<string, string>> {
    return this.read('settings', {});
  }

  async setSetting(key: string, value: string): Promise<void> {
    this.write('settings', { ...(await this.getSettings()), [key]: value });
  }

  async saveSession(s: Session): Promise<void> {
    const all = this.read<Session[]>('sessions', []).filter((x) => x.id !== s.id);
    all.push(s);
    this.write('sessions', all);
  }

  async appendPoints(id: string, points: SessionPoint[]): Promise<void> {
    const existing = this.read<SessionPoint[]>(`points.${id}`, []);
    const byT = new Map(existing.map((p) => [p.t, p]));
    points.forEach((p) => byT.set(p.t, p));
    this.write(
      `points.${id}`,
      [...byT.values()].sort((a, b) => a.t - b.t),
    );
  }

  async getPoints(id: string): Promise<SessionPoint[]> {
    return this.read(`points.${id}`, []);
  }

  async listSessions(): Promise<Session[]> {
    return this.read<Session[]>('sessions', []).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  async getSession(id: string): Promise<Session | null> {
    return this.read<Session[]>('sessions', []).find((s) => s.id === id) ?? null;
  }

  async deleteSession(id: string): Promise<void> {
    this.write(
      'sessions',
      this.read<Session[]>('sessions', []).filter((s) => s.id !== id),
    );
    localStorage.removeItem(this.key(`points.${id}`));
  }

  async addFtp(e: FtpEntry): Promise<void> {
    const all = this.read<FtpEntry[]>('ftp', []).filter((x) => x.id !== e.id);
    all.push(e);
    this.write(
      'ftp',
      all.sort((a, b) => a.date.localeCompare(b.date)),
    );
  }

  async listFtp(): Promise<FtpEntry[]> {
    return this.read('ftp', []);
  }

  async saveCustomWorkout(doc: CustomWorkoutDoc): Promise<void> {
    const all = this.read<CustomWorkoutDoc[]>('custom', []).filter((d) => d.id !== doc.id);
    all.push(doc);
    this.write('custom', all);
  }

  async listCustomWorkouts(): Promise<CustomWorkoutDoc[]> {
    return this.read<CustomWorkoutDoc[]>('custom', []).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async deleteCustomWorkout(id: string): Promise<void> {
    this.write(
      'custom',
      this.read<CustomWorkoutDoc[]>('custom', []).filter((d) => d.id !== id),
    );
  }

  async saveCustomProgram(doc: CustomProgramDoc): Promise<void> {
    const all = this.read<CustomProgramDoc[]>('programs', []).filter((d) => d.id !== doc.id);
    all.push(doc);
    this.write('programs', all);
  }

  async listCustomPrograms(): Promise<CustomProgramDoc[]> {
    return this.read<CustomProgramDoc[]>('programs', []).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async deleteCustomProgram(id: string): Promise<void> {
    this.write(
      'programs',
      this.read<CustomProgramDoc[]>('programs', []).filter((d) => d.id !== id),
    );
  }

  async saveCustomCourse(doc: CustomCourseDoc): Promise<void> {
    const all = this.read<CustomCourseDoc[]>('courses', []).filter((d) => d.id !== doc.id);
    all.push(doc);
    this.write('courses', all);
  }

  async listCustomCourses(): Promise<CustomCourseDoc[]> {
    return this.read<CustomCourseDoc[]>('courses', []).sort((a, b) => b.importedAt.localeCompare(a.importedAt));
  }

  async deleteCustomCourse(id: string): Promise<void> {
    this.write(
      'courses',
      this.read<CustomCourseDoc[]>('courses', []).filter((d) => d.id !== id),
    );
  }

  async clearAll(): Promise<void> {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('gruppetto.'))
      .forEach((k) => localStorage.removeItem(k));
  }
}

export function createStorage(): StorageBackend {
  return Capacitor.isNativePlatform() ? new SqliteStorage() : new BrowserStorage();
}

export function newId(): string {
  return crypto.randomUUID();
}
