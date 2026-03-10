import { describe, it, expect } from 'vitest';
import {
    readVarInt,
    writeVarInt,
    readVarLong,
    writeVarLong,
    readString,
    writeString,
    readByteArray,
    writeByteArray,
    readUUID,
    writeUUID,
    BufferReader,
    BufferWriter,
    varIntSize,
} from '../../src/protocol/types.js';

describe('VarInt', () => {
    it('should encode and decode 0', () => {
        const buf = writeVarInt(0);
        expect(buf).toEqual(Buffer.from([0x00]));
        const result = readVarInt(buf);
        expect(result.value).toBe(0);
        expect(result.bytesRead).toBe(1);
    });

    it('should encode and decode 1', () => {
        const buf = writeVarInt(1);
        expect(buf).toEqual(Buffer.from([0x01]));
        const result = readVarInt(buf);
        expect(result.value).toBe(1);
    });

    it('should encode and decode 127', () => {
        const buf = writeVarInt(127);
        expect(buf).toEqual(Buffer.from([0x7F]));
        const result = readVarInt(buf);
        expect(result.value).toBe(127);
        expect(result.bytesRead).toBe(1);
    });

    it('should encode and decode 128', () => {
        const buf = writeVarInt(128);
        expect(buf).toEqual(Buffer.from([0x80, 0x01]));
        const result = readVarInt(buf);
        expect(result.value).toBe(128);
        expect(result.bytesRead).toBe(2);
    });

    it('should encode and decode 255', () => {
        const buf = writeVarInt(255);
        expect(buf).toEqual(Buffer.from([0xFF, 0x01]));
        const result = readVarInt(buf);
        expect(result.value).toBe(255);
    });

    it('should encode and decode 25565 (default MC port)', () => {
        const buf = writeVarInt(25565);
        const result = readVarInt(buf);
        expect(result.value).toBe(25565);
    });

    it('should encode and decode 2097151', () => {
        const buf = writeVarInt(2097151);
        expect(buf).toEqual(Buffer.from([0xFF, 0xFF, 0x7F]));
        const result = readVarInt(buf);
        expect(result.value).toBe(2097151);
    });

    it('should encode and decode negative values (-1)', () => {
        const buf = writeVarInt(-1);
        expect(buf).toEqual(Buffer.from([0xFF, 0xFF, 0xFF, 0xFF, 0x0F]));
        const result = readVarInt(buf);
        expect(result.value).toBe(-1);
    });

    it('should encode and decode -2147483648 (min int32)', () => {
        const buf = writeVarInt(-2147483648);
        const result = readVarInt(buf);
        expect(result.value).toBe(-2147483648);
    });

    it('should encode and decode 2147483647 (max int32)', () => {
        const buf = writeVarInt(2147483647);
        const result = readVarInt(buf);
        expect(result.value).toBe(2147483647);
    });

    it('should correctly report varIntSize', () => {
        expect(varIntSize(0)).toBe(1);
        expect(varIntSize(127)).toBe(1);
        expect(varIntSize(128)).toBe(2);
        expect(varIntSize(16383)).toBe(2);
        expect(varIntSize(16384)).toBe(3);
        expect(varIntSize(2097151)).toBe(3);
        expect(varIntSize(2097152)).toBe(4);
    });

    it('should read with offset', () => {
        const prefix = Buffer.from([0xAA, 0xBB]);
        const varint = writeVarInt(300);
        const combined = Buffer.concat([prefix, varint]);
        const result = readVarInt(combined, 2);
        expect(result.value).toBe(300);
    });
});

describe('VarLong', () => {
    it('should encode and decode 0n', () => {
        const buf = writeVarLong(0n);
        const result = readVarLong(buf);
        expect(result.value).toBe(0n);
    });

    it('should encode and decode large values', () => {
        const value = 9999999999n;
        const buf = writeVarLong(value);
        const result = readVarLong(buf);
        expect(result.value).toBe(value);
    });
});

describe('String', () => {
    it('should encode and decode a simple string', () => {
        const buf = writeString('Hello');
        const result = readString(buf);
        expect(result.value).toBe('Hello');
    });

    it('should handle empty string', () => {
        const buf = writeString('');
        const result = readString(buf);
        expect(result.value).toBe('');
        expect(result.bytesRead).toBe(1); // Just the length prefix (0)
    });

    it('should handle unicode (Turkish characters)', () => {
        const buf = writeString('Merhaba Dünya! 🎮');
        const result = readString(buf);
        expect(result.value).toBe('Merhaba Dünya! 🎮');
    });
});

describe('UUID', () => {
    it('should encode and decode a UUID', () => {
        const uuid = '12345678-1234-1234-1234-123456789abc';
        const buf = writeUUID(uuid);
        expect(buf.length).toBe(16);
        const result = readUUID(buf);
        expect(result.value).toBe(uuid);
        expect(result.bytesRead).toBe(16);
    });
});

describe('ByteArray', () => {
    it('should encode and decode byte arrays', () => {
        const value = Buffer.from([0xde, 0xad, 0xbe, 0xef]);
        const encoded = writeByteArray(value);
        const decoded = readByteArray(encoded);
        expect(decoded.value).toEqual(value);
    });

    it('should reject negative byte array lengths', () => {
        const encoded = writeVarInt(-1);
        expect(() => readByteArray(encoded)).toThrow(/out of range/i);
    });

    it('should reject oversized byte array lengths', () => {
        const encoded = writeVarInt((2 * 1024 * 1024) + 1);
        expect(() => readByteArray(encoded)).toThrow(/out of range/i);
    });
});

describe('BufferReader', () => {
    it('should read multiple values sequentially', () => {
        const writer = new BufferWriter();
        writer.writeVarInt(42);
        writer.writeString('test');
        writer.writeBool(true);
        writer.writeFloat(3.14);

        const reader = new BufferReader(writer.toBuffer());
        expect(reader.readVarInt()).toBe(42);
        expect(reader.readString()).toBe('test');
        expect(reader.readBool()).toBe(true);
        expect(reader.readFloat()).toBeCloseTo(3.14, 2);
        expect(reader.remaining).toBe(0);
    });
});

describe('BufferWriter', () => {
    it('should chain writes and produce correct buffer', () => {
        const writer = new BufferWriter();
        const buf = writer
            .writeVarInt(1)
            .writeString('A')
            .writeBool(false)
            .toBuffer();

        const reader = new BufferReader(buf);
        expect(reader.readVarInt()).toBe(1);
        expect(reader.readString()).toBe('A');
        expect(reader.readBool()).toBe(false);
    });
});
