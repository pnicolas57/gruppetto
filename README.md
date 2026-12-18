# Gruppetto

Application personnelle d'entraînement sur home trainer **Wahoo Kickr Core** (Bluetooth FTMS), pensée pour une
tablette Android fixée au vélo : test FTP, séances en mode ERG, sortie libre, historique et export pour Claude.

## Contenu du dépôt

| Dossier | Rôle |
|---|---|
| `frontend/projects/core` | Librairie partagée (TypeScript pur) : modèle, zones, NP/IF/TSS, séances, tests FTP, protocole FTMS, export texte. |
| `frontend/projects/tablette` | App tablette (Angular 22 + Capacitor 9). |
| `frontend/android` | Projet Android généré par Capacitor (+ plugin natif de mise à jour). |
| `.github/workflows/android.yml` | Build, tests, APK signé et GitHub Release sur tag `vX.Y.Z`. |

À venir : `frontend/projects/web` (app web) et `backend/` (Spring Boot) en V3.

## Développement

Node 24 et Java 21 requis.

```bash
cd frontend
npm ci
npm run test:core        # tests de la librairie partagée
npx ng serve             # app dans le navigateur, capteurs simulés
```

Dans le navigateur, le Kickr et la ceinture sont simulés. Depuis la console :
`gruppettoSim.cadence = 0` simule l'arrêt du pédalage, `gruppettoSim.freePower = 200` règle la puissance en effort libre.

## Publier une version

1. Ajouter **en tête** de `CHANGELOG.md` une section `## vX.Y.Z` décrivant les changements.
2. Pousser ce commit sur `main`.
3. Si cette version n'est pas encore publiée, le workflow construit l'APK signé, crée le tag et la release ;
   la tablette la propose dans **Réglages → Rechercher une mise à jour**. Sinon, il construit seulement un APK de contrôle.

Secrets GitHub Actions requis : `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`.
Ne jamais perdre la clé de signature : sans elle, une mise à jour impose de désinstaller l'appli.

## Première installation sur la tablette

1. Sur la tablette, ouvrir https://github.com/pnicolas57/gruppetto/releases/latest/download/gruppetto.apk
   (toujours la dernière version).
2. Ouvrir le fichier, autoriser le navigateur à installer des applications inconnues, installer.
3. Au premier lancement, autoriser l'accès aux « appareils à proximité » (Bluetooth).
