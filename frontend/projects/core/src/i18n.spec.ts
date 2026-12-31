import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FAMOUS_CHRONOS, FAMOUS_CLIMBS, FAMOUS_TRIATHLONS, GENERATED_TYPES } from './courses';
import { IMPORT_ERROR_MESSAGES } from './course-import';
import { DIFFICULTY_LEVELS } from './difficulty';
import { FEELINGS, formatDecimal } from './format';
import { DICTIONARIES, detectLang, hasTranslation, setLang, tr, trLabel } from './i18n';
import { PROGRAMS } from './programs';
import { FTP_TESTS, WORKOUT_TYPE_LABELS, WORKOUTS, freeRideWorkout } from './workouts';
import { ZONES } from './zones';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCES = [HERE, join(HERE, '../../tablette/src/app')];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return p.endsWith('.ts') && !p.endsWith('.spec.ts') && !/i18n-(en|de)\.ts$/.test(p) ? [p] : [];
  });
}

/** Textes passés à t(), tr() ou _t() dans le code (premier argument littéral). */
function codeKeys(): Set<string> {
  const keys = new Set<string>();
  const call = /(?:^|[^\w$.])(?:this\.)?(?:t|tr|_t)\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
  for (const dir of SOURCES) {
    for (const f of files(dir)) {
      // Dans les gabarits Angular (chaînes `…`), l'apostrophe échappée s'écrit \\'.
      for (const m of readFileSync(f, 'utf8').replaceAll("\\\\'", "\\'").matchAll(call)) {
        const key = (m[1] ?? m[2]).replace(/\\(.)/g, '$1');
        if (key) keys.add(key);
      }
    }
  }
  return keys;
}

/** Libellé d'étape : chaque partie, nombres remplacés par {0}, {1}… */
function labelKeys(label: string): string[] {
  return label.split(' · ').map((part) => {
    let i = 0;
    return part.replace(/\d+(?:[.,]\d+)?/g, () => `{${i++}}`);
  });
}

/** Contenu livré : séances, programmes, circuits, niveaux, zones… */
function contentKeys(): Set<string> {
  const keys = new Set<string>();
  const add = (...v: (string | undefined)[]) => v.forEach((s) => s && keys.add(s));
  for (const w of [...WORKOUTS, ...FTP_TESTS, freeRideWorkout(100)]) {
    add(w.name, w.description);
    w.segments.forEach((s) => s.label && add(...labelKeys(s.label)));
  }
  // Libellés des séances perso (custom-workouts.ts, blocksToSegments).
  add('Palier {0} %', '{0} rpm', 'Effort {0}/{1}', 'Récupération', 'Progression', 'Échauffement', 'Retour au calme');
  PROGRAMS.forEach((p) => add(p.name, p.description));
  for (const c of [...FAMOUS_CLIMBS, ...FAMOUS_CHRONOS, ...FAMOUS_TRIATHLONS]) {
    add(c.description);
    if (c.event) add(...labelKeys(c.event));
  }
  GENERATED_TYPES.forEach((t) => add(t.label, t.description));
  add(...Object.values(IMPORT_ERROR_MESSAGES), ...Object.values(WORKOUT_TYPE_LABELS));
  add(...DIFFICULTY_LEVELS.map((l) => l.name), ...ZONES.map((z) => z.name), ...FEELINGS.map((f) => f.label));
  return keys;
}

describe('multilingue', () => {
  const keys = [...new Set([...codeKeys(), ...contentKeys()])].sort();

  it('trouve les textes à traduire', () => {
    expect(keys.length).toBeGreaterThan(300);
    expect(keys).toContain('Démarrer');
  });

  for (const lang of ['en', 'de'] as const) {
    it(`chaque texte a sa traduction (${lang})`, () => {
      const missing = keys.filter((k) => !hasTranslation(k, lang));
      if (process.env['I18N_DUMP']) writeFileSync(`/tmp/i18n-missing-${lang}.json`, JSON.stringify(missing, null, 1));
      expect(missing).toEqual([]);
    });

    it(`les traductions gardent les mêmes paramètres (${lang})`, () => {
      const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
      const bad = Object.entries(DICTIONARIES[lang]).filter(([fr, txt]) => params(fr) !== params(txt));
      expect(bad).toEqual([]);
    });
  }

  it('traduit, garde les paramètres et convertit les nombres', () => {
    setLang('en');
    expect(tr('Démarrer')).not.toBe('Démarrer');
    expect(trLabel('Série 2/3 · Effort')).toBe(`${tr('Série {0}/{1}').replace('{0}', '2').replace('{1}', '3')} · ${tr('Effort')}`);
    expect(formatDecimal(2.5, 1)).toBe('2.5');
    setLang('de');
    expect(formatDecimal(2.5, 1)).toBe('2,5');
    expect(tr('texte inconnu')).toBe('texte inconnu');
    setLang('fr');
    expect(tr('FTP enregistrée : {w} W. Les zones et les séances sont recalculées.', { w: 250 })).toContain('250 W');
  });

  it('choisit la langue de l’appareil', () => {
    expect(detectLang(['de-DE', 'en'])).toBe('de');
    expect(detectLang(['fr-CA'])).toBe('fr');
    expect(detectLang(['es-ES', 'it'])).toBe('en');
  });
});
