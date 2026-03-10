/**
 * Minecraft Protocol Data Types
 * 
 * Based on wiki.vg protocol specification.
 * Handles VarInt, VarLong, String, and other Minecraft-specific binary encodings.
 */

const SEGMENT_BITS = 0x7F;
const CONTINUE_BIT = 0x80;
const MAX_BYTE_ARRAY_LENGTH = 2 * 1024 * 1024; // 2 MiB safety guard

/**
 * Read a VarInt from a buffer at the given offset.
 * VarInts are variable-length integers used extensively in Minecraft protocol.
 * Max 5 bytes, encodes values up to 2^31.
 */
export function readVarInt(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    let value = 0;
    let position = 0;
    let bytesRead = 0;

    while (true) {
        if (offset + bytesRead >= buffer.length) {
            throw new Error('VarInt: buffer underflow — not enough bytes');
        }

        const currentByte = buffer[offset + bytesRead]!;
        value |= (currentByte & SEGMENT_BITS) << position;
        bytesRead++;

        if ((currentByte & CONTINUE_BIT) === 0) break;

        position += 7;
        if (position >= 32) {
            throw new Error('VarInt is too big (> 5 bytes)');
        }
    }

    // Convert to signed 32-bit integer
    if (value > 0x7FFFFFFF) {
        value -= 0x100000000;
    }

    return { value, bytesRead };
}

/**
 * Write a VarInt to a Buffer.
 */
export function writeVarInt(value: number): Buffer {
    const bytes: number[] = [];

    // Handle negative values (two's complement)
    if (value < 0) {
        value = value + 0x100000000;
    }

    while (true) {
        if ((value & ~SEGMENT_BITS) === 0) {
            bytes.push(value);
            break;
        }
        bytes.push((value & SEGMENT_BITS) | CONTINUE_BIT);
        value >>>= 7;
    }

    return Buffer.from(bytes);
}

/**
 * Get the byte size of a VarInt value.
 */
export function varIntSize(value: number): number {
    if (value < 0) value += 0x100000000;
    if (value < 0x80) return 1;
    if (value < 0x4000) return 2;
    if (value < 0x200000) return 3;
    if (value < 0x10000000) return 4;
    return 5;
}

/**
 * Read a VarLong from a buffer at the given offset.
 * VarLongs encode 64-bit values, up to 10 bytes.
 */
export function readVarLong(buffer: Buffer, offset: number = 0): { value: bigint; bytesRead: number } {
    let value = 0n;
    let position = 0n;
    let bytesRead = 0;

    while (true) {
        if (offset + bytesRead >= buffer.length) {
            throw new Error('VarLong: buffer underflow');
        }

        const currentByte = buffer[offset + bytesRead]!;
        value |= BigInt(currentByte & SEGMENT_BITS) << position;
        bytesRead++;

        if ((currentByte & CONTINUE_BIT) === 0) break;

        position += 7n;
        if (position >= 64n) {
            throw new Error('VarLong is too big (> 10 bytes)');
        }
    }

    return { value, bytesRead };
}

/**
 * Write a VarLong to a Buffer.
 */
export function writeVarLong(value: bigint): Buffer {
    const bytes: number[] = [];

    while (true) {
        if ((value & ~BigInt(SEGMENT_BITS)) === 0n) {
            bytes.push(Number(value));
            break;
        }
        bytes.push(Number((value & BigInt(SEGMENT_BITS)) | BigInt(CONTINUE_BIT)));
        value >>= 7n;
    }

    return Buffer.from(bytes);
}

/**
 * Read a length-prefixed UTF-8 string from a buffer.
 */
export function readString(buffer: Buffer, offset: number = 0): { value: string; bytesRead: number } {
    const { value: length, bytesRead: lenBytes } = readVarInt(buffer, offset);

    if (length < 0 || length > 32767 * 4) {
        throw new Error(`String length out of range: ${length}`);
    }

    const strStart = offset + lenBytes;
    if (strStart + length > buffer.length) {
        throw new Error('String: buffer underflow');
    }

    const value = buffer.subarray(strStart, strStart + length).toString('utf-8');
    return { value, bytesRead: lenBytes + length };
}

/**
 * Write a length-prefixed UTF-8 string to a Buffer.
 */
export function writeString(value: string): Buffer {
    const strBuf = Buffer.from(value, 'utf-8');
    const lenBuf = writeVarInt(strBuf.length);
    return Buffer.concat([lenBuf, strBuf]);
}

/**
 * Read a 16-bit signed short from a buffer (Big Endian).
 */
export function readShort(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    if (offset + 2 > buffer.length) throw new Error('Short: buffer underflow');
    return { value: buffer.readInt16BE(offset), bytesRead: 2 };
}

