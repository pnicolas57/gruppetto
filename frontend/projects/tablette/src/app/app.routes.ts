import { Routes } from '@angular/router';
import { HomePage } from './pages/home';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'capteurs', loadComponent: () => import('./pages/sensors').then((m) => m.SensorsPage) },
  {
    path: 'seances',
    loadComponent: () => import('./pages/workouts').then((m) => m.WorkoutsPage),
    data: { mode: 'seances' },
  },
  {
    path: 'tests',
    loadComponent: () => import('./pages/workouts').then((m) => m.WorkoutsPage),
    data: { mode: 'tests' },
  },
  { path: 'libre', loadComponent: () => import('./pages/free-ride').then((m) => m.FreeRidePage) },
  { path: 'effort', loadComponent: () => import('./pages/ride').then((m) => m.RidePage) },
  { path: 'seance/:id', loadComponent: () => import('./pages/session').then((m) => m.SessionPage) },
  { path: 'historique', loadComponent: () => import('./pages/history').then((m) => m.HistoryPage) },
  { path: 'reglages', loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage) },
  { path: '**', redirectTo: '' },
];
