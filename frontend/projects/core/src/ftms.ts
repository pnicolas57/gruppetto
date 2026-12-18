/**
 * Protocole Bluetooth FTMS (Fitness Machine Service) et Heart Rate.
 * Références : Bluetooth SIG, FTMS 1.0 (§4.9 Indoor Bike Data, §4.16 Control Point).
 */

const uuid16 = (short: number) => `0000${short.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;

export const FTMS_SERVICE = uuid16(0x1826);
export const FTMS_FEATURE = uuid16(0x2acc);
export const FTMS_INDOOR_BIKE_DATA = uuid16(0x2ad2);
export const FTMS_CONTROL_POINT = uuid16(0x2ad9);
export const FTMS_STATUS = uuid16(0x2ada);

export const HR_SERVICE = uuid16(0x180d);
export const HR_MEASUREMENT = uuid16(0x2a37);

export enum FtmsOpCode {
  RequestControl = 0x00,
  Reset = 0x01,
  SetTargetPower = 0x05,
  StartOrResume = 0x07,
  StopOrPause = 0x08,
  SetIndoorBikeSimulation = 0x11,
  ResponseCode = 0x80,
}

export enum FtmsResult {
  Success = 0x01,
  NotSupported = 0x02,
  InvalidParameter = 0x03,
  OperationFailed = 0x04,
  ControlNotPermitted = 0x05,
}

export interface IndoorBikeData {
  speedKmh?: number;
  cadence?: number;
  distanceM?: number;
  resistance?: number;
  power?: number;
  heartRate?: number;
  elapsedSec?: number;
}

/** Décode une notification Indoor Bike Data (0x2AD2). */
export function parseIndoorBikeData(view: DataView): IndoorBikeData {
  const flags = view.getUint16(0, true);
  let o = 2;
  const out: IndoorBikeData = {};
  const has = (bit: number) => (flags & (1 << bit)) !== 0;

  // Bit 0 « More Data » : quand il vaut 0, la vitesse instantanée est présente.
  if (!has(0)) {
    out.speedKmh = view.getUint16(o, true) / 100;
    o += 2;
  }
  if (has(1)) o += 2; // vitesse moyenne
  if (has(2)) {
    out.cadence = view.getUint16(o, true) / 2;
    o += 2;
  }
  if (has(3)) o += 2; // cadence moyenne
  if (has(4)) {
    out.distanceM = view.getUint16(o, true) | (view.getUint8(o + 2) << 16);
    o += 3;
  }
  if (has(5)) {
    out.resistance = view.getInt16(o, true);
    o += 2;
  }
  if (has(6)) {
    out.power = view.getInt16(o, true);
    o += 2;
  }
  if (has(7)) o += 2; // puissance moyenne
  if (has(8)) o += 5; // énergie (total, par heure, par minute)
  if (has(9)) {
    out.heartRate = view.getUint8(o);
    o += 1;
  }
  if (has(10)) o += 1; // équivalent métabolique
  if (has(11)) {
    out.elapsedSec = view.getUint16(o, true);
    o += 2;
  }
  return out;
}

/** Décode une mesure de fréquence cardiaque (0x2A37). */
export function parseHeartRate(view: DataView): number {
  const flags = view.getUint8(0);
  return (flags & 0x01) !== 0 ? view.getUint16(1, true) : view.getUint8(1);
}

function bytes(...values: number[]): DataView {
  return new DataView(new Uint8Array(values).buffer);
}

export const ftmsCommands = {
  requestControl: () => bytes(FtmsOpCode.RequestControl),
  reset: () => bytes(FtmsOpCode.Reset),
  startOrResume: () => bytes(FtmsOpCode.StartOrResume),

  /** Mode ERG : puissance cible en watts (sint16). */
  setTargetPower(watts: number): DataView {
    const w = Math.max(0, Math.min(2000, Math.round(watts)));
    const view = new DataView(new ArrayBuffer(3));
    view.setUint8(0, FtmsOpCode.SetTargetPower);
    view.setInt16(1, w, true);
    return view;
  },

  /**
   * Mode simulation : pente en %, vent en m/s, coefficient de roulement, coefficient
   * de traînée (kg/m). Une pente nulle donne une résistance libre, dosée aux vitesses.
   */
  setSimulation(gradePct: number, windMs = 0, crr = 0.004, cw = 0.51): DataView {
    const view = new DataView(new ArrayBuffer(7));
    view.setUint8(0, FtmsOpCode.SetIndoorBikeSimulation);
    view.setInt16(1, Math.round(windMs * 1000), true);
    view.setInt16(3, Math.round(Math.max(-40, Math.min(40, gradePct)) * 100), true);
    view.setUint8(5, Math.round(crr * 10000));
    view.setUint8(6, Math.round(cw * 100));
    return view;
  },
};

export interface ControlPointResponse {
  requestOpCode: number;
  result: FtmsResult;
}

export function parseControlPointResponse(view: DataView): ControlPointResponse | null {
  if (view.byteLength < 3 || view.getUint8(0) !== FtmsOpCode.ResponseCode) return null;
  return { requestOpCode: view.getUint8(1), result: view.getUint8(2) };
}
