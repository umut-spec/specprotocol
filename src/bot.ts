/**
 * Bot — the main orchestrator class.
 * 
 * This is the primary entry point for users. It coordinates:
 * - TCP connection to the server
 * - Authentication (offline or Microsoft)
 * - Protocol state transitions (Handshake → Login → Configuration → Play)
 * - Keep-alive responses
 * - Entity and world state management
 * - Plugin system
 * - High-level API (chat, move, dig, attack)
 */

import { Connection, type ConnectionOptions } from './protocol/connection.js';
import { TypedEventEmitter } from './utils/events.js';
import { Logger, LogLevel } from './utils/logger.js';
import { Vec3 } from './utils/vec3.js';
import { BufferReader, BufferWriter } from './protocol/types.js';
import { type RawPacket } from './protocol/packet.js';

// Auth
import { createOfflineProfile } from './auth/offline.js';
import { authenticateMicrosoft, joinServer } from './auth/microsoft.js';
import { generateSharedSecret, encryptRSA, computeServerHash } from './protocol/encryption.js';

// Protocol states
import { buildHandshakePacket, PROTOCOL_VERSION, NextState } from './protocol/states/handshake.js';
import {
    LoginServerboundPackets,
    LoginClientboundPackets,
    buildLoginStartPacket,
    buildEncryptionResponsePacket,
    buildLoginAcknowledgedPacket,
    buildLoginPluginResponsePacket,
    parseEncryptionRequestPacket,
    parseLoginSuccessPacket,
    parseSetCompressionPacket,
    parseDisconnectPacket,
    parseLoginPluginRequestPacket,
} from './protocol/states/login.js';
import {
    PlayServerboundPackets,
    PlayClientboundPackets,
    buildKeepAlivePacket,
    buildConfirmTeleportationPacket,
    buildSetPlayerPositionPacket,
    buildSetPlayerPositionAndRotationPacket,
    buildSetPlayerRotationPacket,
    buildSetPlayerOnGroundPacket,
    buildClientInformationPacket,
    buildPlayerActionPacket,
    buildSetHeldItemPacket,
    buildPlayerCommandPacket,
    buildClientStatusPacket,
    buildChatCommandPacket,
    buildUseItemOnPacket,
    buildUseItemPacket,
    buildInteractEntityPacket,
    buildPlayerAbilitiesServerboundPacket,
    buildCloseContainerPacket,
    buildPluginMessagePacket,
    buildPongPacket,
    buildSwingArmPacket,
    PlayerActionStatus,
    PlayerCommandAction,
    ClientStatusAction,
    InteractEntityType,
    GameEventType,
    parseKeepAlive,
    parseLoginPlay,
    parsePlayerPosition,
    parseSystemChat,
    parseSetHealth,
    parseBlockUpdate,
    parseDisconnectPlay,
    parsePlayerAbilities,
    parseSpawnEntity,
    parseEntityPosition,
    parseEntityPositionAndRotation,
    parseEntityVelocity,
    parseEntityHeadRotation,
    parseGameEvent,
    parseBossBar,
    parseRespawn,
    parseSetExperience,
    parseUpdateTime,
    parseOpenScreen,
    parseSetContainerSlot,
    parseRemoveEntities,
    parseSetDefaultSpawnPosition,
    parseAcknowledgeBlockChange,
    encodePosition,
} from './protocol/states/play.js';

// World & Entity
import { World } from './world/world.js';
import { Entity, EntityManager, PlayerEntity } from './entity/entity.js';

// Core modules
import { TabList, type TabListPlayer } from './tablist.js';
import { ChatMessage } from './chat.js';
import { Inventory, type ItemStack } from './inventory.js';
import { Scoreboard } from './scoreboard.js';
import { BossBarManager } from './bossbar.js';
import { Weather } from './weather.js';
import { findBlocks, findBlock, type FindBlockOptions, type FoundBlock } from './block-finder.js';

// Plugins
import { PluginManager, type Plugin } from './plugins/plugin-manager.js';
import { ChatPlugin } from './plugins/built-in/chat.js';
import { CombatPlugin } from './plugins/built-in/combat.js';

// ─── Bot Events ─────────────────────────────────────────

export interface BotEvents {
    /** Login complete, entering play state */
    'login': () => void;
    /** Spawned in the world */
    'spawn': () => void;
    /** Received a chat message (parsed) */
    'chat': (message: string, isOverlay: boolean) => void;
    /** Received a chat message (rich) */
    'chatMessage': (message: ChatMessage, isOverlay: boolean) => void;
    /** Health updated */
    'health': (health: number, food: number, saturation: number) => void;
    /** Bot died */
    'death': () => void;
    /** Disconnected from server */
    'kicked': (reason: string) => void;
    /** Position updated by server */
    'position': (position: Vec3) => void;
    /** Entity spawned */
    'entitySpawn': (entity: Entity) => void;
    /** Entity removed */
    'entityRemove': (entityId: number) => void;
    /** Entity moved */
    'entityMove': (entityId: number, position: Vec3) => void;
    /** Entity velocity changed */
    'entityVelocity': (entityId: number, velocity: Vec3) => void;
    /** Block updated */
    'blockUpdate': (x: number, y: number, z: number, stateId: number) => void;
    /** Experience updated */
    'experience': (level: number, progress: number, total: number) => void;
    /** Game event (weather, gamemode change, etc.) */
    'gameEvent': (event: number, value: number) => void;
    /** Respawned in a new dimension */
    'respawn': (dimension: string, gameMode: number) => void;
    /** Time updated */
    'time': (worldAge: bigint, timeOfDay: bigint) => void;
    /** Spawn position set */
    'spawnPosition': (x: number, y: number, z: number) => void;
    /** Title text displayed */
    'title': (text: string) => void;
    /** Subtitle text displayed */
    'subtitle': (text: string) => void;
    /** Actionbar text displayed */
    'actionbar': (text: string) => void;
    /** Player joined (tab list) */
    'playerJoin': (player: TabListPlayer) => void;
    /** Player left (tab list) */
    'playerLeave': (player: TabListPlayer) => void;
    /** Weather changed */
    'weatherChange': (weather: 'clear' | 'rain' | 'thunder') => void;
    /** Inventory slot updated */
    'inventoryUpdate': (slot: number, item: ItemStack | null) => void;
    /** Raw packet received (for advanced use) */
    'rawPacket': (packet: RawPacket) => void;
    /** Connection error */
    'error': (error: Error) => void;
    /** Connected to server */
    'connect': () => void;
    /** Disconnected */
    'end': () => void;
}

