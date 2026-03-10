/**
 * 3D Vector class for Minecraft coordinates.
 */
export class Vec3 {
    constructor(
        public x: number,
        public y: number,
        public z: number
    ) { }

    add(other: Vec3): Vec3 {
        return new Vec3(this.x + other.x, this.y + other.y, this.z + other.z);
    }

    subtract(other: Vec3): Vec3 {
        return new Vec3(this.x - other.x, this.y - other.y, this.z - other.z);
    }

    scale(scalar: number): Vec3 {
        return new Vec3(this.x * scalar, this.y * scalar, this.z * scalar);
    }

    length(): number {
        return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
    }

    distanceTo(other: Vec3): number {
        return this.subtract(other).length();
    }

    normalize(): Vec3 {
        const len = this.length();
        if (len === 0) return new Vec3(0, 0, 0);
        return this.scale(1 / len);
    }

    dot(other: Vec3): number {
        return this.x * other.x + this.y * other.y + this.z * other.z;
    }

    cross(other: Vec3): Vec3 {
        return new Vec3(
            this.y * other.z - this.z * other.y,
            this.z * other.x - this.x * other.z,
            this.x * other.y - this.y * other.x
        );
    }

    floor(): Vec3 {
        return new Vec3(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z));
    }

    equals(other: Vec3): boolean {
        return this.x === other.x && this.y === other.y && this.z === other.z;
    }

    clone(): Vec3 {
        return new Vec3(this.x, this.y, this.z);
    }

    toString(): string {
        return `Vec3(${this.x}, ${this.y}, ${this.z})`;
    }

    toArray(): [number, number, number] {
        return [this.x, this.y, this.z];
    }

    static from(arr: [number, number, number]): Vec3 {
        return new Vec3(arr[0], arr[1], arr[2]);
    }

    static zero(): Vec3 {
        return new Vec3(0, 0, 0);
    }
}
