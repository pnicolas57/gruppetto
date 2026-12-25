# Consignes pour Claude — dépôt gruppetto

- Réponses et textes de l'interface en français.
- Ne jamais lancer de développement (code, workflows, builds, tags) sans un « go » explicite de Pierre.
- Le suivi du projet (décisions, périmètre des versions) est dans le projet Claude « Application Velo » :
  `claude/suivi_projet_velo.md`.
- Toute logique métier testable va dans `frontend/projects/core` (TypeScript pur, testé avec Vitest).
- Interface : simple, gros éléments tactiles, lisible pendant l'effort (tablette Galaxy Tab A8 en paysage).
- Appli universelle : la bibliothèque couvre tous les niveaux (4 niveaux : Facile, Modéré, Soutenu, Difficile).
- Chaque séance fournie a une note de référence attribuée par Claude (`rating`, source « claude ») ;
  l'algorithme `analyzeDifficulty` (core/difficulty.ts) doit retrouver le même niveau (test dédié).
  En ajoutant une séance : la noter, puis vérifier le test ; recalibrer l'algorithme seulement si besoin.
- Identifiants de séances stables : ils serviront aux programmes de plusieurs séances.
- Interface : aussi utilisable sur téléphone (portrait et paysage).
- Thèmes (styles.scss) : « borne » (sombre, par défaut) et « carnet » (Road book, clair), choisis dans
  les réglages. Les écrans n'utilisent que les variables CSS (aucune couleur en dur sauf pentes et
  zones) ; vérifier chaque écran dans les deux thèmes. Polices incluses (@fontsource), pas de réseau.
  Pas de coins arrondis, pas de suites « A · B · C », pas de cartes décoratives.
- Séances perso : format interne `CustomWorkoutDoc` versionné (core/custom-workouts.ts), blocs palier /
  progression / répétitions, notées automatiquement ; l'import de fichiers devra produire ce même format.
  Les séances livrées restent en lecture seule.
- Programmes (core/programs.ts) : semaines de séances désignées par identifiant (séances livrées, perso
  ou tests FTP) ; un seul programme en cours ; programmes livrés en lecture seule, perso au format
  `CustomProgramDoc` versionné. Toute séance référencée par un programme livré doit exister (test dédié).
- Circuits (core/courses.ts, core/physics.ts) : montées célèbres à identifiant stable (profils reconstitués,
  signalés comme tels), circuits générés identifiés par leur code (`COL2-4821`, déterministe : ne jamais
  changer le générateur sans versionner les codes). Pente envoyée au trainer bornée à −10 / +16 % et
  modulée par « pentes ressenties » ; la vitesse est toujours calculée sur la vraie pente.
  Contre-la-montre célèbres (`FAMOUS_CHRONOS`, type `chrono`) : épreuve et temps réel du vainqueur
  (sources publiques), profils reconstitués ; test dédié sur longueurs, sommets et temps.