/**
 * Write a 16-bit signed short to a Buffer (Big Endian).
 */
export function writeShort(value: number): Buffer {
    const buf = Buffer.alloc(2);
    buf.writeInt16BE(value, 0);
    return buf;
}

/**
 * Read a 16-bit unsigned short from a buffer (Big Endian).
 */
export function readUShort(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    if (offset + 2 > buffer.length) throw new Error('UShort: buffer underflow');
    return { value: buffer.readUInt16BE(offset), bytesRead: 2 };
}

/**
 * Write a 16-bit unsigned short to a Buffer (Big Endian).
 */
export function writeUShort(value: number): Buffer {
    const buf = Buffer.alloc(2);
    buf.writeUInt16BE(value, 0);
    return buf;
}

/**
 * Read a 32-bit signed integer from a buffer (Big Endian).
 */
export function readInt(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    if (offset + 4 > buffer.length) throw new Error('Int: buffer underflow');
    return { value: buffer.readInt32BE(offset), bytesRead: 4 };
}

/**
 * Write a 32-bit signed integer (Big Endian).
 */
export function writeInt(value: number): Buffer {
    const buf = Buffer.alloc(4);
    buf.writeInt32BE(value, 0);
    return buf;
}

/**
 * Read a 64-bit signed long from a buffer (Big Endian).
 */
export function readLong(buffer: Buffer, offset: number = 0): { value: bigint; bytesRead: number } {
    if (offset + 8 > buffer.length) throw new Error('Long: buffer underflow');
    return { value: buffer.readBigInt64BE(offset), bytesRead: 8 };
}

/**
 * Write a 64-bit signed long (Big Endian).
 */
export function writeLong(value: bigint): Buffer {
    const buf = Buffer.alloc(8);
    buf.writeBigInt64BE(value, 0);
    return buf;
}

/**
 * Read a 32-bit float from a buffer (Big Endian).
 */
export function readFloat(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    if (offset + 4 > buffer.length) throw new Error('Float: buffer underflow');
    return { value: buffer.readFloatBE(offset), bytesRead: 4 };
}

/**
 * Write a 32-bit float (Big Endian).
 */
export function writeFloat(value: number): Buffer {
    const buf = Buffer.alloc(4);
    buf.writeFloatBE(value, 0);
    return buf;
}

/**
 * Read a 64-bit double from a buffer (Big Endian).
 */
export function readDouble(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    if (offset + 8 > buffer.length) throw new Error('Double: buffer underflow');
    return { value: buffer.readDoubleBE(offset), bytesRead: 8 };
}

/**
 * Write a 64-bit double (Big Endian).
 */
export function writeDouble(value: number): Buffer {
    const buf = Buffer.alloc(8);
    buf.writeDoubleBE(value, 0);
    return buf;
}

/**
 * Read a boolean from a buffer.
 */
export function readBool(buffer: Buffer, offset: number = 0): { value: boolean; bytesRead: number } {
    if (offset >= buffer.length) throw new Error('Bool: buffer underflow');
    return { value: buffer[offset] !== 0, bytesRead: 1 };
}

/**
 * Write a boolean to a Buffer.
 */
export function writeBool(value: boolean): Buffer {
    return Buffer.from([value ? 0x01 : 0x00]);
}

/**
 * Read a UUID (128-bit) from a buffer.
 */
export function readUUID(buffer: Buffer, offset: number = 0): { value: string; bytesRead: number } {
    if (offset + 16 > buffer.length) throw new Error('UUID: buffer underflow');

    const hex = buffer.subarray(offset, offset + 16).toString('hex');
    const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;

    return { value: uuid, bytesRead: 16 };
}

/**
 * Write a UUID string to a Buffer (128-bit).
 */
export function writeUUID(uuid: string): Buffer {
    const hex = uuid.replace(/-/g, '');
    if (hex.length !== 32) throw new Error(`Invalid UUID: ${uuid}`);
    return Buffer.from(hex, 'hex');
}

/**
 * Read a byte array prefixed with VarInt length.
 */
export function readByteArray(buffer: Buffer, offset: number = 0): { value: Buffer; bytesRead: number } {
    const { value: length, bytesRead: lenBytes } = readVarInt(buffer, offset);
    if (length < 0 || length > MAX_BYTE_ARRAY_LENGTH) {
        throw new Error(`ByteArray length out of range: ${length}`);
    }
    const start = offset + lenBytes;
    if (start + length > buffer.length) throw new Error('ByteArray: buffer underflow');
    return { value: buffer.subarray(start, start + length), bytesRead: lenBytes + length };
}

/**
 * Write a byte array prefixed with VarInt length.
 */
