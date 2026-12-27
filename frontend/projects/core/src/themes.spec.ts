import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BUILTIN_THEMES } from './themes-builtin';
import { THEME_FONTS, contrastRatio, extractJson, resolveTheme, themeAttrs, themeVars, validateTheme } from './themes';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Valeurs des variables CSS relevées dans l'appli avant le passage des thèmes au format JSON. */
const REFERENCE: Record<string, Record<string, string>> = JSON.parse(readFileSync(join(HERE, 'themes-reference.json'), 'utf8'));

/** Normalise une valeur CSS (guillemets, zéros, espaces) pour comparer le sens et non l'écriture. */
function norm(v: string): string {
  return v
    .replace(/"/g, "'")
    .replace(/(^|[\s,(])\.(\d)/g, '$10.$2')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s*\)/g, ')')
    .trim()
    .toLowerCase();
}

const MINIMAL = {
  format: 'gruppetto-theme',
  version: 1,
  name: 'Essai',
  mode: 'dark',
  colors: {
    background: '#202830',
    panel: '#2c3640',
    panelAlt: '#3a4652',
    line: '#56626e',
    text: '#f2f4f5',
    muted: '#c2cad1',
    accent: '#ffb000',
    accentText: '#1a1a1a',
    sign: '#f2f4f5',
    signText: '#1a1a1a',
    danger: '#d7263d',
    dangerText: '#ffffff',
  },
};

describe('thèmes JSON', () => {
  for (const { id, doc } of BUILTIN_THEMES) {
    it(`le thème livré ${id} est valide, sans avertissement`, () => {
      const check = validateTheme(JSON.parse(JSON.stringify(doc)));
      expect(check.errors).toEqual([]);
      expect(check.warnings).toEqual([]);
    });

    it(`le thème livré ${id} redonne exactement les variables d'origine`, () => {
      const vars = themeVars(resolveTheme(doc));
      const ref = REFERENCE[id];
      expect(Object.keys(ref).length).toBeGreaterThan(40);
      for (const [k, v] of Object.entries(ref)) expect([k, norm(vars[k] ?? '(absente)')]).toEqual([k, norm(v)]);
    });
  }

  it('chaque thème livré utilise des polices incluses', () => {
    for (const { doc } of BUILTIN_THEMES) {
      expect(THEME_FONTS[doc.type!.body!]).toBeTruthy();
      expect(THEME_FONTS[doc.type!.numbers!]).toBeTruthy();
    }
  });

  it('complète un thème minimal', () => {
    const check = validateTheme(MINIMAL);
    expect(check.errors).toEqual([]);
    const t = resolveTheme(check.doc!);
    expect(Object.values(t.colors).every((c) => typeof c === 'string' && c.length > 0)).toBe(true);
    const vars = themeVars(t);
    expect(Object.values(vars).every((v) => v && !v.includes('undefined'))).toBe(true);
    expect(themeAttrs(t).grade).toBe('panel');
    expect(t.shape.buttonRadius).toBe(t.shape.radius);
  });

  it('lit un fichier entouré de texte ou de ```json', () => {
    const text = 'Voici ton thème :\n```json\n' + JSON.stringify(MINIMAL) + '\n```\nBonne route !';
    expect((extractJson(text) as { name: string }).name).toBe('Essai');
    expect(validateTheme(text).errors).toEqual([]);
  });

  it('refuse le CSS libre, les liens et les valeurs hors limites', () => {
    const bad = JSON.parse(JSON.stringify(MINIMAL));
    bad.colors.background = 'url(https://exemple.org/x.png)';
    bad.colors.accent = 'red; background: url(x)';
    bad.shape = { radius: 400 };
    bad.type = { body: 'Comic Sans MS' };
    bad.style = { grade: 'speedometer' };
    const check = validateTheme(bad);
    expect(check.doc).toBeNull();
    expect(check.errors.length).toBe(5);
  });

  it('refuse un thème illisible pendant l’effort et signale les champs inconnus', () => {
    const low = JSON.parse(JSON.stringify(MINIMAL));
    low.colors.signText = '#e0e0e0';
    low.extra = 1;
    low.colors.glow = '#ffffff';
    const check = validateTheme(low);
    expect(check.doc).toBeNull();
    expect(check.errors.some((e) => e.includes('signText'))).toBe(true);
    expect(check.warnings.length).toBe(2);
  });

  it('calcule le contraste WCAG', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});
