import { Injectable, inject, signal } from '@angular/core';
import {
  FtmsOpCode,
  FtmsResult,
  ftmsCommands,
  parseControlPointResponse,
  parseHeartRate,
  parseIndoorBikeData, tr } from '@gruppetto/core';
import { DataService, SavedDevice } from './data.service';
import { LogService } from './log.service';
import { FoundDevice, SensorBackend, SensorKind, createSensorBackend } from './sensor-backend';

export type LinkState = 'absent' | 'deconnecte' | 'connexion' | 'connecte';

type TrainerCommand = { type: 'erg'; watts: number } | { type: 'free' } | { type: 'sim'; grade: number };

interface Sample {
  at: number;
  value: number;
}

/** Délai au-delà duquel une valeur est considérée comme perdue. */
const STALE_MS = 3000;
const RECONNECT_MS = 5000;

/**
 * Capteurs : Kickr (FTMS) et ceinture cardio.
 * Gère la connexion, la reconnexion automatique et le pilotage ERG / résistance libre.
 */
@Injectable({ providedIn: 'root' })
export class SensorsService {
  private readonly data = inject(DataService);
  private readonly log = inject(LogService);
  readonly backend: SensorBackend = createSensorBackend();

  readonly trainerState = signal<LinkState>('absent');
  readonly hrState = signal<LinkState>('absent');
  readonly controlGranted = signal(false);

  /** Puissance lissée sur 3 s (affichage). */
  readonly power3s = signal<number | null>(null);
  readonly power = signal<number | null>(null);
  readonly cadence = signal<number | null>(null);
  readonly speedKmh = signal<number | null>(null);
  readonly heartRate = signal<number | null>(null);
  readonly lastError = signal<string | null>(null);

  private powerSamples: Sample[] = [];
  private lastTrainerData = 0;
  private lastHrData = 0;
  private command: TrainerCommand | null = null;
  private sentCommand: string | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private reconnectTimers: Partial<Record<SensorKind, ReturnType<typeof setTimeout>>> = {};
  private connecting: Partial<Record<SensorKind, boolean>> = {};
  /** Arrêt demandé (bouton Quitter) : plus aucune reconnexion. */
  private stopped = false;

  constructor() {
    setInterval(() => this.checkStale(), 1000);
  }

  /** Au démarrage : reconnexion aux capteurs mémorisés. */
  async start(): Promise<void> {
    try {
      await this.backend.init();
    } catch (e) {
      this.lastError.set(`Bluetooth indisponible : ${String(e)}`);
      this.log.error(`Initialisation Bluetooth : ${String(e)}`);
    }
    const t = this.data.trainer();
    const h = this.data.heartRate();
    this.trainerState.set(t ? 'deconnecte' : 'absent');
    this.hrState.set(h ? 'deconnecte' : 'absent');
    if (t) void this.connect('trainer', t);
    if (h) void this.connect('hr', h);
  }

  // --- Recherche et association ---

  async scan(kind: SensorKind, onFound: (d: FoundDevice) => void): Promise<void> {
    this.lastError.set(null);
    try {
      await this.backend.scan(kind, onFound);
    } catch (e) {
      this.lastError.set(`Recherche impossible : ${String(e)}`);
      this.log.error(`Recherche ${kind} : ${String(e)}`);
    }
  }

  stopScan(): Promise<void> {
    return this.backend.stopScan();
  }

  async pair(kind: SensorKind, device: FoundDevice): Promise<void> {
    await this.stopScan();
    const previous = kind === 'trainer' ? this.data.trainer() : this.data.heartRate();
    if (previous && previous.id !== device.id) await this.forget(kind);
    const saved: SavedDevice = { id: device.id, name: device.name };
    this.log.info(`Association ${kind} : ${device.name}`);
    await this.data.setDevice(kind === 'trainer' ? 'trainer' : 'heartRate', saved);
    await this.connect(kind, saved);
  }

