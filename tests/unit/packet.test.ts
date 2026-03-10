import { describe, it, expect } from 'vitest';
import {
    PacketSplitter,
    framePacket,
    parseRawPacket,
    MAX_PACKET_LENGTH,
    MAX_SPLITTER_BUFFER,
} from '../../src/protocol/packet.js';
import { writeVarInt } from '../../src/protocol/types.js';

describe('PacketSplitter', () => {
    it('should split a single complete packet', () => {
        const splitter = new PacketSplitter();
        const frame = framePacket(0x00, Buffer.from([0x01, 0x02, 0x03]));
        const packets = splitter.feed(frame);

        expect(packets.length).toBe(1);
        const raw = parseRawPacket(packets[0]!);
        expect(raw.id).toBe(0x00);
        expect(raw.data).toEqual(Buffer.from([0x01, 0x02, 0x03]));
    });

    it('should split multiple packets received at once', () => {
        const splitter = new PacketSplitter();
        const frame1 = framePacket(0x01, Buffer.from([0xAA]));
        const frame2 = framePacket(0x02, Buffer.from([0xBB, 0xCC]));
        const combined = Buffer.concat([frame1, frame2]);

        const packets = splitter.feed(combined);
        expect(packets.length).toBe(2);

        const raw1 = parseRawPacket(packets[0]!);
        expect(raw1.id).toBe(0x01);
        expect(raw1.data).toEqual(Buffer.from([0xAA]));

        const raw2 = parseRawPacket(packets[1]!);
        expect(raw2.id).toBe(0x02);
        expect(raw2.data).toEqual(Buffer.from([0xBB, 0xCC]));
    });

    it('should handle fragmented packets across multiple feeds', () => {
        const splitter = new PacketSplitter();
        const frame = framePacket(0x05, Buffer.from([0x01, 0x02, 0x03, 0x04, 0x05]));

        // Split the frame in the middle
        const part1 = frame.subarray(0, 3);
        const part2 = frame.subarray(3);

        const packets1 = splitter.feed(part1);
        expect(packets1.length).toBe(0); // Not enough data yet

        const packets2 = splitter.feed(part2);
        expect(packets2.length).toBe(1);

        const raw = parseRawPacket(packets2[0]!);
        expect(raw.id).toBe(0x05);
    });

    it('should handle empty data', () => {
        const splitter = new PacketSplitter();
        const packets = splitter.feed(Buffer.alloc(0));
        expect(packets.length).toBe(0);
    });

    it('should reject negative packet lengths', () => {
        const splitter = new PacketSplitter();
        const malicious = Buffer.concat([writeVarInt(-1), Buffer.from([0x00])]);
        expect(() => splitter.feed(malicious)).toThrow(/negative packet length/i);
    });

    it('should reject packets above maximum frame length', () => {
        const splitter = new PacketSplitter();
        const malicious = Buffer.concat([writeVarInt(MAX_PACKET_LENGTH + 1), Buffer.from([0x00])]);
        expect(() => splitter.feed(malicious)).toThrow(/exceeds limit/i);
    });

    it('should reject oversized internal buffers', () => {
        const splitter = new PacketSplitter();
        expect(() => splitter.feed(Buffer.alloc(MAX_SPLITTER_BUFFER + 1))).toThrow(/buffer exceeded/i);
    });
});

describe('framePacket', () => {
    it('should create a properly framed packet', () => {
        const data = Buffer.from([0xDE, 0xAD]);
        const frame = framePacket(0x00, data);

        // Expected: [length=3] [packetId=0x00] [0xDE] [0xAD]
        expect(frame[0]).toBe(3); // Length: 1 (id) + 2 (data) = 3
        expect(frame[1]).toBe(0x00); // Packet ID
        expect(frame[2]).toBe(0xDE);
        expect(frame[3]).toBe(0xAD);
    });
});