// ─── Bot Options ────────────────────────────────────────

export interface BotOptions {
    host: string;
    port?: number;
    username: string;
    /** 'offline' for cracked servers, 'microsoft' for online mode */
    auth?: 'offline' | 'microsoft';
    /** Protocol version (default: latest supported) */
    version?: number;
    /** View distance to request */
    viewDistance?: number;
    /** Log level */
    logLevel?: LogLevel;
    /** Plugins to load */
    plugins?: Plugin[];
}

// ─── Bot Class ──────────────────────────────────────────

export class Bot extends TypedEventEmitter<BotEvents> {
    // Connection
    private connection: Connection;
    private logger: Logger;

    // State
    private _username: string = '';
    private _uuid: string = '';
    private _entityId: number = 0;
    private _health: number = 20;
    private _food: number = 20;
    private _saturation: number = 5;
    private _gameMode: number = 0;
    private _isAlive: boolean = true;
    private _experience: number = 0;
    private _level: number = 0;
    private _isSprinting: boolean = false;
    private _isSneaking: boolean = false;
    private _worldAge: bigint = 0n;
    private _timeOfDay: bigint = 0n;
    private _spawnPosition: Vec3 = new Vec3(0, 0, 0);
    private _actionSequence: number = 0;
    private physicsInterval: ReturnType<typeof setInterval> | null = null;

    /** Whether the bot is currently connected to the server */
    get isConnected(): boolean {
        return this.connection.connected;
    }

    // Auth
    private authMode: 'offline' | 'microsoft';
    private accessToken?: string;

    // Subsystems
    public readonly world: World;
    public readonly entities: EntityManager;
    public readonly plugins: PluginManager;
    public readonly entity: Entity;

    // Core modules
    public readonly tabList: TabList;
    public readonly inventory: Inventory;
    public readonly scoreboard: Scoreboard;
    public readonly bossBars: BossBarManager;
    public readonly weather: Weather;

    // Config
    private readonly options: Required<Pick<BotOptions, 'host' | 'port' | 'version' | 'viewDistance'>>;

    // Packet handlers for play state
    private packetHandlers = new Map<number, Array<(data: Buffer) => void>>();
    private playPacketListener: ((packet: RawPacket) => void) | null = null;

    private readonly onConnectionError = (err: Error) => {
        this.emit('error', err);
    };

    private readonly onConnectionClose = () => {
        this.stopPhysicsTick();
        this.emit('end');
    };

    constructor(options: BotOptions) {
        super();

        this.options = {
            host: options.host,
            port: options.port ?? 25565,
            version: options.version ?? PROTOCOL_VERSION,
            viewDistance: options.viewDistance ?? 10,
        };

        this.authMode = options.auth ?? 'offline';
        this._username = options.username;

        this.logger = new Logger('Bot', options.logLevel ?? LogLevel.INFO);

        // Initialize subsystems
        this.world = new World();
        this.entities = new EntityManager();
        this.plugins = new PluginManager();
        this.entity = new Entity(0, '', 0);

        // Initialize core modules
        this.tabList = new TabList();
        this.inventory = new Inventory();
        this.scoreboard = new Scoreboard();
        this.bossBars = new BossBarManager();
        this.weather = new Weather();

        // Forward core module events to bot
        this.tabList.on('playerJoin', (player) => this.emit('playerJoin', player));
        this.tabList.on('playerLeave', (player) => this.emit('playerLeave', player));
        this.weather.on('weatherChange', (state) => this.emit('weatherChange', state));

        // Initialize connection
        this.connection = new Connection({
            host: this.options.host,
            port: this.options.port,
            logLevel: options.logLevel,
        });
        this.connection.on('error', this.onConnectionError);
        this.connection.on('close', this.onConnectionClose);

        // Register built-in plugins (deferred init)
        this.plugins.register(new ChatPlugin());
        this.plugins.register(new CombatPlugin());

        // Register user plugins
        if (options.plugins) {
            for (const plugin of options.plugins) {
                this.plugins.register(plugin);
            }
        }

        // Initialize all plugins with bot instance
        this.plugins.initializeAll(this);
    }

    // ─── Getters ────────────────────────────────────────

    get username(): string { return this._username; }
    get uuid(): string { return this._uuid; }
    get entityId(): number { return this._entityId; }
    get health(): number { return this._health; }
    get food(): number { return this._food; }
    get saturation(): number { return this._saturation; }
    get gameMode(): number { return this._gameMode; }
    get isAlive(): boolean { return this._isAlive; }
    get position(): Vec3 { return this.entity.position; }

    // ─── Connect & Login ────────────────────────────────

    /**
     * Connect to the server and begin the login process.
     */
    async connect(): Promise<void> {
        this.logger.info(`Connecting to ${this.options.host}:${this.options.port}...`);

        if (this.connection.connected) {
            throw new Error('Bot is already connected');
        }

        // Connect TCP
        await this.connection.connect();
        this.emit('connect');

        // Perform authentication and login
        await this.performLogin();
    }

