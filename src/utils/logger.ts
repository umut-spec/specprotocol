export enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3,
    NONE = 4,
}

export class Logger {
    private level: LogLevel;
    private prefix: string;

    constructor(prefix: string, level: LogLevel = LogLevel.INFO) {
        this.prefix = prefix;
        this.level = level;
    }

    setLevel(level: LogLevel): void {
        this.level = level;
    }

    debug(message: string, ...args: unknown[]): void {
        if (this.level <= LogLevel.DEBUG) {
            console.debug(`[${this.timestamp()}] [DEBUG] [${this.prefix}]`, message, ...args);
        }
    }

    info(message: string, ...args: unknown[]): void {
        if (this.level <= LogLevel.INFO) {
            console.info(`[${this.timestamp()}] [INFO] [${this.prefix}]`, message, ...args);
        }
    }

    warn(message: string, ...args: unknown[]): void {
        if (this.level <= LogLevel.WARN) {
            console.warn(`[${this.timestamp()}] [WARN] [${this.prefix}]`, message, ...args);
        }
    }

    error(message: string, ...args: unknown[]): void {
        if (this.level <= LogLevel.ERROR) {
            console.error(`[${this.timestamp()}] [ERROR] [${this.prefix}]`, message, ...args);
        }
    }

    private timestamp(): string {
        return new Date().toISOString();
    }
}
