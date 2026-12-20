import { ApplicationConfig, ErrorHandler, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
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
      await data.init();
      void device.init();
      void sensors.start();
      void update.init();
    }),
  ],
};