    private async performLogin(): Promise<void> {
        // Step 1: Send Handshake
        this.logger.info('Sending handshake...');
        this.connection.sendPacket(0x00, buildHandshakePacket(
            this.options.version,
            this.options.host,
            this.options.port,
            NextState.LOGIN
        ));

        // Step 2: Authenticate and get profile
        let uuid: string;

        if (this.authMode === 'offline') {
            const profile = createOfflineProfile(this._username);
            uuid = profile.uuid;
            this._uuid = uuid;
        } else {
            const result = await authenticateMicrosoft((code, uri) => {
                this.logger.info(`\n${'='.repeat(50)}`);
                this.logger.info(`Open this URL: ${uri}`);
                this.logger.info(`Enter code: ${code}`);
                this.logger.info(`${'='.repeat(50)}\n`);
            });
            this._username = result.username;
            this._uuid = result.uuid;
            this.accessToken = result.accessToken;
            uuid = result.uuid;
        }

        // Step 3: Send Login Start
        this.logger.info(`Logging in as ${this._username} (${uuid})...`);
        this.connection.sendPacket(
            LoginServerboundPackets.LOGIN_START,
            buildLoginStartPacket(this._username, uuid)
        );

        // Step 4: Handle login response packets
        await this.handleLoginSequence();
    }

