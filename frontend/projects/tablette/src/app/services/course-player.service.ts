import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  Course,
  RiderModel,
  Session,
  SessionPoint,
  advance,
  courseLength,
  courseRecords,
  courseStats,
  courseTitle,
  elevationAt,
  gradeAt,
  riderModel,
  trainerGrade,
} from '@gruppetto/core';
import { DataService } from './data.service';
import { SensorsService } from './sensors.service';
import { newId } from './storage';

export type CourseStatus = 'idle' | 'waiting' | 'running' | 'paused';

const FLUSH_EVERY = 5;

/** Repère de temps (s) en fonction de la distance (m) pour le passage record. */
interface Mark {
  d: number;
  t: number;
}

/**
 * Lecteur de circuit (mode simulation) : chaque seconde, la puissance mesurée fait avancer un cycliste
 * virtuel ; la pente du circuit à sa position est envoyée au home trainer.
 */
@Injectable({ providedIn: 'root' })
export class CoursePlayerService {
  private readonly data = inject(DataService);
  private readonly sensors = inject(SensorsService);
  private readonly router = inject(Router);

  readonly course = signal<Course | null>(null);
  readonly status = signal<CourseStatus>('idle');
  readonly elapsed = signal(0);
  readonly distance = signal(0);
  readonly speedKmh = signal(0);
  /** Pente réelle du circuit à la position (%). */
  readonly grade = signal(0);
  /** Pente envoyée au trainer (%), après « pentes ressenties » et limites. */
  readonly sentGrade = signal(0);
  readonly feltPct = signal(100);

  readonly length = computed(() => {
    const c = this.course();
    return c ? courseLength(c) : 0;
  });
  readonly remaining = computed(() => Math.max(0, this.length() - this.distance()));
  readonly elevation = computed(() => {
    const c = this.course();
    return c ? Math.round(elevationAt(c, this.distance())) : 0;
  });
  /** Dénivelé positif restant (m). */
  readonly climbLeft = computed(() => {
    const c = this.course();
    if (!c) return 0;
    const d = this.distance();
    let gain = 0;
    let prev = elevationAt(c, d);
    for (const p of c.points) {
      if (p.d <= d) continue;
      if (p.ele > prev) gain += p.ele - prev;
      prev = p.ele;
    }
    return Math.round(gain);
  });
  readonly avgSpeed = computed(() => (this.elapsed() > 0 ? (this.distance() / this.elapsed()) * 3.6 : 0));
  /** Temps du record au même endroit (s), si un passage terminé existe à ce réglage. */
  readonly bestTime = signal<number | null>(null);
  readonly gapToBest = computed<number | null>(() => {
    const marks = this.bestMarks();
    if (!marks.length || this.status() === 'waiting') return null;
    const t = this.timeAt(marks, this.distance());
    return t === null ? null : this.elapsed() - t;
  });

  private session: Session | null = null;
  private buffer: SessionPoint[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private model: RiderModel = riderModel(null);
  private speed = 0;
  private readonly bestMarks = signal<Mark[]>([]);
  private finishing = false;

  get active(): boolean {
    return this.status() !== 'idle';
  }

  async start(c: Course): Promise<void> {
    if (this.active) return;
    this.course.set(c);
    this.model = riderModel(this.data.weightKg());
    this.speed = 0;
    this.elapsed.set(0);
    this.distance.set(0);
    this.speedKmh.set(0);
    this.feltPct.set(this.data.feltPct());
    this.buffer = [];
    this.session = null;
    this.finishing = false;
    this.bestMarks.set([]);
    this.bestTime.set(null);
    void this.loadBest(c.id, this.feltPct());
    this.status.set('waiting');
    this.updateGrade();
    this.applyGrade();
    this.timer = setInterval(() => void this.tick(), 1000);
    await this.router.navigateByUrl('/circuit-effort');
  }

  /** Charge le meilleur passage (au même réglage) pour afficher l'écart en direct. */
  private async loadBest(courseId: string, felt: number): Promise<void> {
    const sessions = await this.data.listDoneSessions();
    const best = courseRecords(sessions, courseId, felt)[0];
    if (!best) return;
    this.bestTime.set(best.timeSec);
    const pts = await this.data.getPoints(best.sessionId);
    this.bestMarks.set(pts.filter((p) => p.dist !== undefined).map((p) => ({ d: p.dist!, t: p.t })));
  }

  private timeAt(marks: Mark[], d: number): number | null {
    if (!marks.length || d > marks[marks.length - 1].d) return null;
    let lo = 0;
    let hi = marks.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (marks[mid].d <= d) lo = mid;
      else hi = mid;
    }
    const a = marks[lo];
    const b = marks[hi];
    if (b.d === a.d) return a.t;
    return a.t + ((b.t - a.t) * (d - a.d)) / (b.d - a.d);
  }

