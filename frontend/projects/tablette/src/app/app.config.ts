import { ApplicationConfig, ErrorHandler, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { CourseImportService } from './services/course-import.service';
import { DataService } from './services/data.service';
import { DeviceService } from './services/device.service';
import { LoggingErrorHandler } from './services/log.service';
import { SensorsService } from './services/sensors.service';
import { UpdateService } from './services/update.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: LoggingErrorHandler },
    provideRouter(routes, withComponentInputBinding(), withHashLocation()),
    provideAppInitializer(async () => {
      const data = inject(DataService);
      const sensors = inject(SensorsService);
      const device = inject(DeviceService);
      const update = inject(UpdateService);
      const courseImport = inject(CourseImportService);
      await data.init();
      void device.init();
      void sensors.start();
      void update.init();
      // Après la première navigation : un fichier ouvert depuis une autre appli mène à l'aperçu d'import.
      setTimeout(() => void courseImport.listenIncoming(), 800);
    }),
  ],
};