    private async handleLoginSequence(): Promise<void> {
        return new Promise((resolve, reject) => {
            let settled = false;

            const finish = (fn: () => void) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                this.connection.off('packet', onPacket);
                this.connection.off('close', onClose);
                this.connection.off('error', onError);
                fn();
            };

            const timeout = setTimeout(() => {
                finish(() => reject(new Error('Login timeout (30s)')));
            }, 30000);

            const onClose = () => {
                finish(() => reject(new Error('Connection closed during login')));
            };

            const onError = (err: Error) => {
                finish(() => reject(err));
            };

            const onPacket = (packet: RawPacket) => {
                this.handleLoginPacket(packet, () => {
                    finish(resolve);
                }).catch((err: unknown) => {
                    const error = err instanceof Error ? err : new Error(String(err));
                    finish(() => reject(error));
                });
            };

            this.connection.on('packet', onPacket);
            this.connection.on('close', onClose);
            this.connection.on('error', onError);
        });
    }

    private async handleLoginPacket(packet: RawPacket, onComplete: () => void): Promise<void> {
        switch (packet.id) {
            case LoginClientboundPackets.ENCRYPTION_REQUEST: {
                await this.handleEncryptionRequest(packet.data);
                break;
            }

            case LoginClientboundPackets.SET_COMPRESSION: {
                const { threshold } = parseSetCompressionPacket(packet.data);
                this.connection.enableCompression(threshold);
                this.logger.info(`Compression enabled (threshold: ${threshold})`);
                break;
            }

            case LoginClientboundPackets.LOGIN_SUCCESS: {
                const success = parseLoginSuccessPacket(packet.data);
                this._username = success.username;
                this._uuid = success.uuid;
                this.logger.info(`Login successful! ${success.username} (${success.uuid})`);

                // Send Login Acknowledged
                this.connection.sendPacket(
                    LoginServerboundPackets.LOGIN_ACKNOWLEDGED,
                    buildLoginAcknowledgedPacket()
                );

                // Remove login handler FIRST, then enter Configuration state
                onComplete();

                // Enter Configuration state — handle config packets before Play
                this.handleConfigurationState().then(() => {
                    this.setupPlayStateHandlers();
                    this.emit('login');
                }).catch((err: unknown) => {
                    this.logger.error('Configuration state failed:', err);
                    const error = err instanceof Error ? err : new Error(String(err));
                    this.emit('error', error);
                    this.disconnect();
                });
                break;
            }

            case LoginClientboundPackets.DISCONNECT: {
                const { reason } = parseDisconnectPacket(packet.data);
                this.logger.error(`Disconnected during login: ${reason}`);
                this.emit('kicked', reason);
                throw new Error(`Disconnected during login: ${reason}`);
            }

            case LoginClientboundPackets.LOGIN_PLUGIN_REQUEST: {
                const pluginReq = parseLoginPluginRequestPacket(packet.data);
                this.logger.debug(`Login plugin request: ${pluginReq.channel}`);
                // Respond with "not understood"
                this.connection.sendPacket(
                    LoginServerboundPackets.LOGIN_PLUGIN_RESPONSE,
                    buildLoginPluginResponsePacket(pluginReq.messageId)
                );
                break;
            }
        }
    }

    private async handleEncryptionRequest(data: Buffer): Promise<void> {
        const request = parseEncryptionRequestPacket(data);
        this.logger.info('Handling encryption...');

        // Generate shared secret
        const sharedSecret = generateSharedSecret();

        // Encrypt shared secret and verify token with server's public key
        const encryptedSecret = encryptRSA(request.publicKey, sharedSecret);
        const encryptedToken = encryptRSA(request.publicKey, request.verifyToken);

        // If online mode, join session server
        if (request.shouldAuthenticate) {
            if (!this.accessToken) {
                throw new Error('Server requested online authentication but no Microsoft access token is available');
            }
            const serverHash = computeServerHash(request.serverId, sharedSecret, request.publicKey);
            await joinServer(this.accessToken, this._uuid, serverHash);
        }

        this.connection.sendPacket(
            LoginServerboundPackets.ENCRYPTION_RESPONSE,
            buildEncryptionResponsePacket(encryptedSecret, encryptedToken)
        );
        this.connection.enableEncryption(sharedSecret);
    }

    // ─── Configuration State ────────────────────────────

    /**
     * Handle Configuration state packets after Login Acknowledged.
     * In 1.20.2+, the server sends registry data, feature flags, etc. before Play.
     * When the server sends Finish Configuration (0x03), we transition to Play.
     *
     * 1.21.4 Configuration Clientbound Packet IDs:
     *   0x00 = Cookie Request
     *   0x01 = Plugin Message
     *   0x02 = Disconnect
     *   0x03 = Finish Configuration
     *   0x04 = Keep Alive
     *   0x05 = Ping
     *   0x07 = Registry Data
     *   0x09 = Add Resource Pack
     *   0x0C = Feature Flags
     *   0x0D = Update Tags
     *   0x0E = Known Packs
     *   0x10 = Server Links
     */
    private handleConfigurationState(): Promise<void> {
        return new Promise((resolve, reject) => {
            let settled = false;

            const finish = (fn: () => void) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                this.connection.off('packet', configHandler);
                this.connection.off('close', onClose);
                this.connection.off('error', onError);
                fn();
            };

            const timeout = setTimeout(() => {
                finish(() => reject(new Error('Configuration state timeout (60s)')));
            }, 60000);

            const onClose = () => {
                finish(() => reject(new Error('Connection closed during configuration state')));
            };

            const onError = (err: Error) => {
                finish(() => reject(err));
            };

            const configHandler = (packet: RawPacket) => {
                switch (packet.id) {
                    case 0x03: {
                        // Finish Configuration (clientbound)
                        this.logger.info('Configuration complete, entering Play state...');

                        // Send Acknowledge Finish Configuration (serverbound 0x03)
                        this.connection.sendPacket(0x03, Buffer.alloc(0));

                        finish(resolve);
                        break;
                    }

                    case 0x04: {
                        // Keep Alive (clientbound) — must respond or get kicked
                        const reader = new BufferReader(packet.data);
                        const keepAliveId = reader.readLong();
                        this.logger.debug(`Config: Keep alive (${keepAliveId})`);
                        // Respond with same keep alive ID (serverbound 0x04)
                        const kaWriter = new BufferWriter();
                        kaWriter.writeLong(keepAliveId);
                        this.connection.sendPacket(0x04, kaWriter.toBuffer());
                        break;
                    }

                    case 0x01: {
                        // Plugin Message (clientbound) — ignore
                        this.logger.debug('Config: Plugin message received');
                        break;
                    }

                    case 0x07: {
                        // Registry Data — ignore (we don't track registry data yet)
                        this.logger.debug('Config: Registry data received');
                        break;
                    }

                    case 0x0C: {
                        // Feature Flags — ignore
                        this.logger.debug('Config: Feature flags received');
                        break;
                    }

                    case 0x0D: {
                        // Update Tags — ignore
                        this.logger.debug('Config: Tags update received');
                        break;
                    }

                    case 0x0E: {
                        // Known Packs (clientbound) — respond with empty known packs
                        this.logger.debug('Config: Known packs request');
                        // Send Known Packs response (serverbound 0x07) — empty
                        const knownPacksWriter = new BufferWriter();
                        knownPacksWriter.writeVarInt(0); // 0 known packs
                        this.connection.sendPacket(0x07, knownPacksWriter.toBuffer());
                        break;
                    }

                    case 0x05: {
                        // Ping — respond with pong
                        this.logger.debug('Config: Ping received');
                        this.connection.sendPacket(0x02, packet.data); // Pong (serverbound 0x02)
                        break;
                    }

                    case 0x00: {
                        // Cookie Request — ignore
                        this.logger.debug('Config: Cookie request');
                        break;
                    }

                    case 0x09: {
                        // Add Resource Pack — respond with accepted (status 3 = accepted)
                        this.logger.debug('Config: Resource pack request');
                        break;
                    }

                    case 0x10: {
                        // Server Links — ignore
                        this.logger.debug('Config: Server links received');
                        break;
                    }

                    case 0x02: {
                        // Disconnect
                        const reader = new BufferReader(packet.data);
                        const reason = reader.readString();
                        this.logger.error(`Disconnected during configuration: ${reason}`);
                        finish(() => reject(new Error(`Disconnected during configuration: ${reason}`)));
                        break;
                    }

                    default: {
                        this.logger.debug(`Config: Unknown packet 0x${packet.id.toString(16)} (${packet.data.length} bytes)`);
                        break;
                    }
                }
            };

            this.connection.on('packet', configHandler);
            this.connection.on('close', onClose);
            this.connection.on('error', onError);
        });
    }

    // ─── Play State ─────────────────────────────────────

    private setupPlayStateHandlers(): void {
        if (this.playPacketListener) return;

        this.playPacketListener = (packet) => {
            this.emit('rawPacket', packet);
            this.handlePlayPacket(packet);

            // Call registered packet handlers
            const handlers = this.packetHandlers.get(packet.id);
            if (handlers) {
                for (const handler of handlers) {
                    try {
                        handler(packet.data);
                    } catch (err) {
                        this.logger.error(`Packet handler error for 0x${packet.id.toString(16)}:`, err);
                    }
                }
            }
        };

        this.connection.on('packet', this.playPacketListener);
    }

    private handlePlayPacket(packet: RawPacket): void {
        switch (packet.id) {
            case PlayClientboundPackets.KEEP_ALIVE: {
                const { keepAliveId } = parseKeepAlive(packet.data);
                this.connection.sendPacket(
                    PlayServerboundPackets.KEEP_ALIVE,
                    buildKeepAlivePacket(keepAliveId)
                );
                break;
            }

            case PlayClientboundPackets.CHUNK_BATCH_FINISHED: {
                // Must respond with chunk_batch_received or server kicks
                const writer = new BufferWriter();
                writer.writeFloat(20.0); // chunks per tick
                this.connection.sendPacket(
                    PlayServerboundPackets.CHUNK_BATCH_RECEIVED,
                    writer.toBuffer()
                );
                break;
            }

            case PlayClientboundPackets.LOGIN: {
                try {
                    const login = parseLoginPlay(packet.data);
                    this._entityId = login.entityId;
                    this._gameMode = login.gameMode;
                    this.entity.id = login.entityId;
                    this.world.dimension = login.dimensionName;
                    this.world.seaLevel = login.seaLevel;

                    this.logger.info(`Spawned in ${login.dimensionName} (Entity ID: ${login.entityId})`);

                    // Start physics tick (50ms = 20 ticks/sec like vanilla)
                    this.startPhysicsTick();

                    this.emit('spawn');
                } catch (err) {
                    this.logger.error('Failed to parse Login (Play):', err);
                }
                break;
            }

            case PlayClientboundPackets.PLAYER_POSITION: {
                try {
                    const pos = parsePlayerPosition(packet.data);

                    // Apply relative/absolute position based on flags
                    const flags = pos.flags;
                    const x = (flags & 0x01) ? this.entity.position.x + pos.x : pos.x;
                    const y = (flags & 0x02) ? this.entity.position.y + pos.y : pos.y;
                    const z = (flags & 0x04) ? this.entity.position.z + pos.z : pos.z;

                    this.entity.position = new Vec3(x, y, z);
                    this.entity.yaw = pos.yaw;
                    this.entity.pitch = pos.pitch;

                    // Must confirm teleportation
                    this.connection.sendPacket(
                        PlayServerboundPackets.CONFIRM_TELEPORTATION,
                        buildConfirmTeleportationPacket(pos.teleportId)
                    );

                    this.emit('position', this.entity.position);
                } catch (err) {
                    this.logger.error('Failed to parse Player Position:', err);
                }
                break;
            }

            case PlayClientboundPackets.SET_HEALTH: {
                const { health, food, saturation } = parseSetHealth(packet.data);
                this._health = health;
                this._food = food;
                this._saturation = saturation;
                this.emit('health', health, food, saturation);

                if (health <= 0 && this._isAlive) {
                    this._isAlive = false;
                    this.emit('death');
                    // Auto-respawn after short delay
                    setTimeout(() => {
                        if (!this._isAlive && this.connection.connected) {
                            this.respawn();
                        }
                    }, 1000);
                } else if (health > 0) {
                    this._isAlive = true;
                }
                break;
            }

            case PlayClientboundPackets.BLOCK_UPDATE: {
                try {
                    const update = parseBlockUpdate(packet.data);
                    this.world.setBlock(update.x, update.y, update.z, update.blockId);
                    this.emit('blockUpdate', update.x, update.y, update.z, update.blockId);
                } catch (err) {
                    this.logger.error('Failed to parse block update:', err);
                }
                break;
            }

            case PlayClientboundPackets.BOSS_BAR: {
                try {
                    const boss = parseBossBar(packet.data);
                    this.bossBars.handleBossBar(boss.uuid, boss.action, boss.data);
                } catch (err) {
                    this.logger.error('Failed to parse boss bar:', err);
                }
                break;
            }

            case PlayClientboundPackets.SPAWN_ENTITY: {
                try {
                    const spawn = parseSpawnEntity(packet.data);
                    const entity = new Entity(
                        spawn.entityId,
                        spawn.entityUUID,
                        spawn.type,
                        new Vec3(spawn.x, spawn.y, spawn.z)
                    );
                    entity.yaw = spawn.yaw;
                    entity.pitch = spawn.pitch;
                    this.entities.add(entity);
                    this.emit('entitySpawn', entity);
                } catch (err) {
                    this.logger.error('Failed to parse entity spawn:', err);
                }
                break;
            }

            case PlayClientboundPackets.REMOVE_ENTITIES: {
                try {
                    const { entityIds } = parseRemoveEntities(packet.data);
                    for (const entityId of entityIds) {
                        this.entities.remove(entityId);
                        this.emit('entityRemove', entityId);
                    }
                } catch (err) {
                    this.logger.error('Failed to parse entity removal:', err);
                }
                break;
            }

            case PlayClientboundPackets.ENTITY_POSITION: {
                try {
                    const pos = parseEntityPosition(packet.data);
                    const entity = this.entities.get(pos.entityId);
                    if (entity) {
                        entity.position = new Vec3(
                            entity.position.x + pos.deltaX,
                            entity.position.y + pos.deltaY,
                            entity.position.z + pos.deltaZ
                        );
                        this.emit('entityMove', pos.entityId, entity.position);
                    }
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.ENTITY_POSITION_AND_ROTATION: {
                try {
                    const pos = parseEntityPositionAndRotation(packet.data);
                    const entity = this.entities.get(pos.entityId);
                    if (entity) {
                        entity.position = new Vec3(
                            entity.position.x + pos.deltaX,
                            entity.position.y + pos.deltaY,
                            entity.position.z + pos.deltaZ
                        );
                        entity.yaw = pos.yaw;
                        entity.pitch = pos.pitch;
                        this.emit('entityMove', pos.entityId, entity.position);
                    }
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.SET_ENTITY_VELOCITY: {
                try {
                    const vel = parseEntityVelocity(packet.data);
                    this.emit('entityVelocity', vel.entityId, new Vec3(vel.velocityX, vel.velocityY, vel.velocityZ));
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.ENTITY_HEAD_ROTATION: {
                try {
                    const rot = parseEntityHeadRotation(packet.data);
                    const entity = this.entities.get(rot.entityId);
                    if (entity) {
                        entity.yaw = rot.headYaw;
                    }
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.GAME_EVENT: {
                try {
                    const ev = parseGameEvent(packet.data);
                    if (ev.event === GameEventType.CHANGE_GAME_MODE) {
                        this._gameMode = ev.value;
                    }
                    this.weather.handleGameEvent(ev.event, ev.value);
                    if (ev.event === GameEventType.START_WAITING_FOR_LEVEL_CHUNKS) {
                        // Send position confirmation after chunks start loading
                        this.connection.sendPacket(
                            PlayServerboundPackets.SET_PLAYER_POSITION_AND_ROTATION,
                            buildSetPlayerPositionAndRotationPacket(
                                this.entity.position.x, this.entity.position.y, this.entity.position.z,
                                this.entity.yaw, this.entity.pitch, true
                            )
                        );
                    }
                    this.emit('gameEvent', ev.event, ev.value);
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.RESPAWN: {
                try {
                    const resp = parseRespawn(packet.data);
                    this._gameMode = resp.gameMode;
                    this._isAlive = true;
                    this.world.dimension = resp.dimensionName;
                    this.emit('respawn', resp.dimensionName, resp.gameMode);
                    this.logger.info(`Respawned in ${resp.dimensionName}`);
                } catch (err) {
                    this.logger.error('Failed to parse respawn:', err);
                }
                break;
            }

            case PlayClientboundPackets.SET_EXPERIENCE: {
                try {
                    const exp = parseSetExperience(packet.data);
                    this._experience = exp.totalExperience;
                    this._level = exp.level;
                    this.emit('experience', exp.level, exp.experienceBar, exp.totalExperience);
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.UPDATE_TIME: {
                try {
                    const time = parseUpdateTime(packet.data);
                    this._worldAge = time.worldAge;
                    this._timeOfDay = time.timeOfDay;
                    this.emit('time', time.worldAge, time.timeOfDay);
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.SET_DEFAULT_SPAWN_POSITION: {
                try {
                    const sp = parseSetDefaultSpawnPosition(packet.data);
                    this._spawnPosition = new Vec3(sp.x, sp.y, sp.z);
                    this.emit('spawnPosition', sp.x, sp.y, sp.z);
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.OPEN_SCREEN: {
                try {
                    const open = parseOpenScreen(packet.data);
                    this.inventory.openWindow(open.windowId, 0);
                } catch (err) {
                    this.logger.error('Failed to parse open screen:', err);
                }
                break;
            }

            case PlayClientboundPackets.SET_CONTAINER_CONTENT: {
                try {
                    const reader = new BufferReader(packet.data);
                    const windowId = reader.readUByte();
                    const stateId = reader.readVarInt();
                    const slotCount = reader.readVarInt();
                    // Full slot component parsing is protocol-version dependent.
                    const items = new Array(slotCount).fill(null) as (ItemStack | null)[];
                    this.inventory.setContainerContent(windowId, items, stateId, null);
                } catch (err) {
                    this.logger.error('Failed to parse container content:', err);
                }
                break;
            }

            case PlayClientboundPackets.SET_CONTAINER_SLOT: {
                try {
                    const slot = parseSetContainerSlot(packet.data);
                    const item = Inventory.parseItem(new BufferReader(slot.slotData));
                    this.inventory.setSlot(slot.windowId, slot.slot, item, slot.stateId);
                    this.emit('inventoryUpdate', slot.slot, item);
                } catch (err) {
                    this.logger.error('Failed to parse container slot:', err);
                }
                break;
            }

            case PlayClientboundPackets.CONTAINER_CLOSE: {
                this.inventory.closeWindow();
                break;
            }

            case PlayClientboundPackets.PING: {
                try {
                    const reader = new BufferReader(packet.data);
                    const pingId = reader.readInt();
                    this.connection.sendPacket(
                        PlayServerboundPackets.PONG,
                        buildPongPacket(pingId)
                    );
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.ACKNOWLEDGE_BLOCK_CHANGE: {
                try {
                    parseAcknowledgeBlockChange(packet.data);
                } catch (_) { /* ignore */ }
                break;
            }

            case PlayClientboundPackets.DISCONNECT: {
                const { reason } = parseDisconnectPlay(packet.data);
                this.logger.warn(`Kicked: ${reason}`);
                this.stopPhysicsTick();
                this.emit('kicked', reason);
                break;
            }

            case PlayClientboundPackets.PLAYER_ABILITIES: {
                try {
                    const abilities = parsePlayerAbilities(packet.data);
                    this.logger.debug(`Abilities: flags=${abilities.flags} fly=${abilities.flyingSpeed} walk=${abilities.walkingSpeed}`);
                } catch (err) {
                    this.logger.error('Failed to parse abilities:', err);
                }
                break;
            }

            case PlayClientboundPackets.SYSTEM_CHAT: {
                try {
                    const chat = parseSystemChat(packet.data);
                    const message = ChatMessage.parse(chat.content);
                    this.emit('chatMessage', message, chat.isOverlay);
                    this.emit('chat', message.toString(), chat.isOverlay);
                } catch (_) { /* ignore */ }
                break;
            }
        }
    }

    // ─── Physics Tick ────────────────────────────────────

    private startPhysicsTick(): void {
        if (this.physicsInterval) return;
        this.physicsInterval = setInterval(() => {
            if (!this._isAlive || !this.connection.connected) return;
            // Send position to server every tick to stay "alive"
            try {
                this.connection.sendPacket(
                    PlayServerboundPackets.SET_PLAYER_POSITION_AND_ROTATION,
                    buildSetPlayerPositionAndRotationPacket(
                        this.entity.position.x, this.entity.position.y, this.entity.position.z,
                        this.entity.yaw, this.entity.pitch, true
                    )
                );
            } catch (_) {
                this.stopPhysicsTick();
            }
        }, 50);
    }

    private stopPhysicsTick(): void {
        if (this.physicsInterval) {
            clearInterval(this.physicsInterval);
            this.physicsInterval = null;
        }
    }

    // ─── Packet API ─────────────────────────────────────

    /**
     * Register a handler for a specific play-state packet ID.
     * Used by plugins to listen for specific packets.
     */
    onPacket(packetId: number, handler: (data: Buffer) => void): void {
        const handlers = this.packetHandlers.get(packetId) ?? [];
        handlers.push(handler);
        this.packetHandlers.set(packetId, handlers);
    }

    /**
     * Send a raw packet to the server.
     */
    sendPacket(packetId: number, data: Buffer): void {
        this.connection.sendPacket(packetId, data);
    }

    // ─── Property Getters ─────────────────────────────────

    get experience(): number { return this._experience; }
    get level(): number { return this._level; }
    get isSprinting(): boolean { return this._isSprinting; }
    get isSneaking(): boolean { return this._isSneaking; }
    get worldAge(): bigint { return this._worldAge; }
    get timeOfDay(): bigint { return this._timeOfDay; }
    get spawnPosition(): Vec3 { return this._spawnPosition; }

    // ─── High-Level API ─────────────────────────────────

    /**
     * Send a chat message.
     */
    chat(message: string): void {
        const chatPlugin = this.plugins.get<ChatPlugin>('chat');
        if (chatPlugin) {
            chatPlugin.chat(message);
        }
    }

    /**
     * Send a / command (e.g. bot.command('gamemode creative')).
     */
    command(cmd: string): void {
        this.connection.sendPacket(
            PlayServerboundPackets.CHAT_COMMAND,
            buildChatCommandPacket(cmd)
        );
    }

    /**
     * Attack an entity.
     */
    attack(entity: Entity): void {
        const combatPlugin = this.plugins.get<CombatPlugin>('combat');
        if (combatPlugin) {
            combatPlugin.attack(entity);
        }
    }

    /**
     * Attack entity by ID (raw packet).
     */
    attackEntity(entityId: number): void {
        this.connection.sendPacket(
            PlayServerboundPackets.INTERACT,
            buildInteractEntityPacket(entityId, InteractEntityType.ATTACK, this._isSneaking)
        );
        this.connection.sendPacket(
            PlayServerboundPackets.SWING_ARM,
            buildSwingArmPacket(0)
        );
    }

    /**
     * Right-click / use an entity (villager trade, mount, etc.).
     */
    useEntity(entityId: number, hand: number = 0): void {
        this.connection.sendPacket(
            PlayServerboundPackets.INTERACT,
            buildInteractEntityPacket(entityId, InteractEntityType.INTERACT, this._isSneaking, undefined, undefined, undefined, hand)
        );
    }

    /**
     * Set the bot's position (sends position packet to server).
     */
    setPosition(x: number, y: number, z: number, onGround: boolean = true): void {
        this.entity.position = new Vec3(x, y, z);
        this.entity.onGround = onGround;
        this.connection.sendPacket(
            PlayServerboundPackets.SET_PLAYER_POSITION,
            buildSetPlayerPositionPacket(x, y, z, onGround)
        );
    }

    /**
     * Set position and rotation.
     */
    setPositionAndRotation(
        x: number, y: number, z: number,
        yaw: number, pitch: number,
        onGround: boolean = true
    ): void {
        this.entity.position = new Vec3(x, y, z);
        this.entity.yaw = yaw;
        this.entity.pitch = pitch;
        this.entity.onGround = onGround;
        this.connection.sendPacket(
            PlayServerboundPackets.SET_PLAYER_POSITION_AND_ROTATION,
            buildSetPlayerPositionAndRotationPacket(x, y, z, yaw, pitch, onGround)
        );
    }

    /**
     * Look at a position.
     */
    lookAt(target: Vec3): void {
        const delta = target.subtract(this.entity.position);
        const distance = Math.sqrt(delta.x * delta.x + delta.z * delta.z);
        const yaw = -Math.atan2(delta.x, delta.z) * (180 / Math.PI);
        const pitch = -Math.atan2(delta.y, distance) * (180 / Math.PI);

        this.entity.yaw = yaw;
        this.entity.pitch = pitch;

        this.connection.sendPacket(
            PlayServerboundPackets.SET_PLAYER_POSITION_AND_ROTATION,
            buildSetPlayerPositionAndRotationPacket(
                this.entity.position.x,
                this.entity.position.y,
                this.entity.position.z,
                yaw,
                pitch,
                this.entity.onGround
            )
        );
    }

    /**
     * Start/stop sprinting.
     */
    sprint(enabled: boolean): void {
        this._isSprinting = enabled;
        this.connection.sendPacket(
            PlayServerboundPackets.PLAYER_COMMAND,
            buildPlayerCommandPacket(
                this._entityId,
                enabled ? PlayerCommandAction.START_SPRINTING : PlayerCommandAction.STOP_SPRINTING
            )
        );
    }

    /**
     * Start/stop sneaking.
     */
    sneak(enabled: boolean): void {
        this._isSneaking = enabled;
        this.connection.sendPacket(
            PlayServerboundPackets.PLAYER_COMMAND,
            buildPlayerCommandPacket(
                this._entityId,
                enabled ? PlayerCommandAction.START_SNEAKING : PlayerCommandAction.STOP_SNEAKING
            )
        );
    }

    /**
     * Start digging a block.
     */
    dig(x: number, y: number, z: number, face: number = 1): void {
        this._actionSequence++;
        // Start digging
        this.connection.sendPacket(
            PlayServerboundPackets.PLAYER_ACTION,
            buildPlayerActionPacket(PlayerActionStatus.STARTED_DIGGING, x, y, z, face, this._actionSequence)
        );

        // Swing arm animation
        this.connection.sendPacket(
            PlayServerboundPackets.SWING_ARM,
            buildSwingArmPacket(0)
        );

        // For creative mode, finish immediately
        if (this._gameMode === 1) {
            this._actionSequence++;
            this.connection.sendPacket(
                PlayServerboundPackets.PLAYER_ACTION,
                buildPlayerActionPacket(PlayerActionStatus.FINISHED_DIGGING, x, y, z, face, this._actionSequence)
            );
        }
    }

    /**
     * Place a block on a target block face.
     */
    placeBlock(x: number, y: number, z: number, face: number = 1, hand: number = 0): void {
        this._actionSequence++;
        this.connection.sendPacket(
            PlayServerboundPackets.USE_ITEM_ON,
            buildUseItemOnPacket(hand, x, y, z, face, 0.5, 0.5, 0.5, false, false, this._actionSequence)
        );
        this.connection.sendPacket(
            PlayServerboundPackets.SWING_ARM,
            buildSwingArmPacket(hand)
        );
    }

    /**
     * Use the item in hand (eat, throw, shoot bow, etc.).
     */
    useItem(hand: number = 0): void {
        this._actionSequence++;
        this.connection.sendPacket(
            PlayServerboundPackets.USE_ITEM,
            buildUseItemPacket(hand, this._actionSequence, this.entity.yaw, this.entity.pitch)
        );
    }

    /**
     * Select a hotbar slot (0-8).
     */
    setHeldItem(slot: number): void {
        if (slot < 0 || slot > 8) throw new Error('Slot must be 0-8');
        this.connection.sendPacket(
            PlayServerboundPackets.SET_HELD_ITEM,
            buildSetHeldItemPacket(slot)
        );
    }

    /**
     * Swing arm animation.
     */
    swingArm(hand: number = 0): void {
        this.connection.sendPacket(
            PlayServerboundPackets.SWING_ARM,
            buildSwingArmPacket(hand)
        );
    }

    /**
     * Drop the held item.
     */
    dropItem(dropStack: boolean = false): void {
        this._actionSequence++;
        this.connection.sendPacket(
            PlayServerboundPackets.PLAYER_ACTION,
            buildPlayerActionPacket(
                dropStack ? PlayerActionStatus.DROP_ITEM_STACK : PlayerActionStatus.DROP_ITEM,
                0, 0, 0, 0, this._actionSequence
            )
        );
    }

    /**
     * Swap items between main and off hand.
     */
    swapHands(): void {
        this._actionSequence++;
        this.connection.sendPacket(
            PlayServerboundPackets.PLAYER_ACTION,
            buildPlayerActionPacket(PlayerActionStatus.SWAP_ITEM_IN_HAND, 0, 0, 0, 0, this._actionSequence)
        );
    }

    /**
     * Toggle flying (creative/spectator mode).
     */
    fly(enabled: boolean): void {
        this.connection.sendPacket(
            PlayServerboundPackets.PLAYER_ABILITIES,
            buildPlayerAbilitiesServerboundPacket(enabled)
        );
    }

    /**
     * Respawn after death.
     */
    respawn(): void {
        this.connection.sendPacket(
            PlayServerboundPackets.CLIENT_STATUS,
            buildClientStatusPacket(ClientStatusAction.PERFORM_RESPAWN)
        );
        this._isAlive = true;
    }

    /**
     * Close the currently open container.
     */
    closeContainer(windowId: number = 0): void {
        this.connection.sendPacket(
            PlayServerboundPackets.CLOSE_CONTAINER,
            buildCloseContainerPacket(windowId)
        );
    }

    /**
     * Disconnect from the server.
     */
    disconnect(): void {
        this.stopPhysicsTick();

        if (this.playPacketListener) {
            this.connection.off('packet', this.playPacketListener);
            this.playPacketListener = null;
        }

        this.packetHandlers.clear();
        this.plugins.destroyAll();
        this.connection.disconnect();
        this.logger.info('Disconnected');
    }

    // ─── Block Finding ──────────────────────────────────────

    /**
     * Find blocks matching criteria in loaded chunks.
     * Returns blocks sorted by distance (nearest first).
     * 
     * @example
     * ```ts
     * const stones = bot.findBlocks({ matching: 1, maxDistance: 32, count: 10 });
     * ```
     */
    findBlocks(options: FindBlockOptions): FoundBlock[] {
        return findBlocks(this.world, {
            ...options,
            point: options.point ?? this.position,
        });
    }

    /**
     * Find the nearest block matching criteria.
     */
    findBlock(options: Omit<FindBlockOptions, 'count'>): FoundBlock | null {
        return findBlock(this.world, {
            ...options,
            point: options.point ?? this.position,
        });
    }
}

// ─── Factory Function ───────────────────────────────────

/**
 * Create and connect a bot.
 * 
 * @example
 * ```ts
 * import { createBot } from 'specprotocol';
 * 
 * const bot = await createBot({
 *   host: 'localhost',
 *   port: 25565,
 *   username: 'Bot',
 *   auth: 'offline',
 * });
 * 
 * bot.on('chat', (message) => {
 *   console.log('Chat:', message);
 * });
 * 
 * bot.on('spawn', () => {
 *   bot.chat('Hello world!');
 * });
 * ```
 */
export async function createBot(options: BotOptions): Promise<Bot> {
    const bot = new Bot(options);
    await bot.connect();
    return bot;
}