  private async createSession(): Promise<void> {
    const c = this.course()!;
    const st = courseStats(c);
    this.session = {
      id: newId(),
      startedAt: new Date().toISOString(),
      endedAt: null,
      workoutId: `circuit:${c.id}`,
      workoutName: courseTitle(c),
      category: 'circuit',
      ftp: this.data.ftp(),
      weightKg: this.data.weightKg(),
      status: 'in_progress',
      summary: null,
      testResult: null,
      feeling: null,
      note: '',
      intensity: 1,
      syncStatus: 'local',
      course: {
        courseId: c.id,
        courseName: courseTitle(c),
        lengthM: st.distanceM,
        gainM: st.gainM,
        distanceM: 0,
        completed: false,
        timeSec: null,
        feltPct: this.feltPct(),
        riderKg: Math.round(this.model.massKg - 9),
      },
    };
    await this.data.saveSession(this.session);
  }

  /** Simulateur du navigateur : `gruppettoSim.speedUp` accélère le temps pour les essais. */
  private speedUp(): number {
    if (!this.sensors.backend.simulated) return 1;
    const sim = (globalThis as Record<string, unknown>)['gruppettoSim'] as { speedUp?: number } | undefined;
    return Math.max(1, Math.min(60, Math.round(sim?.speedUp ?? 1)));
  }

  private async tick(): Promise<void> {
    if (this.status() === 'waiting') {
      if ((this.sensors.cadence() ?? 0) > 0 || (this.sensors.power() ?? 0) > 0) {
        this.status.set('running');
        await this.createSession();
      } else {
        return;
      }
    }
    if (this.status() !== 'running' || !this.session) return;
    const c = this.course()!;
    const len = courseLength(c);
    for (let k = 0; k < this.speedUp(); k++) {
      const power = this.sensors.power() ?? 0;
      const r = advance(this.speed, power, this.grade(), this.model);
      this.speed = r.speed;
      const t = this.elapsed();
      const d = Math.min(len, this.distance() + r.distance);
      this.distance.set(d);
      this.elapsed.set(t + 1);
      this.speedKmh.set(Math.round(r.speed * 36) / 10);
      this.buffer.push({
        t,
        power: this.sensors.power(),
        cadence: this.sensors.cadence(),
        hr: this.sensors.heartRate(),
        target: null,
        seg: 0,
        dist: Math.round(d),
        speed: this.speedKmh(),
        grade: Math.round(this.grade() * 10) / 10,
      });
      this.updateGrade();
      if (d >= len) {
        await this.finish(true);
        return;
      }
    }
    if (this.buffer.length >= FLUSH_EVERY) void this.flush();
    this.applyGrade();
  }

  private updateGrade(): void {
    const c = this.course();
    if (!c) return;
    const g = gradeAt(c, this.distance(), 60);
    this.grade.set(Math.round(g * 10) / 10);
    this.sentGrade.set(trainerGrade(g, this.feltPct() / 100));
  }

  private applyGrade(): void {
    // En attente du premier coup de pédale ou en pause : résistance libre pour (re)démarrer facilement.
    if (this.status() !== 'running') {
      this.sensors.setFree();
      return;
    }
    this.sensors.setSimulation(this.sentGrade());
  }

  private async flush(): Promise<void> {
    if (!this.session || !this.buffer.length) return;
    const batch = this.buffer;
    this.buffer = [];
    try {
      await this.data.appendPoints(this.session.id, batch);
    } catch {
      this.buffer = [...batch, ...this.buffer];
    }
  }

  // --- Commandes ---

  pause(): void {
    if (this.status() !== 'running') return;
    this.status.set('paused');
    this.applyGrade();
  }

  resume(): void {
    if (this.status() !== 'paused') return;
    this.status.set('running');
    this.applyGrade();
  }

  /** Pentes ressenties ±10 %. Le réglage le plus bas utilisé est retenu pour comparer les temps. */
  adjustFelt(delta: number): void {
    const v = Math.min(100, Math.max(50, this.feltPct() + delta));
    this.feltPct.set(v);
    void this.data.setFeltPct(v);
    if (this.session?.course && v < this.session.course.feltPct) {
      this.session = { ...this.session, course: { ...this.session.course, feltPct: v } };
      this.bestMarks.set([]);
      this.bestTime.set(null);
      void this.loadBest(this.session.course!.courseId, v);
    }
    this.updateGrade();
    this.applyGrade();
  }

  async stop(): Promise<void> {
    if (this.status() === 'waiting' || !this.session) {
      const id = this.course()?.id;
      this.reset();
      await this.router.navigate(id ? ['/circuit', id] : ['/circuits']);
      return;
    }
    await this.finish(false);
  }

  private async finish(completed: boolean): Promise<void> {
    if (this.finishing || !this.session?.course) return;
    this.finishing = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.flush();
    const session = await this.data.finalize({
      ...this.session,
      endedAt: new Date().toISOString(),
      course: {
        ...this.session.course,
        distanceM: Math.round(this.distance()),
        completed,
        timeSec: completed ? this.elapsed() : null,
      },
    });
    this.reset();
    await this.router.navigate(['/seance', session.id], { queryParams: { fin: 1 } });
  }

  private reset(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.status.set('idle');
    this.session = null;
    this.buffer = [];
    this.sensors.setFree();
  }
}
