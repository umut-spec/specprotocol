/**
 * Boss Bar Manager
 * 
 * Tracks server boss bars (Ender Dragon, Wither, custom).
 */

import { TypedEventEmitter } from './utils/events.js';

export interface BossBar {
    uuid: string;
    title: string;
    health: number; // 0.0 to 1.0
    color: BossBarColor;
    division: BossBarDivision;
    flags: number;
}

export enum BossBarColor {
    PINK = 0,
    BLUE = 1,
    RED = 2,
    GREEN = 3,
    YELLOW = 4,
    PURPLE = 5,
    WHITE = 6,
}

export enum BossBarDivision {
    NONE = 0,
    NOTCHES_6 = 1,
    NOTCHES_10 = 2,
    NOTCHES_12 = 3,
    NOTCHES_20 = 4,
}

export enum BossBarAction {
    ADD = 0,
    REMOVE = 1,
    UPDATE_HEALTH = 2,
    UPDATE_TITLE = 3,
    UPDATE_STYLE = 4,
    UPDATE_FLAGS = 5,
}

export interface BossBarEvents {
    'bossBarAdd': (bar: BossBar) => void;
    'bossBarRemove': (uuid: string) => void;
    'bossBarUpdate': (bar: BossBar) => void;
}

export class BossBarManager extends TypedEventEmitter<BossBarEvents> {
    private bars = new Map<string, BossBar>();

    constructor() {
        super();
    }

    /** Get a boss bar by UUID */
    get(uuid: string): BossBar | undefined {
        return this.bars.get(uuid);
    }

    /** Get all active boss bars */
    getAll(): BossBar[] {
        return Array.from(this.bars.values());
    }

    /** Number of active boss bars */
    get count(): number {
        return this.bars.size;
    }

    /** Handle boss bar packet */
    handleBossBar(uuid: string, action: number, data: any): void {
        switch (action) {
            case BossBarAction.ADD: {
                const bar: BossBar = {
                    uuid,
                    title: data.title ?? '',
                    health: data.health ?? 1.0,
                    color: data.color ?? BossBarColor.PINK,
                    division: data.division ?? BossBarDivision.NONE,
                    flags: data.flags ?? 0,
                };
                this.bars.set(uuid, bar);
                this.emit('bossBarAdd', bar);
                break;
            }
            case BossBarAction.REMOVE:
                this.bars.delete(uuid);
                this.emit('bossBarRemove', uuid);
                break;
            case BossBarAction.UPDATE_HEALTH: {
                const bar = this.bars.get(uuid);
                if (bar) {
                    bar.health = data.health ?? bar.health;
                    this.emit('bossBarUpdate', bar);
                }
                break;
            }
            case BossBarAction.UPDATE_TITLE: {
                const bar = this.bars.get(uuid);
                if (bar) {
                    bar.title = data.title ?? bar.title;
                    this.emit('bossBarUpdate', bar);
                }
                break;
            }
            case BossBarAction.UPDATE_STYLE: {
                const bar = this.bars.get(uuid);
                if (bar) {
                    bar.color = data.color ?? bar.color;
                    bar.division = data.division ?? bar.division;
                    this.emit('bossBarUpdate', bar);
                }
                break;
            }
            case BossBarAction.UPDATE_FLAGS: {
                const bar = this.bars.get(uuid);
                if (bar) {
                    bar.flags = data.flags ?? bar.flags;
                    this.emit('bossBarUpdate', bar);
                }
                break;
            }
        }
    }

    /** Clear all boss bars */
    clear(): void {
        this.bars.clear();
    }
}
