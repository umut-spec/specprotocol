/**
 * Block Finder Utility (Core)
 * 
 * Provides efficient block searching in loaded chunks.
 */

import { World } from './world/world.js';
import { Vec3 } from './utils/vec3.js';

export interface FindBlockOptions {
    /** Block state IDs to search for */
    matching: number | number[];
    /** Maximum distance from origin */
    maxDistance?: number;
    /** Maximum number of results */
    count?: number;
    /** Point to search from (defaults to 0,0,0) */
    point?: Vec3;
}

export interface FoundBlock {
    position: Vec3;
    stateId: number;
    distance: number;
}

/**
 * Find blocks in the loaded world matching criteria.
 * Returns blocks sorted by distance (nearest first).
 */
export function findBlocks(world: World, options: FindBlockOptions): FoundBlock[] {
    const matching = Array.isArray(options.matching) ? new Set(options.matching) : new Set([options.matching]);
    const maxDist = options.maxDistance ?? 64;
    const maxCount = options.count ?? 1;
    const origin = options.point ?? new Vec3(0, 0, 0);

    const results: FoundBlock[] = [];

    // Search in a cube around the origin
    const minX = Math.floor(origin.x - maxDist);
    const maxX = Math.ceil(origin.x + maxDist);
    const minY = Math.max(world.minY, Math.floor(origin.y - maxDist));
    const maxY = Math.min(world.minY + world.worldHeight, Math.ceil(origin.y + maxDist));
    const minZ = Math.floor(origin.z - maxDist);
    const maxZ = Math.ceil(origin.z + maxDist);

    const maxDistSq = maxDist * maxDist;

    for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
            // Check if chunk is loaded first
            const chunkX = Math.floor(x / 16);
            const chunkZ = Math.floor(z / 16);
            if (!world.isChunkLoaded(chunkX, chunkZ)) continue;

            for (let y = minY; y <= maxY; y++) {
                const stateId = world.getBlock(x, y, z);
                if (!matching.has(stateId)) continue;

                // Check distance
                const dx = x + 0.5 - origin.x;
                const dy = y + 0.5 - origin.y;
                const dz = z + 0.5 - origin.z;
                const distSq = dx * dx + dy * dy + dz * dz;
                if (distSq > maxDistSq) continue;

                results.push({
                    position: new Vec3(x, y, z),
                    stateId,
                    distance: Math.sqrt(distSq),
                });
            }
        }
    }

    // Sort by distance
    results.sort((a, b) => a.distance - b.distance);

    // Limit results
    return results.slice(0, maxCount);
}

/**
 * Find the nearest block matching criteria.
 */
export function findBlock(world: World, options: Omit<FindBlockOptions, 'count'>): FoundBlock | null {
    const results = findBlocks(world, { ...options, count: 1 });
    return results[0] ?? null;
}
