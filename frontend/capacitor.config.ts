import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'fr.pnicolas57.gruppetto',
  appName: 'Gruppetto',
  webDir: 'dist/tablette/browser',
  android: {
    // Permet de diagnostiquer l'appli depuis chrome://inspect si besoin.
    webContentsDebuggingEnabled: true,
  },
  plugins: {
    CapacitorSQLite: {
      androidIsEncryption: false,
    },
    BluetoothLe: {
      displayStrings: {
        scanning: 'Recherche…',
        cancel: 'Annuler',
        availableDevices: 'Appareils disponibles',
        noDeviceFound: 'Aucun appareil trouvé',
      },
    },
  },
};

export default config;
