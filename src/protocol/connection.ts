/**
 * TCP Connection Manager for Minecraft protocol.
 *
 * Handles:
 * - TCP socket connection
 * - Packet framing (length-prefixed)
 * - Optional compression (Zlib)
 * - Optional encryption (AES/CFB8)
 * - Event-based packet receiving
 */

import * as net from 'net';

import { TypedEventEmitter } from '../utils/events.js';
import { Logger, LogLevel } from '../utils/logger.js';
import {
    PacketSplitter,
    parseRawPacket,
    framePacket,
    framePacketCompressed,
    MAX_PACKET_LENGTH,
    type RawPacket,
} from './packet.js';
import { readVarInt } from './types.js';
import { createCipher, createDecipher } from './encryption.js';
import { compressSync, decompressSync, MAX_DECOMPRESSED_PACKET_SIZE } from './compression.js';

export interface ConnectionEvents {
    /** Fired when a raw packet is received */
    'packet': (packet: RawPacket) => void;
    /** Fired when connection is established */
    'connect': () => void;
    /** Fired on connection error */
    'error': (error: Error) => void;
    /** Fired when connection is closed */
    'close': () => void;
}

export interface ConnectionOptions {
    host: string;
    port: number;
    logLevel?: LogLevel;
}

export class Connection extends TypedEventEmitter<ConnectionEvents> {
    private socket: net.Socket | null = null;
    private splitter = new PacketSplitter();
    private logger: Logger;

    /** Encryption state */
    private cipher: ReturnType<typeof createCipher> | null = null;
    private decipher: ReturnType<typeof createDecipher> | null = null;
    private encrypted = false;

    /** Compression state */
    private compressionThreshold = -1;

    private readonly host: string;
    private readonly port: number;
    private _connected = false;

    constructor(options: ConnectionOptions) {
        super();
        this.host = options.host;
        this.port = options.port;
        this.logger = new Logger('Connection', options.logLevel ?? LogLevel.INFO);
    }

    get connected(): boolean {
        return this._connected;
    }

    /**
     * Connect to the Minecraft server.
     */
    connect(): Promise<void> {
        return new Promise((resolve, reject) => {
            this.socket = net.createConnection({
                host: this.host,
                port: this.port,
            });

            this.socket.once('connect', () => {
                this._connected = true;
                this.logger.info(`Connected to ${this.host}:${this.port}`);
                this.emit('connect');
                resolve();
            });

            this.socket.once('error', (err) => {
                this.logger.error('Socket error:', err);
                this.emit('error', err);
                if (!this._connected) reject(err);
            });

            this.socket.on('data', (data: Buffer) => {
                this.handleData(data);
            });

            this.socket.once('close', () => {
                this._connected = false;
                this.logger.info('Connection closed');
                this.emit('close');
            });
        });
    }

    /**
     * Handle incoming TCP data.
     */
    private handleData(rawData: Buffer): void {
        let data = rawData;

        // Decrypt if encryption is enabled
        if (this.encrypted && this.decipher) {
            data = this.decipher.update(data) as Buffer;
        }

        // Split into packet frames
        let frames: Buffer[];
        try {
            frames = this.splitter.feed(data);
        } catch (err) {
            const error = err instanceof Error ? err : new Error(String(err));
            this.logger.error('Packet splitter failed:', error);
            this.emit('error', error);
            this.disconnect();
            return;
        }

        for (const frame of frames) {
            try {
                let packetPayload: Buffer;

                if (this.compressionThreshold >= 0) {
                    const { value: dataLength, bytesRead } = readVarInt(frame, 0);
                    const compressedData = frame.subarray(bytesRead);

                    if (dataLength < 0) {
                        throw new Error(`Invalid negative uncompressed length: ${dataLength}`);
                    }
                    if (dataLength > MAX_DECOMPRESSED_PACKET_SIZE) {
                        throw new Error(
                            `Declared uncompressed length ${dataLength} exceeds limit ${MAX_DECOMPRESSED_PACKET_SIZE}`
                        );
                    }

                    if (dataLength === 0) {
                        if (compressedData.length > MAX_PACKET_LENGTH) {
                            throw new Error(
                                `Uncompressed packet payload ${compressedData.length} exceeds limit ${MAX_PACKET_LENGTH}`
                            );
                        }
                        packetPayload = compressedData;
                    } else {
                        packetPayload = decompressSync(compressedData, dataLength);
                    }
                } else {
                    if (frame.length > MAX_PACKET_LENGTH) {
                        throw new Error(`Packet payload ${frame.length} exceeds limit ${MAX_PACKET_LENGTH}`);
                    }
                    packetPayload = frame;
                }

                const packet = parseRawPacket(packetPayload);
                this.emit('packet', packet);
            } catch (err) {
                const error = err instanceof Error ? err : new Error(String(err));
                this.logger.error('Failed to parse packet:', error);
                this.emit('error', error);
            }
        }
    }

    /**
     * Send a packet to the server.
     */
    sendPacket(packetId: number, data: Buffer): void {
        if (!this.socket || !this._connected) {
            throw new Error('Not connected');
        }

        let frame: Buffer;

        if (this.compressionThreshold >= 0) {
            frame = framePacketCompressed(packetId, data, this.compressionThreshold, compressSync);
        } else {
            frame = framePacket(packetId, data);
        }

        // Encrypt if encryption is enabled
        if (this.encrypted && this.cipher) {
            frame = this.cipher.update(frame) as Buffer;
        }

        this.socket.write(frame);
    }

    /**
     * Enable compression with the given threshold.
     */
    enableCompression(threshold: number): void {
        this.compressionThreshold = threshold;
        this.logger.info(`Compression enabled with threshold: ${threshold}`);
    }

    /**
     * Enable encryption with the given shared secret.
     */
    enableEncryption(sharedSecret: Buffer): void {
        this.cipher = createCipher(sharedSecret);
        this.decipher = createDecipher(sharedSecret);
        this.encrypted = true;
        this.logger.info('Encryption enabled');
    }

    /**
     * Disconnect from the server.
     */
    disconnect(): void {
        if (this.socket) {
            this.socket.destroy();
            this.socket = null;
            this._connected = false;
        }
    }

    /**
     * Wait for a specific packet ID (convenience helper).
     */
    waitForPacket(packetId: number, timeout: number = 10000): Promise<RawPacket> {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.off('packet', handler);
                reject(new Error(`Timeout waiting for packet 0x${packetId.toString(16)}`));
            }, timeout);

            const handler = (packet: RawPacket) => {
                if (packet.id === packetId) {
                    clearTimeout(timer);
                    this.off('packet', handler);
                    resolve(packet);
                }
            };

            this.on('packet', handler);
        });
    }
}
