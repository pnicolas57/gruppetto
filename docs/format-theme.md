# Format des thèmes Gruppetto (`gruppetto-theme`, version 1)

Un thème est un fichier JSON importé dans **Réglages → Apparence → Créer un thème avec une IA** (fonction Pro).
Les six thèmes livrés (Borne, Road book, Galet, Vélodrome, Dossard, Topo) sont eux-mêmes écrits dans ce format
(`frontend/projects/core/src/themes-builtin.ts`) : tout ce qu'ils font, un fichier importé peut le faire.

La référence complète (chaque champ, chaque valeur permise) est le **prompt** que l'appli copie : il est généré à
partir du code (`core/theme-prompt.ts`) et ne peut donc pas être en décalage avec l'appli. Ce document en donne
l'essentiel.

## Structure

```json
{
  "format": "gruppetto-theme",
  "version": 1,
  "name": "Pavés du Nord",
  "description": "Une phrase, facultative.",
  "mode": "dark",
  "colors": { "background": "#2b2925", "panel": "#3a3732", "...": "..." },
  "shape": { "radius": 6, "capSize": 12 },
  "type": { "body": "Barlow", "numbers": "Big Shoulders Display" },
  "style": { "grade": "bornes", "profile": "ski" },
  "swatches": ["#2b2925", "#e9e2d3", "#8a6440"]
}
```

- **colors** : 12 couleurs obligatoires (`background`, `panel`, `panelAlt`, `line`, `text`, `muted`, `accent`,
  `accentText`, `sign`, `signText`, `danger`, `dangerText`) et 36 facultatives, déduites des obligatoires si elles
  manquent (encadrés, graphiques, profils, cadran, boutons à contour, trous d'épingle, lignes de piste, courbes de
  niveau…). Formats acceptés : `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `transparent`.
- **shape** : nombres bornés (arrondis, épaisseurs, bandeau des panneaux, coins coupés…).
- **type** : polices parmi les 8 incluses dans l'appli (hors ligne), largeur et graisse des titres et des chiffres,
  taille des gros chiffres.
- **style** : choix fermés.
  - `surfaces` : cartes ou filets (Road book) ;
  - `buttons` : pleins ou à contour ;
  - `press` : appui qui éclaircit ou qui remplit ;
  - `spacing` : normal ou large ;
  - `sign` : panneaux rectangulaires ou ovales ;
  - `signCap` : bandeau couleur de zone ou couleur de l'encre ;
  - `signDecor` : aucun, trous d'épingle, lignes de piste ;
  - `grade` : pente en panneau, en cadran ou en bornes kilométriques ;
  - `profile` : couleurs de pente, hachures, deux tons, teintes d'altitude ;
  - `pattern` : aucun ou courbes de niveau.

## Ce qui est refusé

Pas de CSS libre, pas de lien, pas d'image, pas de police extérieure : seulement des couleurs, des nombres dans leurs
limites et des valeurs listées. Les couleurs des zones et des pentes ne se modifient pas.

**Contraste** (WCAG), calculé à l'import :
- refusé sous 3:1 ;
- avertissement sous le minimum conseillé, c'est-à-dire 4,5:1 pour `text`/`background`, `text`/`panel` et
  `signText`/`sign`, et 3:1 pour `accentText`/`accent`, `dangerText`/`danger` et `muted`/`panel`.

## Écran test

Le prompt contient un gabarit HTML : l'IA n'y change que le JSON et l'affiche pour montrer le thème avant de donner le
fichier. Son script calcule les mêmes variables que l'appli, et ses règles de style reprennent celles de l'appli
(test `theme-prompt.spec.ts`).
