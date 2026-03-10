import { describe, it, expect } from 'vitest';
import { Vec3 } from '../../src/utils/vec3.js';

describe('Vec3', () => {
    it('should create a vector', () => {
        const v = new Vec3(1, 2, 3);
        expect(v.x).toBe(1);
        expect(v.y).toBe(2);
        expect(v.z).toBe(3);
    });

    it('should add vectors', () => {
        const a = new Vec3(1, 2, 3);
        const b = new Vec3(4, 5, 6);
        const result = a.add(b);
        expect(result).toEqual(new Vec3(5, 7, 9));
    });

    it('should subtract vectors', () => {
        const a = new Vec3(10, 20, 30);
        const b = new Vec3(3, 5, 7);
        const result = a.subtract(b);
        expect(result).toEqual(new Vec3(7, 15, 23));
    });

    it('should calculate distance', () => {
        const a = new Vec3(0, 0, 0);
        const b = new Vec3(3, 4, 0);
        expect(a.distanceTo(b)).toBe(5);
    });

    it('should normalize', () => {
        const v = new Vec3(0, 0, 5);
        const n = v.normalize();
        expect(n.x).toBeCloseTo(0);
        expect(n.y).toBeCloseTo(0);
        expect(n.z).toBeCloseTo(1);
    });

    it('should floor coordinates', () => {
        const v = new Vec3(1.7, -2.3, 3.9);
        const f = v.floor();
        expect(f).toEqual(new Vec3(1, -3, 3));
    });

    it('should handle zero vector normalization', () => {
        const v = Vec3.zero();
        const n = v.normalize();
        expect(n).toEqual(new Vec3(0, 0, 0));
    });

    it('should compute dot product', () => {
        const a = new Vec3(1, 0, 0);
        const b = new Vec3(0, 1, 0);
        expect(a.dot(b)).toBe(0); // Perpendicular
    });

    it('should compute cross product', () => {
        const a = new Vec3(1, 0, 0);
        const b = new Vec3(0, 1, 0);
        const cross = a.cross(b);
        expect(cross).toEqual(new Vec3(0, 0, 1));
    });

    it('should convert to/from array', () => {
        const v = new Vec3(1, 2, 3);
        expect(v.toArray()).toEqual([1, 2, 3]);
        expect(Vec3.from([1, 2, 3])).toEqual(v);
    });
});
