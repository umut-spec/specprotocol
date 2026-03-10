/**
 * Tab List / Player List Manager
 * 
 * Tracks all players on the server with their info:
 * username, UUID, gamemode, ping, display name, skin textures.
 */

import { TypedEventEmitter } from './utils/events.js';

export interface TabListPlayer {
    uuid: string;
    username: string;
    displayName?: string;
    gameMode: number;
    ping: number;
    listed: boolean;
    properties: Array<{ name: string; value: string; signature?: string }>;
}

export interface TabListEvents {
    'playerJoin': (player: TabListPlayer) => void;
    'playerLeave': (player: TabListPlayer) => void;
    'playerUpdate': (player: TabListPlayer) => void;
}

export class TabList extends TypedEventEmitter<TabListEvents> {
    private players = new Map<string, TabListPlayer>();
    private _header: string = '';
    private _footer: string = '';

    constructor() {
        super();
    }

    /** Get header text */
    get header(): string { return this._header; }
    set header(value: string) { this._header = value; }

    /** Get footer text */
    get footer(): string { return this._footer; }
    set footer(value: string) { this._footer = value; }

    /** Get a player by UUID */
    getPlayer(uuid: string): TabListPlayer | undefined {
        return this.players.get(uuid);
    }

    /** Get a player by username */
    getPlayerByName(username: string): TabListPlayer | undefined {
        for (const player of this.players.values()) {
            if (player.username === username) return player;
        }
        return undefined;
    }

    /** Get all players */
    getAll(): TabListPlayer[] {
        return Array.from(this.players.values());
    }

    /** Get all listed (visible) players */
    getListed(): TabListPlayer[] {
        return this.getAll().filter(p => p.listed);
    }

    /** Number of players */
    get count(): number {
        return this.players.size;
    }

    /** Add or update a player */
    addPlayer(uuid: string, data: Partial<TabListPlayer>): void {
        const existing = this.players.get(uuid);
        if (existing) {
            Object.assign(existing, data);
            this.emit('playerUpdate', existing);
        } else {
            const player: TabListPlayer = {
                uuid,
                username: data.username ?? 'Unknown',
                displayName: data.displayName,
                gameMode: data.gameMode ?? 0,
                ping: data.ping ?? 0,
                listed: data.listed ?? true,
                properties: data.properties ?? [],
            };
            this.players.set(uuid, player);
            this.emit('playerJoin', player);
        }
    }

    /** Update player info */
    updatePlayer(uuid: string, data: Partial<TabListPlayer>): void {
        const player = this.players.get(uuid);
        if (!player) return;
        Object.assign(player, data);
        this.emit('playerUpdate', player);
    }

    /** Remove a player */
    removePlayer(uuid: string): void {
        const player = this.players.get(uuid);
        if (player) {
            this.players.delete(uuid);
            this.emit('playerLeave', player);
        }
    }

    /** Clear all players */
    clear(): void {
        this.players.clear();
    }
}
