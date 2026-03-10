/**
 * Entity representation in the Minecraft world.
 */

import { Vec3 } from '../utils/vec3.js';

export enum EntityType {
    PLAYER = 'player',
    MOB = 'mob',
    OBJECT = 'object',
    UNKNOWN = 'unknown',
}

export interface EntityMetadata {
    [key: number]: unknown;
}

export class Entity {
    public id: number;
    public uuid: string;
    public type: number;
    public entityType: EntityType;
    public position: Vec3;
    public velocity: Vec3;
    public yaw: number;
    public pitch: number;
    public headYaw: number;
    public onGround: boolean;
    public metadata: EntityMetadata;
    public name?: string;

    constructor(
        id: number,
        uuid: string,
        type: number,
        position: Vec3 = Vec3.zero(),
    ) {
        this.id = id;
        this.uuid = uuid;
        this.type = type;
        this.entityType = EntityType.UNKNOWN;
        this.position = position;
        this.velocity = Vec3.zero();
        this.yaw = 0;
        this.pitch = 0;
        this.headYaw = 0;
        this.onGround = true;
        this.metadata = {};
    }

    /**
     * Distance to another entity.
     */
    distanceTo(other: Entity): number {
        return this.position.distanceTo(other.position);
    }

    /**
     * Distance to a position.
     */
    distanceToPosition(pos: Vec3): number {
        return this.position.distanceTo(pos);
    }
}

/**
 * Player entity with additional player-specific data.
 */
export class PlayerEntity extends Entity {
    public username: string;
    public gameMode: number;
    public ping: number;
    public displayName?: string;

    constructor(id: number, uuid: string, username: string, position: Vec3 = Vec3.zero()) {
        super(id, uuid, 0, position);
        this.entityType = EntityType.PLAYER;
        this.username = username;
        this.gameMode = 0;
        this.ping = 0;
    }
}

/**
 * Entity Manager — tracks all entities in the world.
 */
export class EntityManager {
    private entities = new Map<number, Entity>();
    private playersByUUID = new Map<string, PlayerEntity>();

    add(entity: Entity): void {
        this.entities.set(entity.id, entity);
        if (entity instanceof PlayerEntity) {
            this.playersByUUID.set(entity.uuid, entity);
        }
    }

    get(id: number): Entity | undefined {
        return this.entities.get(id);
    }

    getByUUID(uuid: string): Entity | undefined {
        for (const entity of this.entities.values()) {
            if (entity.uuid === uuid) return entity;
        }
        return undefined;
    }

    getPlayer(uuid: string): PlayerEntity | undefined {
        return this.playersByUUID.get(uuid);
    }

    remove(id: number): void {
        const entity = this.entities.get(id);
        if (entity) {
            if (entity instanceof PlayerEntity) {
                this.playersByUUID.delete(entity.uuid);
            }
            this.entities.delete(id);
        }
    }

    removeMultiple(ids: number[]): void {
        for (const id of ids) {
            this.remove(id);
        }
    }

    getAll(): Entity[] {
        return Array.from(this.entities.values());
    }

    getAllPlayers(): PlayerEntity[] {
        return Array.from(this.playersByUUID.values());
    }

    /**
     * Get nearest entity to a position.
     */
    getNearestTo(pos: Vec3, filter?: (entity: Entity) => boolean): Entity | undefined {
        let nearest: Entity | undefined;
        let minDist = Infinity;

        for (const entity of this.entities.values()) {
            if (filter && !filter(entity)) continue;
            const dist = entity.position.distanceTo(pos);
            if (dist < minDist) {
                minDist = dist;
                nearest = entity;
            }
        }

        return nearest;
    }

    /**
     * Get all entities within a radius.
     */
    getEntitiesInRadius(pos: Vec3, radius: number, filter?: (entity: Entity) => boolean): Entity[] {
        const result: Entity[] = [];
        const radiusSq = radius * radius;

        for (const entity of this.entities.values()) {
            if (filter && !filter(entity)) continue;
            const diff = entity.position.subtract(pos);
            const distSq = diff.x * diff.x + diff.y * diff.y + diff.z * diff.z;
            if (distSq <= radiusSq) {
                result.push(entity);
            }
        }

        return result;
    }

    clear(): void {
        this.entities.clear();
        this.playersByUUID.clear();
    }
}
