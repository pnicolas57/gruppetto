import { ErrorHandler, Injectable, inject } from '@angular/core';

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  at: string;
  level: LogLevel;
  message: string;
}

const MAX_ENTRIES = 300;

/**
 * Journal en mémoire des événements utiles au diagnostic (capteurs, erreurs).
 * Rien n'est envoyé : il n'apparaît que dans le rapport que l'utilisateur copie.
 */
@Injectable({ providedIn: 'root' })
export class LogService {
  private readonly entries: LogEntry[] = [];

  info(message: string): void {
    this.add('info', message);
  }

  warn(message: string): void {
    this.add('warn', message);
  }

  error(message: string): void {
    this.add('error', message);
  }

  private add(level: LogLevel, message: string): void {
    this.entries.push({ at: new Date().toISOString(), level, message: message.slice(0, 500) });
    if (this.entries.length > MAX_ENTRIES) this.entries.shift();
  }

  recent(count = 120): LogEntry[] {
    return this.entries.slice(-count);
  }
}

/** Les erreurs non gérées vont aussi dans le journal. */
@Injectable()
export class LoggingErrorHandler implements ErrorHandler {
  private readonly log = inject(LogService);

  handleError(error: unknown): void {
    const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    this.log.error(`Erreur non gérée : ${text}`);
    console.error(error);
  }
}
