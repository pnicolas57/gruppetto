import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { CourseImportError, CustomCourseDoc, importCourseFile, tr, IMPORT_ERROR_MESSAGES } from '@gruppetto/core';
import { DataService } from './data.service';
import { LogService } from './log.service';
import { newId } from './storage';

/** Fichier reçu d'une autre appli (« Ouvrir avec Gruppetto »), lu par le plugin natif IncomingFilePlugin.java. */
interface IncomingFile {
  name: string;
  /** Contenu du fichier en base64 (les FIT sont binaires). */
  data: string;
}

interface IncomingFilePlugin {
  take(): Promise<{ file: IncomingFile | null }>;
  addListener(event: 'file', cb: (f: IncomingFile) => void): Promise<{ remove: () => Promise<void> }>;
}

const IncomingFile = registerPlugin<IncomingFilePlugin>('IncomingFile');

/** Octets d'un contenu base64. */
function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const isGzip = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

/** Décompresse un fichier .gz (les fichiers d'origine de Strava sont souvent en .fit.gz). */
async function gunzip(b: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Taille maximale d'un fichier de circuit (un GPX de 400 km pèse rarement plus de 15 Mo). */
const MAX_BYTES = 25 * 1024 * 1024;

/** Import de circuits depuis un fichier GPX, TCX ou FIT : lecture, aperçu, puis enregistrement. */
@Injectable({ providedIn: 'root' })
export class CourseImportService {
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly log = inject(LogService);

  /** Circuit lu, en attente de validation sur l'écran d'aperçu. */
  readonly pending = signal<CustomCourseDoc | null>(null);
  readonly error = signal<string | null>(null);

  /** Écoute les fichiers ouverts depuis une autre appli (Android). */
  async listenIncoming(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await IncomingFile.addListener('file', (f) => void this.fromBytes(fromBase64(f.data), f.name));
      const { file } = await IncomingFile.take();
      if (file) await this.fromBytes(fromBase64(file.data), file.name);
    } catch (e) {
      this.log.warn(`Réception de fichier indisponible : ${String(e)}`);
    }
  }

  async fromFile(file: File): Promise<void> {
    if (file.size > MAX_BYTES) {
      this.fail(tr('Ce fichier est trop volumineux pour un circuit (plus de 25 Mo).'));
      return;
    }
    await this.fromBytes(new Uint8Array(await file.arrayBuffer()), file.name);
  }

  /** Fichier GPX, TCX ou FIT, éventuellement compressé en .gz (export d'archive Strava). */
  async fromBytes(raw: Uint8Array, fileName: string): Promise<void> {
    this.error.set(null);
    try {
      const bytes = isGzip(raw) ? await gunzip(raw) : raw;
      const doc = importCourseFile(bytes, fileName || 'circuit.gpx', `perso-${newId()}`);
      this.pending.set(doc);
      this.log.info(`Circuit lu : ${fileName}, ${doc.points.length} points de profil`);
    } catch (e) {
      this.fail(e instanceof CourseImportError ? tr(IMPORT_ERROR_MESSAGES[e.code]) : tr("Ce fichier n'a pas pu être lu."));
      this.log.warn(`Import de circuit refusé (${fileName}) : ${String(e)}`);
    }
    await this.router.navigateByUrl('/circuit-import');
  }

  private fail(message: string): void {
    this.pending.set(null);
    this.error.set(message);
  }

  async save(doc: CustomCourseDoc): Promise<void> {
    await this.data.saveCustomCourse(doc);
    this.pending.set(null);
    await this.router.navigate(['/circuit', doc.id], { replaceUrl: true });
  }

  cancel(): void {
    this.pending.set(null);
    this.error.set(null);
    void this.router.navigateByUrl('/circuits', { replaceUrl: true });
  }
}
