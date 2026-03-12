/**
 * Login State — handles authentication flow.
 * 
 * Flow:
 * 1. Client → LoginStart (username, UUID)
 * 2. Server → EncryptionRequest (server ID, public key, verify token) [online mode]
 * 3. Client → EncryptionResponse (encrypted shared secret, encrypted verify token)
 * 4. Server → SetCompression (threshold) [optional]
 * 5. Server → LoginSuccess (UUID, username)
 * 6. Client → LoginAcknowledged
 */

import { BufferReader, BufferWriter } from '../types.js';
import { PROTOCOL_VERSION } from './handshake.js';

// ─── Packet IDs ─────────────────────────────────────────

/** Login Serverbound Packet IDs */
export enum LoginServerboundPackets {
    LOGIN_START = 0x00,
    ENCRYPTION_RESPONSE = 0x01,
    LOGIN_PLUGIN_RESPONSE = 0x02,
    LOGIN_ACKNOWLEDGED = 0x03,
}

/** Login Clientbound Packet IDs */
export enum LoginClientboundPackets {
    DISCONNECT = 0x00,
    ENCRYPTION_REQUEST = 0x01,
    LOGIN_SUCCESS = 0x02,
    SET_COMPRESSION = 0x03,
    LOGIN_PLUGIN_REQUEST = 0x04,
}

// ─── Serverbound Packets ────────────────────────────────

/**
 * Build Login Start packet (0x00).
 * Sent by client to begin the login process.
 */
export function buildLoginStartPacket(
    username: string,
    playerUUID: string,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    writer.writeString(username);     // Player Name

    // 1.20.2+ requires UUID, 1.19-1.20.1 uses optional UUID, older has username only.
    if (protocolVersion >= 764) {
        writer.writeUUID(playerUUID);
    } else if (protocolVersion >= 760) {
        writer.writeBool(true);
        writer.writeUUID(playerUUID);
    }

    return writer.toBuffer();
}

/**
 * Build Encryption Response packet (0x01).
 * Sent after receiving Encryption Request, contains encrypted shared secret and verify token.
 */
export function buildEncryptionResponsePacket(
    encryptedSharedSecret: Buffer,
    encryptedVerifyToken: Buffer
): Buffer {
    const writer = new BufferWriter();
    writer.writeByteArray(encryptedSharedSecret);
    writer.writeByteArray(encryptedVerifyToken);
    return writer.toBuffer();
}

/**
 * Build Login Acknowledged packet (0x03).
 * Sent after receiving Login Success to acknowledge transition.
 */
export function buildLoginAcknowledgedPacket(): Buffer {
    return Buffer.alloc(0); // Empty packet
}

// ─── Clientbound Packet Parsers ─────────────────────────

export interface DisconnectPacket {
    reason: string;
}

export function parseDisconnectPacket(data: Buffer): DisconnectPacket {
    const reader = new BufferReader(data);
    return { reason: reader.readString() };
}

export interface EncryptionRequestPacket {
    serverId: string;
    publicKey: Buffer;
    verifyToken: Buffer;
    shouldAuthenticate: boolean;
}

export function parseEncryptionRequestPacket(
    data: Buffer,
    protocolVersion: number = PROTOCOL_VERSION
): EncryptionRequestPacket {
    const reader = new BufferReader(data);
    const serverId = reader.readString();
    const publicKey = reader.readByteArray();
    const verifyToken = reader.readByteArray();
    const shouldAuthenticate =
        protocolVersion >= 769 && reader.remaining > 0
            ? reader.readBool()
            : true;
    return { serverId, publicKey, verifyToken, shouldAuthenticate };
}

export interface LoginSuccessPacket {
    uuid: string;
    username: string;
    properties: Array<{
        name: string;
        value: string;
        signature?: string;
    }>;
}

export function parseLoginSuccessPacket(
    data: Buffer,
    protocolVersion: number = PROTOCOL_VERSION
): LoginSuccessPacket {
    const reader = new BufferReader(data);
    const uuid = protocolVersion >= 735
        ? reader.readUUID()
        : reader.readString();
    const username = reader.readString();

    // Properties array
    const properties: LoginSuccessPacket['properties'] = [];
    if (reader.remaining <= 0) {
        return { uuid, username, properties };
    }

    const numProperties = reader.readVarInt();

    for (let i = 0; i < numProperties; i++) {
        const name = reader.readString();
        const value = reader.readString();
        let signature: string | undefined;
        if (reader.remaining > 0) {
            const isSigned = reader.readBool();
            signature = isSigned ? reader.readString() : undefined;
        }
        properties.push({ name, value, signature });
    }

    return { uuid, username, properties };
}

export interface SetCompressionPacket {
    threshold: number;
}

export function parseSetCompressionPacket(data: Buffer): SetCompressionPacket {
    const reader = new BufferReader(data);
    return { threshold: reader.readVarInt() };
}

export interface LoginPluginRequestPacket {
    messageId: number;
    channel: string;
    data: Buffer;
}

export function parseLoginPluginRequestPacket(data: Buffer): LoginPluginRequestPacket {
    const reader = new BufferReader(data);
    const messageId = reader.readVarInt();
    const channel = reader.readString();
    const pluginData = reader.readRestBuffer();
    return { messageId, channel, data: pluginData };
}

/**
 * Build Login Plugin Response packet (0x02).
 */
export function buildLoginPluginResponsePacket(messageId: number, data?: Buffer): Buffer {
    const writer = new BufferWriter();
    writer.writeVarInt(messageId);
    if (data) {
        writer.writeBool(true);
        writer.writeBytes(data);
    } else {
        writer.writeBool(false);
    }
    return writer.toBuffer();
}
