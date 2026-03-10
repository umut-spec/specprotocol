/**
 * Shared types used across modules to avoid circular dependencies.
 */

import type { Vec3 } from './utils/vec3.js';
import type { Entity, EntityManager } from './entity/entity.js';
import type { World } from './world/world.js';
import type { PluginManager } from './plugins/plugin-manager.js';

/**
 * The interface that plugins see when interacting with the Bot.
 * This breaks the circular dependency between bot.ts and plugin files.
 */
export interface BotAPI {
    // Properties
    readonly username: string;
    readonly uuid: string;
    readonly entityId: number;
    readonly health: number;
    readonly food: number;
    readonly saturation: number;
    readonly gameMode: number;
    readonly isAlive: boolean;
    readonly position: Vec3;
    readonly entity: Entity;
    readonly world: World;
    readonly entities: EntityManager;
    readonly plugins: PluginManager;

    // Methods
    sendPacket(packetId: number, data: Buffer): void;
    onPacket(packetId: number, handler: (data: Buffer) => void): void;
    chat(message: string): void;
    attack(entity: Entity): void;
    lookAt(target: Vec3): void;
    disconnect(): void;

    // Events
    on(event: string, listener: (...args: any[]) => void): any;
    once(event: string, listener: (...args: any[]) => void): any;
    emit(event: string, ...args: any[]): boolean;
}
