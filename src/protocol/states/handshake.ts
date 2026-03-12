/**
 * Handshake State — the first packet sent to the server.
 * 
 * The client sends a Handshake packet to indicate whether it wants to:
 * - Query server status (Next State = 1)
 * - Login to play (Next State = 2)
 */

import { BufferWriter } from '../types.js';
import { DEFAULT_PROTOCOL_VERSION } from '../version.js';

/** Default Minecraft protocol version resolved from minecraft-data */
export const PROTOCOL_VERSION = DEFAULT_PROTOCOL_VERSION;

/** Next state values */
export enum NextState {
    STATUS = 1,
    LOGIN = 2,
}

/**
 * Build a Handshake packet (Packet ID: 0x00, State: Handshaking, Serverbound)
 */
export function buildHandshakePacket(
    protocolVersion: number,
    serverAddress: string,
    serverPort: number,
    nextState: NextState
): Buffer {
    const writer = new BufferWriter();
    writer.writeVarInt(protocolVersion);   // Protocol Version
    writer.writeString(serverAddress);     // Server Address
    writer.writeUShort(serverPort);        // Server Port
    writer.writeVarInt(nextState);         // Next State
    return writer.toBuffer();
}
