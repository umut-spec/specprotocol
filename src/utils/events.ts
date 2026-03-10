import { EventEmitter } from 'events';

/**
 * Typed event emitter for type-safe event handling.
 * Usage:
 *   interface MyEvents {
 *     'chat': (message: string, sender: string) => void;
 *     'spawn': (entityId: number) => void;
 *   }
 *   const emitter = new TypedEventEmitter<MyEvents>();
 *   emitter.on('chat', (msg, sender) => { ... }); // fully typed
 */
export class TypedEventEmitter<
    TEvents extends { [K in keyof TEvents]: (...args: any[]) => void }
> {
    private emitter = new EventEmitter();

    constructor() {
        this.emitter.setMaxListeners(100);
    }

    on<K extends keyof TEvents & string>(event: K, listener: TEvents[K]): this {
        this.emitter.on(event, listener as (...args: any[]) => void);
        return this;
    }

    once<K extends keyof TEvents & string>(event: K, listener: TEvents[K]): this {
        this.emitter.once(event, listener as (...args: any[]) => void);
        return this;
    }

    off<K extends keyof TEvents & string>(event: K, listener: TEvents[K]): this {
        this.emitter.off(event, listener as (...args: any[]) => void);
        return this;
    }

    emit<K extends keyof TEvents & string>(event: K, ...args: Parameters<TEvents[K]>): boolean {
        return this.emitter.emit(event, ...args);
    }

    removeAllListeners<K extends keyof TEvents & string>(event?: K): this {
        this.emitter.removeAllListeners(event);
        return this;
    }

    listenerCount<K extends keyof TEvents & string>(event: K): number {
        return this.emitter.listenerCount(event);
    }
}
