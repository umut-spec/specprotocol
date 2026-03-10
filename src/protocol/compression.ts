/**
 * Zlib Compression/Decompression for Minecraft packet compression.
 * 
 * Minecraft uses Zlib (deflate) for packet compression when enabled.
 * Compression is enabled after Login Success with a threshold value.
 */

import * as zlib from 'zlib';

/** Max uncompressed packet size accepted from the wire (anti zip-bomb guard). */
export const MAX_DECOMPRESSED_PACKET_SIZE = 2 * 1024 * 1024; // 2 MiB

/**
 * Compress data using Zlib deflate.
 */
export function compressSync(data: Buffer): Buffer {
    return zlib.deflateSync(data);
}

/**
 * Decompress data using Zlib inflate.
 */
export function decompressSync(data: Buffer, expectedLength?: number): Buffer {
    if (expectedLength !== undefined) {
        if (expectedLength < 0 || expectedLength > MAX_DECOMPRESSED_PACKET_SIZE) {
            throw new Error(`Declared uncompressed length out of range: ${expectedLength}`);
        }
    }

    const maxOutputLength = expectedLength ?? MAX_DECOMPRESSED_PACKET_SIZE;
    const result = zlib.inflateSync(data, { maxOutputLength });

    if (expectedLength !== undefined && result.length !== expectedLength) {
        throw new Error(
            `Decompressed length mismatch (expected ${expectedLength}, got ${result.length})`
        );
    }

    return result;
}

/**
 * Async compress.
 */
export function compress(data: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        zlib.deflate(data, (err, result) => {
            if (err) reject(err);
            else resolve(result);
        });
    });
}

/**
 * Async decompress.
 */
export function decompress(data: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        zlib.inflate(data, { maxOutputLength: MAX_DECOMPRESSED_PACKET_SIZE }, (err, result) => {
            if (err) reject(err);
            else resolve(result);
        });
    });
}