  async forget(kind: SensorKind): Promise<void> {
    const saved = kind === 'trainer' ? this.data.trainer() : this.data.heartRate();
    clearTimeout(this.reconnectTimers[kind]);
    await this.data.setDevice(kind === 'trainer' ? 'trainer' : 'heartRate', null);
    if (saved) await this.backend.disconnect(kind, saved.id);
    this.stateOf(kind).set('absent');
    if (kind === 'trainer') this.clearTrainerValues();
    else this.heartRate.set(null);
  }

  // --- Connexion ---

  private stateOf(kind: SensorKind) {
    return kind === 'trainer' ? this.trainerState : this.hrState;
  }

  private async connect(kind: SensorKind, device: SavedDevice): Promise<void> {
    if (this.connecting[kind]) return;
    this.connecting[kind] = true;
    clearTimeout(this.reconnectTimers[kind]);
    this.stateOf(kind).set('connexion');
    try {
      await this.backend.connect(kind, device.id, {
        onData: (v) => (kind === 'trainer' ? this.onBikeData(v) : this.onHeartRate(v)),
        onControlResponse: (v) => this.onControlResponse(v),
        onDisconnect: () => this.onDisconnect(kind),
      });
      this.stateOf(kind).set('connecte');
      this.log.info(`Connecté ${kind} : ${device.name}`);
      if (kind === 'trainer') await this.takeControl();
    } catch (e) {
      this.log.warn(`Connexion ${kind} impossible : ${String(e)}`);
      this.stateOf(kind).set('deconnecte');
      this.scheduleReconnect(kind);
    } finally {
      this.connecting[kind] = false;
    }
  }

  private onDisconnect(kind: SensorKind): void {
    if (this.stateOf(kind)() === 'absent') return;
    this.log.warn(`Déconnexion ${kind}`);
    this.stateOf(kind).set('deconnecte');
    if (kind === 'trainer') {
      this.controlGranted.set(false);
      this.sentCommand = null;
      this.clearTrainerValues();
    } else {
      this.heartRate.set(null);
    }
    this.scheduleReconnect(kind);
  }

  private scheduleReconnect(kind: SensorKind): void {
    clearTimeout(this.reconnectTimers[kind]);
    if (this.stopped) return;
    this.reconnectTimers[kind] = setTimeout(() => {
      const saved = kind === 'trainer' ? this.data.trainer() : this.data.heartRate();
      if (saved && this.stateOf(kind)() === 'deconnecte') void this.connect(kind, saved);
    }, RECONNECT_MS);
  }

  /** Demande le contrôle du trainer, puis renvoie la dernière consigne (reconnexion). */
  private async takeControl(): Promise<void> {
    await this.write(ftmsCommands.requestControl());
    await this.write(ftmsCommands.startOrResume());
    this.sentCommand = null;
    this.flushCommand();
  }

