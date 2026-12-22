import { BleClient } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';
import {
  FTMS_CONTROL_POINT,
  FTMS_INDOOR_BIKE_DATA,
  FTMS_SERVICE,
  FtmsOpCode,
  HR_MEASUREMENT,
  HR_SERVICE,
} from '@gruppetto/core';

export type SensorKind = 'trainer' | 'hr';

export interface FoundDevice {
  id: string;
  name: string;
  rssi?: number;
}

export interface ConnectHandlers {
  /** Notification de données (Indoor Bike Data ou Heart Rate Measurement). */
  onData: (view: DataView) => void;
  /** Indication du point de contrôle FTMS (trainer uniquement). */
  onControlResponse?: (view: DataView) => void;
  onDisconnect: () => void;
}

/** Accès Bluetooth bas niveau, réel (tablette) ou simulé (navigateur). */
export interface SensorBackend {
  readonly simulated: boolean;
  init(): Promise<void>;
  scan(kind: SensorKind, onFound: (d: FoundDevice) => void): Promise<void>;
  stopScan(): Promise<void>;
  connect(kind: SensorKind, id: string, handlers: ConnectHandlers): Promise<void>;
  disconnect(kind: SensorKind, id: string): Promise<void>;
  writeControl(id: string, value: DataView): Promise<void>;
}

const serviceFor = (k: SensorKind) => (k === 'trainer' ? FTMS_SERVICE : HR_SERVICE);

export class BleBackend implements SensorBackend {
  readonly simulated = false;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    await BleClient.initialize({ androidNeverForLocation: true });
    if (!(await BleClient.isEnabled())) {
      try {
        await BleClient.requestEnable();
      } catch {
        /* l'utilisateur a refusé : l'écran Capteurs l'indiquera */
      }
    }
    this.initialized = true;
  }

  async scan(kind: SensorKind, onFound: (d: FoundDevice) => void): Promise<void> {
    await this.init();
    // Ceinture : filtrée sur le service Heart Rate. Trainer : certains firmwares du Kickr n'annoncent pas
    // le service FTMS dans leur publicité, on accepte donc aussi les appareils nommés KICKR / Wahoo.
    const options = kind === 'hr' ? { services: [HR_SERVICE] } : {};
    await BleClient.requestLEScan({ ...options, allowDuplicates: false }, (r) => {
      const name = r.localName || r.device.name || '';
      const ftms = (r.uuids ?? []).some((u) => u.toLowerCase() === serviceFor(kind));
      if (kind === 'trainer' && !ftms && !/kickr|wahoo/i.test(name)) return;
      onFound({ id: r.device.deviceId, name: name || 'Appareil sans nom', rssi: r.rssi });
    });
  }

  async stopScan(): Promise<void> {
    try {
      await BleClient.stopLEScan();
    } catch {
      /* pas de recherche en cours */
    }
  }

  async connect(kind: SensorKind, id: string, h: ConnectHandlers): Promise<void> {
    await this.init();
    await BleClient.connect(id, () => h.onDisconnect(), { timeout: 10000 });
    if (kind === 'trainer') {
      await BleClient.startNotifications(id, FTMS_SERVICE, FTMS_INDOOR_BIKE_DATA, h.onData);
      await BleClient.startNotifications(id, FTMS_SERVICE, FTMS_CONTROL_POINT, (v) => h.onControlResponse?.(v));
    } else {
      await BleClient.startNotifications(id, HR_SERVICE, HR_MEASUREMENT, h.onData);
    }
  }

  async disconnect(_kind: SensorKind, id: string): Promise<void> {
    try {
      await BleClient.disconnect(id);
    } catch {
      /* déjà déconnecté */
    }
  }

  writeControl(id: string, value: DataView): Promise<void> {
    return BleClient.write(id, FTMS_SERVICE, FTMS_CONTROL_POINT, value, { timeout: 5000 });
  }
}

/**
 * Simulateur pour développer dans un navigateur : un faux Kickr qui suit la consigne
 * ERG et une fausse ceinture. `window.gruppettoSim.cadence = 0` simule l'arrêt du pédalage.
 */
export class SimulatedBackend implements SensorBackend {
  readonly simulated = true;
  private timers = new Map<SensorKind, ReturnType<typeof setInterval>>();
  private mode: { erg: number } | { free: true; grade: number } = { free: true, grade: 0 };
  private power = 0;
  private readonly sim = ((globalThis as Record<string, unknown>)['gruppettoSim'] = { cadence: 88, freePower: 140, speedUp: 1 });
  private controlHandler?: (v: DataView) => void;

  async init(): Promise<void> {}

  async scan(kind: SensorKind, onFound: (d: FoundDevice) => void): Promise<void> {
    setTimeout(
      () =>
        onFound(
          kind === 'trainer'
            ? { id: 'sim-kickr', name: 'KICKR CORE (simulé)', rssi: -50 }
            : { id: 'sim-hr', name: 'Ceinture cardio (simulée)', rssi: -60 },
        ),
      600,
    );
  }

  async stopScan(): Promise<void> {}

  async connect(kind: SensorKind, _id: string, h: ConnectHandlers): Promise<void> {
    await new Promise((r) => setTimeout(r, 400));
    this.timers.get(kind) && clearInterval(this.timers.get(kind));
    if (kind === 'trainer') {
      this.controlHandler = h.onControlResponse;
      this.timers.set(
        kind,
        setInterval(() => h.onData(this.bikeData()), 500),
      );
    } else {
      let t = 0;
      this.timers.set(
        kind,
        setInterval(() => {
          t++;
          const hr = Math.round(95 + this.power * 0.25 + Math.sin(t / 20) * 3);
          h.onData(new DataView(new Uint8Array([0x00, hr]).buffer));
        }, 1000),
      );
    }
  }

  private bikeData(): DataView {
    const cadence = this.sim.cadence;
    // En simulation, le faux cycliste appuie un peu plus fort en montée et se laisse aller en descente.
    const free = 'grade' in this.mode ? this.sim.freePower + this.mode.grade * 12 : this.sim.freePower;
    const goal = cadence < 5 ? 0 : 'erg' in this.mode ? this.mode.erg : Math.max(0, free);
    this.power += (goal - this.power) * 0.35 + (Math.random() - 0.5) * 8;
    this.power = Math.max(0, this.power);
    const v = new DataView(new ArrayBuffer(8));
    v.setUint16(0, 0x0044, true);
    v.setUint16(2, Math.round((cadence > 0 ? 18 + this.power / 12 : 0) * 100), true);
    v.setUint16(4, Math.round(cadence * 2), true);
    v.setInt16(6, Math.round(this.power), true);
    return v;
  }

  async disconnect(kind: SensorKind): Promise<void> {
    clearInterval(this.timers.get(kind));
    this.timers.delete(kind);
  }

  async writeControl(_id: string, value: DataView): Promise<void> {
    const op = value.getUint8(0);
    if (op === FtmsOpCode.SetTargetPower) this.mode = { erg: value.getInt16(1, true) };
    if (op === FtmsOpCode.SetIndoorBikeSimulation) this.mode = { free: true, grade: value.getInt16(3, true) / 100 };
    setTimeout(() => this.controlHandler?.(new DataView(new Uint8Array([0x80, op, 0x01]).buffer)), 50);
  }
}

export function createSensorBackend(): SensorBackend {
  return Capacitor.isNativePlatform() ? new BleBackend() : new SimulatedBackend();
}
