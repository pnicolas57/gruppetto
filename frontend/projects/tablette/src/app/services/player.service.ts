import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  ErgReleaseGuard,
  LowCadenceDetector,
  Segment,
  Session,
  SessionPoint,
  SessionProgramRef,
  Workout,
  freeRideWorkout,
  nextAfterTest,
  segmentTarget,
  workoutDuration, intervalBeep } from '@gruppetto/core';
import { BeepService } from './beep.service';
import { DataService } from './data.service';
import { SensorsService } from './sensors.service';
import { newId } from './storage';

export type PlayerStatus = 'idle' | 'waiting' | 'running' | 'paused';

const FLUSH_EVERY = 5;

/**
 * Lecteur de séance : avance seconde par seconde, envoie les consignes au Kickr
 * et enregistre les points (sauvegardés toutes les 5 s pour survivre à un plantage).
 */
@Injectable({ providedIn: 'root' })
export class PlayerService {
  private readonly data = inject(DataService);
  private readonly sensors = inject(SensorsService);
  private readonly router = inject(Router);
  private readonly beeps = inject(BeepService);

  readonly workout = signal<Workout | null>(null);
  readonly status = signal<PlayerStatus>('idle');
  readonly segIndex = signal(0);
  readonly segElapsed = signal(0);
  readonly elapsed = signal(0);
  readonly intensity = signal(1);
  readonly manualWatts = signal(80);
  readonly ergReleased = signal(false);
  readonly ftp = signal(0);

  readonly segment = computed<Segment | null>(() => this.workout()?.segments[this.segIndex()] ?? null);
  readonly nextSegment = computed<Segment | null>(() => this.workout()?.segments[this.segIndex() + 1] ?? null);
  readonly isTest = computed(() => this.workout()?.category === 'test');
  readonly isFreeRide = computed(() => this.workout()?.category === 'libre');
  readonly inTestBlock = computed(() => this.segment()?.kind === 'test');
  readonly segRemaining = computed(() => Math.max(0, (this.segment()?.durationSec ?? 0) - this.segElapsed()));
  readonly totalDuration = computed(() => {
    const w = this.workout();
    return w ? workoutDuration(w) : 0;
  });
  /** Position dans la séance (somme des segments passés + avancement du segment courant). */
  readonly position = computed(() => {
    const w = this.workout();
    if (!w) return 0;
    return w.segments.slice(0, this.segIndex()).reduce((a, s) => a + s.durationSec, 0) + this.segElapsed();
  });
  readonly target = computed<number | null>(() => {
    const seg = this.segment();
    if (!seg) return null;
    if (this.isFreeRide()) return this.manualWatts();
    return segmentTarget(seg, this.segElapsed(), this.ftp(), this.intensity());
  });

