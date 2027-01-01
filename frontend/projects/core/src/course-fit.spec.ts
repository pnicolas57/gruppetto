import { describe, expect, it } from 'vitest';
import { isFitFile, parseFitFile } from './course-fit';
import { CourseImportError, importCourseFile, parseTrackData } from './course-import';
import { courseStats } from './courses';
import { customToCourse } from './course-import';

/** Petit écrivain FIT pour les tests : messages définis puis données, en petit ou grand boutiste. */
class FitWriter {
  private readonly body: number[] = [];

  define(local: number, global: number, fields: [num: number, size: number, type: number][], opts: { bigEndian?: boolean; dev?: number[] } = {}): void {
    const le = !opts.bigEndian;
    this.body.push(0x40 | (opts.dev ? 0x20 : 0) | local, 0, le ? 0 : 1, ...u16(global, le), fields.length);
    for (const f of fields) this.body.push(f[0], f[1], f[2]);
    if (opts.dev) {
      this.body.push(opts.dev.length);
      for (const size of opts.dev) this.body.push(0, size, 0);
    }
  }

  data(local: number, bytes: number[], compressed = false): void {
    this.body.push(compressed ? 0x80 | (local << 5) | 3 : local, ...bytes);
  }

  build(): Uint8Array {
    const header = [14, 0x20, ...u16(2140, true), ...u32(this.body.length, true), 0x2e, 0x46, 0x49, 0x54, 0, 0];
    return new Uint8Array([...header, ...this.body, 0, 0]);
  }
}

function u16(v: number, le: boolean): number[] {
  const b = [v & 0xff, (v >> 8) & 0xff];
  return le ? b : b.reverse();
}
function u32(v: number, le: boolean): number[] {
  const b = [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
  return le ? b : b.reverse();
}
const semi = (deg: number) => Math.round((deg / 180) * 2 ** 31);
const s32 = (v: number, le: boolean) => u32(v >>> 0, le);
const str = (s: string, size: number) => {
  const b = [...new TextEncoder().encode(s)].slice(0, size - 1);
  return [...b, ...new Array(size - b.length).fill(0)];
};

/** Montée de `km` km à `pct` % vers le nord, un point tous les 20 m. */
function climbPoints(km: number, pct: number): [lat: number, lon: number, ele: number][] {
  const out: [number, number, number][] = [];
  for (let d = 0; d <= km * 1000; d += 20) out.push([46.5 + d / 111_195, -1.78, 10 + (d * pct) / 100]);
  return out;
}

describe('import FIT', () => {
  it('lit un parcours FIT : nom, positions, altitude améliorée', () => {
    const w = new FitWriter();
    w.define(0, 31, [[5, 16, 7]]);
    w.data(0, str('Col de test', 16));
    // record : lat, lon, altitude (invalide), enhanced_altitude.
    w.define(1, 20, [[0, 4, 0x85], [1, 4, 0x85], [2, 2, 0x84], [78, 4, 0x86]]);
    for (const [lat, lon, ele] of climbPoints(3, 6)) {
      w.data(1, [...s32(semi(lat), true), ...s32(semi(lon), true), 0xff, 0xff, ...u32(Math.round((ele + 500) * 5), true)]);
    }
    const bytes = w.build();
    expect(isFitFile(bytes)).toBe(true);
    const track = parseFitFile(bytes);
    expect(track.format).toBe('fit');
    expect(track.name).toBe('Col de test');
    expect(track.points.length).toBe(151);
    expect(track.points[0].lat).toBeCloseTo(46.5, 5);
    expect(track.points.at(-1)!.ele).toBeCloseTo(190, 1);

    const doc = importCourseFile(bytes, 'col.fit', 'perso-test');
    expect(doc.name).toBe('Col de test');
    expect(doc.source.format).toBe('fit');
    const st = courseStats(customToCourse(doc));
    expect(Math.abs(st.distanceM - 3000)).toBeLessThan(20);
    expect(Math.abs(st.gainM - 180)).toBeLessThan(15);
  });

  it('gère le grand boutiste, les horodatages compressés, les champs développeur et l’altitude simple', () => {
    const w = new FitWriter();
    // file_id sans intérêt, à ignorer.
    w.define(0, 0, [[0, 1, 0]]);
    w.data(0, [4]);
    w.define(2, 20, [[0, 4, 0x85], [1, 4, 0x85], [2, 2, 0x84]], { bigEndian: true, dev: [2, 1] });
    let i = 0;
    for (const [lat, lon, ele] of climbPoints(1, 4)) {
      w.data(2, [...s32(semi(lat), false), ...s32(semi(lon), false), ...u16(Math.round((ele + 500) * 5), false), 9, 9, 9], i++ % 2 === 1);
    }
    // Un point sans position (0x7FFFFFFF) est ignoré.
    w.data(2, [0x7f, 0xff, 0xff, 0xff, 0x7f, 0xff, 0xff, 0xff, 0xff, 0xff, 0, 0, 0]);
    const track = parseTrackData(w.build());
    expect(track.points.length).toBe(51);
    expect(track.points[25].ele).toBeCloseTo(30, 1);
    expect(track.name).toBeNull();
    expect(importCourseFile(w.build(), 'sortie_du_dimanche.fit', 'perso-x').name).toBe('sortie du dimanche');
  });

  it('refuse une sortie sans GPS et un fichier abîmé, avec un message clair', () => {
    const indoor = new FitWriter();
    indoor.define(0, 20, [[2, 2, 0x84], [7, 2, 0x84]]); // altitude et puissance, pas de position
    for (let k = 0; k < 50; k++) indoor.data(0, [...u16(2600, true), ...u16(200, true)]);
    expect(() => importCourseFile(indoor.build(), 'home-trainer.fit', 'p')).toThrowError(CourseImportError);
    try {
      importCourseFile(indoor.build(), 'home-trainer.fit', 'p');
    } catch (e) {
      expect((e as CourseImportError).code).toBe('sans-gps');
    }

    const broken = new FitWriter();
    broken.define(0, 20, [[0, 4, 0x85], [1, 4, 0x85]]);
    broken.data(0, [1, 2, 3, 4, 5, 6, 7, 8]);
    const bytes = broken.build();
    bytes[bytes.length - 11] = 0x05; // en-tête du dernier message remplacé par un type local jamais défini
    try {
      importCourseFile(bytes, 'abime.fit', 'p');
      expect.unreachable();
    } catch (e) {
      expect((e as CourseImportError).code).toBe('fit-abime');
    }
  });

  it('lit toujours les GPX donnés en octets', () => {
    const gpx = `<?xml version="1.0"?><gpx><trk><name>Boucle</name><trkseg>${climbPoints(2, 3)
      .map(([lat, lon, ele]) => `<trkpt lat="${lat}" lon="${lon}"><ele>${ele}</ele></trkpt>`)
      .join('')}</trkseg></trk></gpx>`;
    const doc = importCourseFile(new TextEncoder().encode(gpx), 'boucle.gpx', 'p');
    expect(doc.source.format).toBe('gpx');
    expect(doc.name).toBe('Boucle');
  });
});
