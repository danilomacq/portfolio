import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'oDanilo.dev',
    loadComponent: () =>
      import('./pages/home/home.component').then((m) => m.HomeComponent),
  },
  {
    // Project pages: share the slim header with the logo linking back home.
    path: '',
    loadComponent: () =>
      import('./layouts/project-layout/project-layout.component').then(
        (m) => m.ProjectLayoutComponent
      ),
    children: [
      {
        path: 'give-me-cute-animals',
        title: 'give me cute animals',
        loadComponent: () =>
          import(
            './pages/give-me-cute-animals/give-me-cute-animals.component'
          ).then((m) => m.GiveMeCuteAnimalsComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
