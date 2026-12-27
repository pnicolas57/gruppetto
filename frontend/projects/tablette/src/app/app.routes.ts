import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { HomePage } from './pages/home';
import { DataService } from './services/data.service';

/** Tant que le premier lancement guidé n'est pas terminé, l'accueil y renvoie. */
const onboardedGuard = () => inject(DataService).onboarded() || inject(Router).parseUrl('/bienvenue');

export const routes: Routes = [
  { path: '', component: HomePage, canActivate: [onboardedGuard] },
  { path: 'bienvenue', loadComponent: () => import('./pages/onboarding').then((m) => m.OnboardingPage) },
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
  { path: 'editeur', loadComponent: () => import('./pages/editor').then((m) => m.EditorPage) },
  { path: 'editeur/:id', loadComponent: () => import('./pages/editor').then((m) => m.EditorPage) },
  { path: 'programmes', loadComponent: () => import('./pages/programs').then((m) => m.ProgramsPage) },
  { path: 'programme/:id', loadComponent: () => import('./pages/program').then((m) => m.ProgramPage) },
  {
    path: 'programme-editeur',
    loadComponent: () => import('./pages/program-editor').then((m) => m.ProgramEditorPage),
  },
  {
    path: 'programme-editeur/:id',
    loadComponent: () => import('./pages/program-editor').then((m) => m.ProgramEditorPage),
  },
  { path: 'libre', loadComponent: () => import('./pages/free-ride').then((m) => m.FreeRidePage) },
  { path: 'effort', loadComponent: () => import('./pages/ride').then((m) => m.RidePage) },
  { path: 'circuits', loadComponent: () => import('./pages/circuits').then((m) => m.CircuitsPage) },
  { path: 'circuit-import', loadComponent: () => import('./pages/circuit-import').then((m) => m.CircuitImportPage) },
  { path: 'circuit/:id', loadComponent: () => import('./pages/circuit').then((m) => m.CircuitPage) },
  { path: 'circuit-effort', loadComponent: () => import('./pages/circuit-ride').then((m) => m.CircuitRidePage) },
  { path: 'seance/:id', loadComponent: () => import('./pages/session').then((m) => m.SessionPage) },
  { path: 'historique', loadComponent: () => import('./pages/history').then((m) => m.HistoryPage) },
  { path: 'theme-ia', loadComponent: () => import('./pages/theme-ai').then((m) => m.ThemeAiPage) },
  { path: 'reglages', loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage) },
  { path: '**', redirectTo: '' },
];
