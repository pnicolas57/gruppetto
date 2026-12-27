import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PREVIEW_SCRIPT, themePreviewTemplate } from './theme-preview';
import { buildThemePrompt } from './theme-prompt';
import {
  OPTIONAL_COLORS,
  REQUIRED_COLORS,
  THEME_FONTS,
  THEME_STYLE_OPTIONS,
  ThemeDoc,
  ThemeStyleKey,
  resolveTheme,
  themeAttrs,
  themeVars,
} from './themes';
import { BUILTIN_THEMES } from './themes-builtin';

const HERE = dirname(fileURLToPath(import.meta.url));
type PreviewFns = {
  resolveTheme: (d: unknown) => unknown;
  themeVars: (t: unknown) => Record<string, string>;
  themeAttrs: (t: unknown) => Record<string, string>;
};
const preview = new Function(`${PREVIEW_SCRIPT}; return { resolveTheme, themeVars, themeAttrs };`)() as PreviewFns;

const MINIMAL: ThemeDoc = {
  format: 'gruppetto-theme',
  version: 1,
  name: 'Essai',
  mode: 'light',
  colors: {
    background: '#f3efe6',
    panel: '#ffffff',
    panelAlt: '#e8e2d4',
    line: '#c9bfa8',
    text: '#22201c',
    muted: '#5b554b',
    accent: '#0f6e5a',
    accentText: '#ffffff',
    sign: '#22201c',
    signText: '#f3efe6',
    danger: '#b3261e',
    dangerText: '#ffffff',
  },
};

/** Variantes : chaque valeur de chaque option de style, avec et sans formes ni police. */
function variants(): ThemeDoc[] {
  const out: ThemeDoc[] = [MINIMAL, { ...MINIMAL, mode: 'dark' }];
  for (const k of Object.keys(THEME_STYLE_OPTIONS) as ThemeStyleKey[]) {
    for (const v of THEME_STYLE_OPTIONS[k]) out.push({ ...MINIMAL, style: { [k]: v }, shape: { radius: 12, cutSize: 6 }, type: { body: 'Rubik' } });
  }
  return out;
}

describe('prompt de création de thème', () => {
  it("l'écran test calcule exactement les mêmes variables que l'appli", () => {
    for (const doc of [...BUILTIN_THEMES.map((b) => b.doc), ...variants()]) {
      const lib = resolveTheme(doc);
      const t = preview.resolveTheme(JSON.parse(JSON.stringify(doc)));
      expect(preview.themeVars(t)).toEqual(themeVars(lib));
      expect(preview.themeAttrs(t)).toEqual(themeAttrs(lib));
    }
  });

  it("l'écran test reprend toutes les règles d'options de l'appli", () => {
    const scss = readFileSync(join(HERE, '../../tablette/src/styles.scss'), 'utf8');
    const selectors = [...new Set([...scss.matchAll(/\[data-[a-z-]+='[a-z]+'\]/g)].map((m) => m[0]))];
    expect(selectors.length).toBeGreaterThanOrEqual(7);
    const html = themePreviewTemplate('{}');
    for (const s of selectors) expect(html).toContain(s);
    for (const v of ['--btn-bg', '--input-bg', '--pin-hole', '--sign-shadow', '--clip', '--fig-scale']) expect(html).toContain(`var(${v})`);
  });

  it('le gabarit contient le thème à modifier, lisible tel quel', () => {
    const json = JSON.stringify(BUILTIN_THEMES[2].doc, null, 2);
    const html = themePreviewTemplate(json);
    const m = /<script id="theme" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
    expect(JSON.parse(m![1])).toEqual(BUILTIN_THEMES[2].doc);
  });

  it('le prompt décrit tout le format et donne les six thèmes en exemple', () => {
    const p = buildThemePrompt('fr');
    for (const k of [...REQUIRED_COLORS, ...OPTIONAL_COLORS]) expect(p).toContain(`- ${k}:`);
    for (const f of Object.keys(THEME_FONTS)) expect(p).toContain(f);
    for (const k of Object.keys(THEME_STYLE_OPTIONS) as ThemeStyleKey[]) expect(p).toContain(`- ${k}: ${THEME_STYLE_OPTIONS[k].join(' | ')}`);
    for (const b of BUILTIN_THEMES) expect(p).toContain(JSON.stringify(b.doc));
    expect(p).toContain('<script id="theme" type="application/json">');
    expect(p).toContain('Talk to me in French');
    expect(buildThemePrompt('de')).toContain('Talk to me in German');
    expect(p.length).toBeLessThan(90_000);
  });
});
