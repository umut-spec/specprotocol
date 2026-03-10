/**
 * Packet definitions and serialization/deserialization.
 * 
 * Each Minecraft packet has:
 * - Length (VarInt) — total byte size of packetId + data
 * - Packet ID (VarInt)
 * - Data (varies per packet)
 */

import { BufferReader, BufferWriter, writeVarInt, readVarInt, varIntSize } from './types.js';

/** Hard upper bounds to protect against malformed or malicious packet streams. */
export const MAX_PACKET_LENGTH = 2 * 1024 * 1024; // 2 MiB payload per framed packet
export const MAX_SPLITTER_BUFFER = 8 * 1024 * 1024; // 8 MiB accumulated TCP buffer

/** Protocol states */
export enum ProtocolState {
    HANDSHAKING = 0,
    STATUS = 1,
    LOGIN = 2,
    CONFIGURATION = 3,
    PLAY = 4,
}

/** Packet direction */
export enum PacketDirection {
    SERVERBOUND = 'serverbound',
    CLIENTBOUND = 'clientbound',
}

/** Raw packet structure */
export interface RawPacket {
    id: number;
    data: Buffer;
}

/**
 * Frame a packet for sending over the wire.
 * Format: [Length VarInt][Packet ID VarInt][Data]
 */
export function framePacket(packetId: number, data: Buffer): Buffer {
    const idBuf = writeVarInt(packetId);
    const payload = Buffer.concat([idBuf, data]);
    const lengthBuf = writeVarInt(payload.length);
    return Buffer.concat([lengthBuf, payload]);
}

/**
 * Frame a packet with compression.
 * Format when compressed:   [Packet Length][Data Length][Compressed(Packet ID + Data)]
 * Format when uncompressed: [Packet Length][0][Packet ID + Data]
 */
export function framePacketCompressed(packetId: number, data: Buffer, threshold: number, compress: (data: Buffer) => Buffer): Buffer {
    const idBuf = writeVarInt(packetId);
    const uncompressedPayload = Buffer.concat([idBuf, data]);
    const uncompressedLength = uncompressedPayload.length;

    if (uncompressedLength >= threshold) {
        // Compress
        const compressed = compress(uncompressedPayload);
        const dataLengthBuf = writeVarInt(uncompressedLength);
        const innerPayload = Buffer.concat([dataLengthBuf, compressed]);
        const packetLengthBuf = writeVarInt(innerPayload.length);
        return Buffer.concat([packetLengthBuf, innerPayload]);
    } else {
        // Don't compress — data length = 0
        const dataLengthBuf = writeVarInt(0);
        const innerPayload = Buffer.concat([dataLengthBuf, uncompressedPayload]);
        const packetLengthBuf = writeVarInt(innerPayload.length);
        return Buffer.concat([packetLengthBuf, innerPayload]);
    }
}

/**
 * PacketSplitter — accumulates incoming TCP data and splits into individual packet frames.
 * Handles the length-prefixed framing used by Minecraft protocol.
 */
export class PacketSplitter {
    private buffer: Buffer = Buffer.alloc(0);

    /**
     * Feed raw TCP data into the splitter.
     * Returns an array of complete packet buffers (each containing [Packet ID VarInt][Data]).
     */
    feed(data: Buffer): Buffer[] {
        if (data.length === 0) return [];

        if (this.buffer.length + data.length > MAX_SPLITTER_BUFFER) {
            throw new Error(`Packet buffer exceeded limit (${MAX_SPLITTER_BUFFER} bytes)`);
        }

        this.buffer = Buffer.concat([this.buffer, data]);
        const packets: Buffer[] = [];

        while (this.buffer.length > 0) {
            // Try to read the packet length
            let packetLength: number;
            let lengthBytes: number;

            try {
                const result = readVarInt(this.buffer, 0);
                packetLength = result.value;
                lengthBytes = result.bytesRead;
            } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                if (message.includes('buffer underflow')) {
                    // Not enough data for the length VarInt yet
                    break;
                }
                throw err;
            }

            if (packetLength < 0) {
                throw new Error(`Invalid negative packet length: ${packetLength}`);
            }
            if (packetLength > MAX_PACKET_LENGTH) {
                throw new Error(`Packet length ${packetLength} exceeds limit ${MAX_PACKET_LENGTH}`);
            }

            const totalLength = lengthBytes + packetLength;
            if (totalLength > MAX_PACKET_LENGTH + varIntSize(packetLength)) {
                throw new Error(`Framed packet size ${totalLength} exceeds allowed maximum`);
            }

            if (this.buffer.length < totalLength) {
                // Haven't received the full packet yet
                break;
            }

            // Extract the packet payload (without the length prefix)
            const packetPayload = this.buffer.subarray(lengthBytes, totalLength);
            packets.push(Buffer.from(packetPayload));

            // Remove processed data from buffer
            this.buffer = Buffer.from(this.buffer.subarray(totalLength));
        }

        return packets;
    }

    /** Reset the internal buffer */
    reset(): void {
        this.buffer = Buffer.alloc(0);
    }
}

/**
 * Parse a raw packet payload into id + data.
 */
export function parseRawPacket(payload: Buffer): RawPacket {
    if (payload.length === 0) {
        throw new Error('Raw packet payload is empty');
    }
    const { value: id, bytesRead } = readVarInt(payload, 0);
    const data = payload.subarray(bytesRead);
    return { id, data };
}

/**
 * PacketRegistry — maps packet IDs to names and handlers.
 */
export type PacketHandler = (reader: BufferReader) => Record<string, unknown>;

export interface PacketDefinition {
    name: string;
    state: ProtocolState;
    direction: PacketDirection;
    id: number;
    handler?: PacketHandler;
}

export class PacketRegistry {
    private packets = new Map<string, PacketDefinition>();

    private makeKey(state: ProtocolState, direction: PacketDirection, id: number): string {
        return `${state}:${direction}:${id}`;
    }

    register(def: PacketDefinition): void {
        const key = this.makeKey(def.state, def.direction, def.id);
        this.packets.set(key, def);
    }

    get(state: ProtocolState, direction: PacketDirection, id: number): PacketDefinition | undefined {
        return this.packets.get(this.makeKey(state, direction, id));
    }

    getByName(name: string): PacketDefinition | undefined {
        for (const def of this.packets.values()) {
            if (def.name === name) return def;
        }
        return undefined;
    }
}