  private session: Session | null = null;
  private buffer: SessionPoint[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private guard = new ErgReleaseGuard();
  private stopDetector: LowCadenceDetector | null = null;
  private finishing = false;
  private programRef: SessionProgramRef | undefined;

  get active(): boolean {
    return this.status() !== 'idle';
  }

  /** @param programRef séance lancée depuis un programme (elle y sera cochée une fois faite). */
  async start(w: Workout, programRef?: SessionProgramRef): Promise<void> {
    if (this.active) return;
    // Appelé depuis l'appui sur Démarrer : c'est le moment d'autoriser le son des bips.
    if (this.data.beeps()) this.beeps.unlock();
    this.programRef = programRef;
    this.workout.set(w);
    this.ftp.set(this.data.ftp());
    this.segIndex.set(0);
    this.segElapsed.set(0);
    this.elapsed.set(0);
    this.intensity.set(1);
    this.manualWatts.set(w.category === 'libre' ? w.segments[0].start : 80);
    this.guard.reset();
    this.ergReleased.set(false);
    this.stopDetector = w.stopCondition
      ? new LowCadenceDetector(w.stopCondition.cadenceBelow, w.stopCondition.seconds)
      : null;
    this.buffer = [];
    this.finishing = false;
    this.session = null;
    // On attend le premier coup de pédale pour lancer le chrono.
    this.status.set('waiting');
    this.applyTarget();
    this.timer = setInterval(() => void this.tick(), 1000);
  }

  startFreeRide(watts: number): Promise<void> {
    return this.start(freeRideWorkout(watts));
  }

  private async createSession(): Promise<void> {
    const w = this.workout()!;
    this.session = {
      id: newId(),
      startedAt: new Date().toISOString(),
      endedAt: null,
      workoutId: w.id,
      workoutName: w.name,
      category: w.category,
      ftp: this.ftp(),
      weightKg: this.data.weightKg(),
      status: 'in_progress',
      summary: null,
      testResult: null,
      feeling: null,
      note: '',
      intensity: 1,
      syncStatus: 'local',
      ...(this.programRef ? { program: this.programRef } : {}),
    };
    await this.data.saveSession(this.session);
  }

  private async tick(): Promise<void> {
    const status = this.status();
    if (status === 'waiting') {
      if ((this.sensors.cadence() ?? 0) > 0 || (this.sensors.power() ?? 0) > 0) {
        this.status.set('running');
        await this.createSession();
      } else {
        return;
      }
    }
    if (this.status() !== 'running' || !this.session) return;

    const w = this.workout()!;
    const t = this.elapsed();
    const cadence = this.sensors.cadence();
    const seg = this.segment();
    if (!seg) return;
    const indexBefore = this.segIndex();

    this.buffer.push({
      t,
      power: this.sensors.power(),
      cadence,
      hr: this.sensors.heartRate(),
      target: this.ergReleased() ? null : this.target(),
      seg: this.segIndex(),
    });
    if (this.buffer.length >= FLUSH_EVERY) void this.flush();

    // Rampe : arrêt automatique quand le cycliste ne suit plus.
    if (seg.kind === 'test' && this.stopDetector?.update(t, cadence)) {
      this.endTestBlock();
    } else {
      // Avance dans la séance.
      const next = this.segElapsed() + 1;
      if (next >= seg.durationSec) {
        if (this.segIndex() + 1 >= w.segments.length) {
          this.elapsed.set(t + 1);
          this.beep(intervalBeep(w, indexBefore, seg.durationSec, true, indexBefore));
          await this.finish();
          return;
        }
        this.segIndex.update((i) => i + 1);
        this.segElapsed.set(0);
      } else {
        this.segElapsed.set(next);
      }
    }
    this.elapsed.set(t + 1);
    const changed = this.segIndex() !== indexBefore;
    this.beep(intervalBeep(w, this.segIndex(), this.segElapsed(), changed, indexBefore));

    // Protection ERG sous 40 rpm.
    if (this.guard.update(t, cadence)) this.ergReleased.set(this.guard.isReleased);
    this.applyTarget();
  }

  private beep(kind: ReturnType<typeof intervalBeep>): void {
    if (kind && this.data.beeps()) this.beeps.play(kind);
  }

  private applyTarget(): void {
    const seg = this.segment();
    if (!seg) return;
    // En attente du premier coup de pédale ou en pause : résistance libre, pour démarrer facilement.
    if (this.status() !== 'running' || seg.mode === 'free' || this.ergReleased()) {
      this.sensors.setFree();
      return;
    }
    const target = this.target();
    if (target !== null) this.sensors.setErg(target);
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
    this.applyTarget();
  }

  resume(): void {
    if (this.status() !== 'paused') return;
    this.status.set('running');
    this.applyTarget();
  }

  /** Intensité ±5 % (séances uniquement). */
  adjustIntensity(delta: number): void {
    this.intensity.update((i) => Math.round(Math.min(1.3, Math.max(0.5, i + delta)) * 100) / 100);
    this.applyTarget();
  }

  /** Sortie libre : ±10 W. */
  adjustWatts(delta: number): void {
    this.manualWatts.update((w) => Math.min(600, Math.max(30, w + delta)));
    void this.data.setFreeRideWatts(this.manualWatts());
    this.applyTarget();
  }

  skip(): void {
    const w = this.workout();
    if (!w) return;
    if (this.inTestBlock()) {
      this.endTestBlock();
    } else if (this.segIndex() + 1 < w.segments.length) {
      this.segIndex.update((i) => i + 1);
      this.segElapsed.set(0);
    } else {
      void this.finish();
      return;
    }
    this.applyTarget();
  }

  /** Fin du test : on passe au retour au calme. */
  private endTestBlock(): void {
    const w = this.workout()!;
    const idx = nextAfterTest(w, this.segIndex());
    this.stopDetector?.reset();
    if (idx >= w.segments.length) {
      void this.finish();
      return;
    }
    this.segIndex.set(idx);
    this.segElapsed.set(0);
  }

  /** Arrêt demandé par l'utilisateur. */
  async stop(): Promise<void> {
    if (this.status() === 'waiting' || !this.session) {
      this.reset();
      await this.router.navigateByUrl('/');
      return;
    }
    await this.finish();
  }

  private async finish(): Promise<void> {
    if (this.finishing || !this.session) return;
    this.finishing = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.flush();
    const session = await this.data.finalize({
      ...this.session,
      endedAt: new Date().toISOString(),
      intensity: this.intensity(),
    });
    this.sensors.setFree();
    this.reset();
    await this.router.navigate(['/seance', session.id], { queryParams: { fin: 1 } });
  }

  private reset(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.status.set('idle');
    this.workout.set(null);
    this.session = null;
    this.buffer = [];
    this.sensors.setFree();
  }
}
