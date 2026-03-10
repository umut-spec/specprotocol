/**
 * Block representation.
 */

export interface Block {
    stateId: number;
    x: number;
    y: number;
    z: number;
}

/**
 * Section of a chunk (16x16x16 blocks).
 * Uses a palette-based system matching Minecraft's format.
 */
export class ChunkSection {
    private blockStates: Uint16Array;
    private blockCount: number = 0;

    constructor() {
        this.blockStates = new Uint16Array(16 * 16 * 16);
    }

    private index(x: number, y: number, z: number): number {
        return (y << 8) | (z << 4) | x;
    }

    getBlock(x: number, y: number, z: number): number {
        return this.blockStates[this.index(x & 0xF, y & 0xF, z & 0xF)]!;
    }

    setBlock(x: number, y: number, z: number, stateId: number): void {
        const idx = this.index(x & 0xF, y & 0xF, z & 0xF);
        const old = this.blockStates[idx]!;

        if (old === 0 && stateId !== 0) this.blockCount++;
        else if (old !== 0 && stateId === 0) this.blockCount--;

        this.blockStates[idx] = stateId;
    }

    isEmpty(): boolean {
        return this.blockCount === 0;
    }
}

/**
 * A Chunk Column — 16x384x16 blocks (24 sections for -64 to 319 Y range).
 */
export class ChunkColumn {
    public readonly x: number;
    public readonly z: number;
    private sections: (ChunkSection | null)[];
    private minY: number;
    private sectionCount: number;

    constructor(x: number, z: number, minY: number = -64, worldHeight: number = 384) {
        this.x = x;
        this.z = z;
        this.minY = minY;
        this.sectionCount = worldHeight / 16;
        this.sections = new Array(this.sectionCount).fill(null);
    }

    private sectionIndex(y: number): number {
        return Math.floor((y - this.minY) / 16);
    }

    getBlock(x: number, y: number, z: number): number {
        const secIdx = this.sectionIndex(y);
        if (secIdx < 0 || secIdx >= this.sectionCount) return 0;

        const section = this.sections[secIdx];
        if (!section) return 0;

        return section.getBlock(x, y, z);
    }

    setBlock(x: number, y: number, z: number, stateId: number): void {
        const secIdx = this.sectionIndex(y);
        if (secIdx < 0 || secIdx >= this.sectionCount) return;

        if (!this.sections[secIdx]) {
            if (stateId === 0) return; // No need to create section for air
            this.sections[secIdx] = new ChunkSection();
        }

        this.sections[secIdx]!.setBlock(x, y, z, stateId);
    }

    getSection(index: number): ChunkSection | null {
        return this.sections[index] ?? null;
    }

    setSection(index: number, section: ChunkSection): void {
        this.sections[index] = section;
    }
}