  /** Avant de quitter l'appli : relâche le trainer, déconnecte les capteurs, coupe les reconnexions. */
  async shutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.reconnectTimers.trainer);
    clearTimeout(this.reconnectTimers.hr);
    await this.stopScan();
    const trainer = this.data.trainer();
    const hr = this.data.heartRate();
    if (trainer && this.trainerState() === 'connecte') {
      try {
        await this.write(ftmsCommands.setSimulation(0));
      } catch {
        /* sans importance à la fermeture */
      }
    }
    if (trainer) await this.backend.disconnect('trainer', trainer.id);
    if (hr) await this.backend.disconnect('hr', hr.id);
    this.log.info('Capteurs déconnectés (fermeture de l’appli)');
  }

  // --- Données ---

  private onBikeData(view: DataView): void {
    let d;
    try {
      d = parseIndoorBikeData(view);
    } catch {
      return;
    }
    const now = Date.now();
    this.lastTrainerData = now;
    if (d.power !== undefined) {
      const w = Math.max(0, d.power);
      this.power.set(w);
      this.powerSamples.push({ at: now, value: w });
      this.powerSamples = this.powerSamples.filter((s) => now - s.at <= 3000);
      this.power3s.set(Math.round(this.powerSamples.reduce((a, s) => a + s.value, 0) / this.powerSamples.length));
    }
    if (d.cadence !== undefined) this.cadence.set(Math.round(d.cadence));
    if (d.speedKmh !== undefined) this.speedKmh.set(d.speedKmh);
  }

  private onHeartRate(view: DataView): void {
    try {
      const hr = parseHeartRate(view);
      this.lastHrData = Date.now();
      this.heartRate.set(hr > 0 ? hr : null);
    } catch {
      /* trame invalide */
    }
  }

  private onControlResponse(view: DataView): void {
    const r = parseControlPointResponse(view);
    if (!r) return;
    if (r.result !== FtmsResult.Success) this.log.warn(`FTMS : commande 0x${r.requestOpCode.toString(16)} → code ${r.result}`);
    if (r.requestOpCode === FtmsOpCode.RequestControl) {
      this.controlGranted.set(r.result === FtmsResult.Success);
      if (r.result !== FtmsResult.Success) {
        this.lastError.set(
          tr("Le home trainer refuse le pilotage : ferme les autres applis connectées (Zwift, appli du fabricant…) puis reconnecte-le."),
        );
      }
    } else if (r.result === FtmsResult.ControlNotPermitted) {
      // Le trainer a perdu le contrôle (redémarrage…) : on le redemande.
      void this.takeControl();
    }
  }

  private checkStale(): void {
    const now = Date.now();
    if (this.lastTrainerData && now - this.lastTrainerData > STALE_MS) this.clearTrainerValues();
    if (this.lastHrData && now - this.lastHrData > STALE_MS) {
      this.heartRate.set(null);
      this.lastHrData = 0;
    }
  }

  private clearTrainerValues(): void {
    this.power.set(null);
    this.power3s.set(null);
    this.cadence.set(null);
    this.speedKmh.set(null);
    this.powerSamples = [];
    this.lastTrainerData = 0;
  }

  // --- Pilotage ---

  /** Mode ERG : puissance imposée. Envoyé seulement si la consigne change. */
  setErg(watts: number): void {
    this.command = { type: 'erg', watts: Math.round(watts) };
    this.flushCommand();
  }

  /** Résistance libre : simulation à pente nulle, le cycliste dose avec les vitesses. */
  setFree(): void {
    this.command = { type: 'free' };
    this.flushCommand();
  }

  /** Mode simulation : pente en % (déjà bornée aux limites du trainer), envoyée au dixième près. */
  setSimulation(gradePct: number): void {
    this.command = { type: 'sim', grade: Math.round(gradePct * 10) / 10 };
    this.flushCommand();
  }

  private flushCommand(): void {
    if (!this.command || this.trainerState() !== 'connecte') return;
    const key = JSON.stringify(this.command);
    if (key === this.sentCommand) return;
    this.sentCommand = key;
    const c = this.command;
    const view =
      c.type === 'erg'
        ? ftmsCommands.setTargetPower(c.watts)
        : ftmsCommands.setSimulation(c.type === 'sim' ? c.grade : 0);
    void this.write(view);
  }

  /** Les écritures sont mises en file : le trainer n'accepte qu'une commande à la fois. */
  private write(view: DataView): Promise<void> {
    const id = this.data.trainer()?.id;
    if (!id) return Promise.resolve();
    this.writeQueue = this.writeQueue
      .then(() => this.backend.writeControl(id, view))
      .catch((e) => {
        // Échec d'écriture : on réessaiera au prochain changement de consigne.
        this.log.warn(`Écriture FTMS impossible : ${String(e)}`);
        this.sentCommand = null;
      });
    return this.writeQueue;
  }
}
