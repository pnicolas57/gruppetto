# Gruppetto

Application personnelle d'entraînement sur home trainer **Wahoo Kickr Core** (Bluetooth FTMS), pensée pour une
tablette ou un téléphone Android fixé au vélo : test FTP, séances en mode ERG, sortie libre, historique et export pour Claude.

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

Jusqu'à la V1, on travaille directement sur `main`, sans tag de version : chaque push sur `main` construit
l'APK signé **0.9.N** (N = numéro de build) et remplace la release « dev », marquée comme dernière version.
La tablette la propose dans **Réglages → Rechercher une mise à jour**. Les pull requests construisent seulement
un APK de contrôle. Noter les changements notables dans `CHANGELOG.md`.

Secrets GitHub Actions requis : `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`.
Ne jamais perdre la clé de signature : sans elle, une mise à jour impose de désinstaller l'appli.

## Première installation sur la tablette

1. Sur la tablette, ouvrir https://github.com/pnicolas57/gruppetto/releases/latest/download/gruppetto.apk
   (toujours la dernière version).
2. Ouvrir le fichier, autoriser le navigateur à installer des applications inconnues, installer.
3. Au premier lancement, autoriser l'accès aux « appareils à proximité » (Bluetooth).
