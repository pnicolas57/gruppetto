import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { StatusBar } from '@capacitor/status-bar';
import { Clipboard } from '@capacitor/clipboard';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { FilePicker } from '@capawesome/capacitor-file-picker';

/** Fonctions propres à la tablette : écran allumé, plein écran, presse-papiers, fichiers. */
@Injectable({ providedIn: 'root' })
export class DeviceService {
  readonly native = Capacitor.isNativePlatform();

  async init(): Promise<void> {
    if (!this.native) return;
    try {
      await KeepAwake.keepAwake();
      await StatusBar.hide();
    } catch {
      /* non bloquant */
    }
  }

  async copy(text: string): Promise<void> {
    if (this.native) await Clipboard.write({ string: text });
    else await navigator.clipboard.writeText(text);
  }

  /** Ouvre le menu de partage Android avec un texte (mail, messagerie…). Renvoie false si indisponible. */
  async shareText(title: string, text: string): Promise<boolean> {
    try {
      if (this.native) {
        await Share.share({ title, text, dialogTitle: title });
        return true;
      }
      if (navigator.share) {
        await navigator.share({ title, text });
        return true;
      }
    } catch {
      /* partage annulé */
    }
    return false;
  }

  /** Enregistre un fichier JSON et ouvre le menu de partage (Drive, mail, Fichiers…). */
  async shareJson(fileName: string, content: string, title = 'Sauvegarde Gruppetto'): Promise<void> {
    if (!this.native) {
      const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const written = await Filesystem.writeFile({
      path: fileName,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title, files: [written.uri] });
  }

  /** Enregistre un fichier binaire (FIT…) et ouvre le menu de partage ; téléchargement dans un navigateur. */
  async shareFile(fileName: string, bytes: Uint8Array, mime: string, title: string): Promise<void> {
    if (!this.native) {
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const written = await Filesystem.writeFile({ path: fileName, data: btoa(bin), directory: Directory.Cache });
    await Share.share({ title, files: [written.uri] });
  }

  /** Choisit un fichier JSON et renvoie son contenu (null si annulé). */
  async pickJson(): Promise<string | null> {
    if (!this.native) {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/json,.json';
        input.onchange = async () => resolve(input.files?.[0] ? await input.files[0].text() : null);
        input.click();
      });
    }
    try {
      const res = await FilePicker.pickFiles({ types: ['application/json'], limit: 1, readData: true });
      const file = res.files[0];
      if (!file?.data) return null;
      const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    } catch {
      return null;
    }
  }
}
