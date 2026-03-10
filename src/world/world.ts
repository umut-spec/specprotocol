/**
 * World Manager — tracks the entire world state.
 * 
 * Manages chunk columns and provides block access.
 */

import { ChunkColumn } from './block.js';
import { Vec3 } from '../utils/vec3.js';

export class World {
    private chunks = new Map<string, ChunkColumn>();
    public dimension: string = 'minecraft:overworld';
    public difficulty: number = 0;
    public worldAge: bigint = 0n;
    public timeOfDay: bigint = 0n;
    public minY: number = -64;
    public worldHeight: number = 384;
    public seaLevel: number = 63;

    private chunkKey(x: number, z: number): string {
        return `${x},${z}`;
    }

    /**
     * Get or create a chunk column.
     */
    getChunk(chunkX: number, chunkZ: number): ChunkColumn | undefined {
        return this.chunks.get(this.chunkKey(chunkX, chunkZ));
    }

    /**
     * Set a chunk column.
     */
    setChunk(chunkX: number, chunkZ: number, column: ChunkColumn): void {
        this.chunks.set(this.chunkKey(chunkX, chunkZ), column);
    }

    /**
     * Remove a chunk column (when unloaded).
     */
    removeChunk(chunkX: number, chunkZ: number): void {
        this.chunks.delete(this.chunkKey(chunkX, chunkZ));
    }

    /**
     * Get a block state ID at a world position.
     */
    getBlock(x: number, y: number, z: number): number {
        const chunkX = Math.floor(x / 16);
        const chunkZ = Math.floor(z / 16);
        const chunk = this.chunks.get(this.chunkKey(chunkX, chunkZ));
        if (!chunk) return 0;

        // Use local coordinates within the chunk
        const localX = ((x % 16) + 16) % 16;
        const localZ = ((z % 16) + 16) % 16;
        return chunk.getBlock(localX, y, localZ);
    }

    /**
     * Set a block state at a world position.
     */
    setBlock(x: number, y: number, z: number, stateId: number): void {
        const chunkX = Math.floor(x / 16);
        const chunkZ = Math.floor(z / 16);
        let chunk = this.chunks.get(this.chunkKey(chunkX, chunkZ));

        if (!chunk) {
            chunk = new ChunkColumn(chunkX, chunkZ, this.minY, this.worldHeight);
            this.setChunk(chunkX, chunkZ, chunk);
        }

        const localX = ((x % 16) + 16) % 16;
        const localZ = ((z % 16) + 16) % 16;
        chunk.setBlock(localX, y, localZ, stateId);
    }

    /**
     * Get block at Vec3 position (floors coordinates).
     */
    getBlockAt(pos: Vec3): number {
        return this.getBlock(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z));
    }

    /**
     * Check if a chunk is loaded.
     */
    isChunkLoaded(chunkX: number, chunkZ: number): boolean {
        return this.chunks.has(this.chunkKey(chunkX, chunkZ));
    }

    /**
     * Get number of loaded chunks.
     */
    get loadedChunkCount(): number {
        return this.chunks.size;
    }

    /**
     * Clear all chunks (for dimension change).
     */
    clear(): void {
        this.chunks.clear();
    }
}