export function writeByteArray(data: Buffer): Buffer {
    if (data.length > MAX_BYTE_ARRAY_LENGTH) {
        throw new Error(`ByteArray length out of range: ${data.length}`);
    }
    const lenBuf = writeVarInt(data.length);
    return Buffer.concat([lenBuf, data]);
}

/**
 * Read remaining bytes from an offset to end of buffer.
 */
export function readRestBuffer(buffer: Buffer, offset: number = 0): { value: Buffer; bytesRead: number } {
    if (offset < 0 || offset > buffer.length) {
        throw new Error(`readRestBuffer: offset out of range: ${offset}`);
    }
    const value = buffer.subarray(offset);
    return { value, bytesRead: value.length };
}

/**
 * Read a signed byte (-128 to 127).
 */
export function readByte(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    if (offset >= buffer.length) throw new Error('Byte: buffer underflow');
    return { value: buffer.readInt8(offset), bytesRead: 1 };
}

/**
 * Write a signed byte.
 */
export function writeByte(value: number): Buffer {
    const buf = Buffer.alloc(1);
    buf.writeInt8(value, 0);
    return buf;
}

/**
 * Read an unsigned byte (0 to 255).
 */
export function readUByte(buffer: Buffer, offset: number = 0): { value: number; bytesRead: number } {
    if (offset >= buffer.length) throw new Error('UByte: buffer underflow');
    return { value: buffer.readUInt8(offset), bytesRead: 1 };
}

/**
 * Write an unsigned byte.
 */
export function writeUByte(value: number): Buffer {
    const buf = Buffer.alloc(1);
    buf.writeUInt8(value, 0);
    return buf;
}

/**
 * BufferReader — a stateful cursor-based reader for sequential reads.
 */
export class BufferReader {
    private _offset: number = 0;

    constructor(private buffer: Buffer) { }

    get offset(): number {
        return this._offset;
    }

    get remaining(): number {
        return this.buffer.length - this._offset;
    }

    get position(): number {
        return this._offset;
    }

    readVarInt(): number {
        const result = readVarInt(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readVarLong(): bigint {
        const result = readVarLong(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readString(): string {
        const result = readString(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readShort(): number {
        const result = readShort(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readUShort(): number {
        const result = readUShort(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readInt(): number {
        const result = readInt(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readLong(): bigint {
        const result = readLong(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readFloat(): number {
        const result = readFloat(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readDouble(): number {
        const result = readDouble(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readBool(): boolean {
        const result = readBool(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readUUID(): string {
        const result = readUUID(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readByteArray(): Buffer {
        const result = readByteArray(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readByte(): number {
        const result = readByte(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readUByte(): number {
        const result = readUByte(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }

    readBytes(count: number): Buffer {
        if (count < 0) throw new Error('readBytes: count must be non-negative');
        if (this._offset + count > this.buffer.length) throw new Error('readBytes: buffer underflow');
        const value = this.buffer.subarray(this._offset, this._offset + count);
        this._offset += count;
        return value;
    }

    readRestBuffer(): Buffer {
        const result = readRestBuffer(this.buffer, this._offset);
        this._offset += result.bytesRead;
        return result.value;
    }
}

/**
 * BufferWriter — a stateful buffer builder for sequential writes.
 */
export class BufferWriter {
    private parts: Buffer[] = [];

    writeVarInt(value: number): this {
        this.parts.push(writeVarInt(value));
        return this;
    }

    writeVarLong(value: bigint): this {
        this.parts.push(writeVarLong(value));
        return this;
    }

    writeString(value: string): this {
        this.parts.push(writeString(value));
        return this;
    }

    writeShort(value: number): this {
        this.parts.push(writeShort(value));
        return this;
    }

    writeUShort(value: number): this {
        this.parts.push(writeUShort(value));
        return this;
    }

    writeInt(value: number): this {
        this.parts.push(writeInt(value));
        return this;
    }

    writeLong(value: bigint): this {
        this.parts.push(writeLong(value));
        return this;
    }

    writeFloat(value: number): this {
        this.parts.push(writeFloat(value));
        return this;
    }

    writeDouble(value: number): this {
        this.parts.push(writeDouble(value));
        return this;
    }

    writeBool(value: boolean): this {
        this.parts.push(writeBool(value));
        return this;
    }

    writeUUID(uuid: string): this {
        this.parts.push(writeUUID(uuid));
        return this;
    }

    writeByteArray(data: Buffer): this {
        this.parts.push(writeByteArray(data));
        return this;
    }

    writeByte(value: number): this {
        this.parts.push(writeByte(value));
        return this;
    }

    writeUByte(value: number): this {
        this.parts.push(writeUByte(value));
        return this;
    }

    writeBytes(data: Buffer): this {
        this.parts.push(data);
        return this;
    }

    toBuffer(): Buffer {
        return Buffer.concat(this.parts);
    }
}
