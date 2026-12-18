# Consignes pour Claude — dépôt gruppetto

- Réponses et textes de l'interface en français.
- Ne jamais lancer de développement (code, workflows, builds, tags) sans un « go » explicite de Pierre.
- Le suivi du projet (décisions, périmètre des versions) est dans le projet Claude « Application Velo » :
  `claude/suivi_projet_velo.md`.
- Toute logique métier testable va dans `frontend/projects/core` (TypeScript pur, testé avec Vitest).
- Interface : simple, gros éléments tactiles, lisible pendant l'effort (tablette Galaxy Tab A8 en paysage).
- Séances de la bibliothèque : faciles, 20 à 30 min, jamais au-dessus de 75 % FTP (test unitaire dédié).
