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
    buildConfirmTeleportationPacket,
    buildSetPlayerPositionPacket,
    buildSetPlayerPositionAndRotationPacket,
    buildSetPlayerRotationPacket,
    buildSetPlayerOnGroundPacket,
    buildPlayerActionPacket,
    buildSetHeldItemPacket,
    buildPlayerCommandPacket,
    buildClientStatusPacket,
    buildChatMessagePacket,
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
import {
    resolvePacketId,
    resolveProtocolInfo,
    type ProtocolVersionInput,
    type ResolvedProtocolInfo,
} from './protocol/version.js';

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

const MISSING_PACKET_ID = -1;

interface LoginClientPacketIds {
    disconnect: number;
    encryptionBegin: number;
    success: number;
    compress: number;
    loginPluginRequest: number;
}

interface LoginServerPacketIds {
    loginStart: number;
    encryptionBegin: number;
    loginPluginResponse: number;
    loginAcknowledged: number;
}

interface ConfigurationClientPacketIds {
    disconnect: number;
    finishConfiguration: number;
    keepAlive: number;
    ping: number;
    customPayload: number;
    registryData: number;
    featureFlags: number;
    tags: number;
    selectKnownPacks: number;
    cookieRequest: number;
    addResourcePack: number;
    serverLinks: number;
}

interface ConfigurationServerPacketIds {
    finishConfiguration: number;
    keepAlive: number;
    pong: number;
    selectKnownPacks: number;
}

interface PlayClientPacketIds {
    keepAlive: number;
    chunkBatchFinished: number;
    login: number;
    position: number;
    updateHealth: number;
    blockChange: number;
    bossBar: number;
    spawnEntity: number;
    entityDestroy: number;
    relEntityMove: number;
    entityMoveLook: number;
    entityVelocity: number;
    entityHeadRotation: number;
    gameStateChange: number;
    respawn: number;
    experience: number;
    updateTime: number;
    spawnPosition: number;
    openWindow: number;
    windowItems: number;
    setSlot: number;
    closeWindow: number;
    ping: number;
    acknowledgePlayerDigging: number;
    disconnect: number;
    abilities: number;
    systemChat: number;
    profilelessChat: number;
    legacyChat: number;
}

interface PlayServerPacketIds {
    keepAlive: number;
    chunkBatchReceived: number;
    teleportConfirm: number;
    position: number;
    positionLook: number;
    look: number;
    flying: number;
    chat: number;
    chatMessage: number;
    chatCommand: number;
    useEntity: number;
    armAnimation: number;
    entityAction: number;
    blockDig: number;
    blockPlace: number;
    useItem: number;
    heldItemSlot: number;
    abilities: number;
    clientCommand: number;
    closeWindow: number;
    pong: number;
}

// ─── Bot Options ────────────────────────────────────────

export interface BotOptions {
    host: string;
    port?: number;
    username: string;
    /** 'offline' for cracked servers, 'microsoft' for online mode */
    auth?: 'offline' | 'microsoft';
    /** Protocol version (default: latest supported) */
    version?: ProtocolVersionInput;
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
    private readonly options: {
        host: string;
        port: number;
        version: number;
        viewDistance: number;
    };
    private readonly protocolInfo: ResolvedProtocolInfo;
    private readonly loginClientIds: LoginClientPacketIds;
    private readonly loginServerIds: LoginServerPacketIds;
    private readonly configurationClientIds: ConfigurationClientPacketIds;
    private readonly configurationServerIds: ConfigurationServerPacketIds;
    private readonly playClientIds: PlayClientPacketIds;
    private readonly playServerIds: PlayServerPacketIds;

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

        this.protocolInfo = resolveProtocolInfo(options.version ?? PROTOCOL_VERSION);

        this.options = {
            host: options.host,
            port: options.port ?? 25565,
            version: this.protocolInfo.protocolVersion,
            viewDistance: options.viewDistance ?? 10,
        };

        this.authMode = options.auth ?? 'offline';
        this._username = options.username;

        this.logger = new Logger('Bot', options.logLevel ?? LogLevel.INFO);
        this.logger.info(
            `Using protocol ${this.protocolInfo.protocolVersion} (${this.protocolInfo.minecraftVersion})`
        );

        const missing = MISSING_PACKET_ID;
        const loginToClient = this.protocolInfo.packetMappings.login.toClient;
        const loginToServer = this.protocolInfo.packetMappings.login.toServer;
        const configToClient = this.protocolInfo.packetMappings.configuration?.toClient ?? {};
        const configToServer = this.protocolInfo.packetMappings.configuration?.toServer ?? {};
        const playToClient = this.protocolInfo.packetMappings.play.toClient;
        const playToServer = this.protocolInfo.packetMappings.play.toServer;

        this.loginClientIds = {
            disconnect: resolvePacketId(loginToClient, ['disconnect']) ?? missing,
            encryptionBegin: resolvePacketId(loginToClient, ['encryption_begin']) ?? missing,
            success: resolvePacketId(loginToClient, ['success']) ?? missing,
            compress: resolvePacketId(loginToClient, ['compress']) ?? missing,
            loginPluginRequest: resolvePacketId(loginToClient, ['login_plugin_request']) ?? missing,
        };

        this.loginServerIds = {
            loginStart: resolvePacketId(loginToServer, ['login_start']) ?? missing,
            encryptionBegin: resolvePacketId(loginToServer, ['encryption_begin']) ?? missing,
            loginPluginResponse: resolvePacketId(loginToServer, ['login_plugin_response']) ?? missing,
            loginAcknowledged: resolvePacketId(loginToServer, ['login_acknowledged']) ?? missing,
        };

        this.configurationClientIds = {
            disconnect: resolvePacketId(configToClient, ['disconnect']) ?? missing,
            finishConfiguration: resolvePacketId(configToClient, ['finish_configuration']) ?? missing,
            keepAlive: resolvePacketId(configToClient, ['keep_alive']) ?? missing,
            ping: resolvePacketId(configToClient, ['ping']) ?? missing,
            customPayload: resolvePacketId(configToClient, ['custom_payload']) ?? missing,
            registryData: resolvePacketId(configToClient, ['registry_data']) ?? missing,
            featureFlags: resolvePacketId(configToClient, ['feature_flags']) ?? missing,
            tags: resolvePacketId(configToClient, ['tags']) ?? missing,
            selectKnownPacks: resolvePacketId(configToClient, ['select_known_packs']) ?? missing,
            cookieRequest: resolvePacketId(configToClient, ['cookie_request']) ?? missing,
            addResourcePack: resolvePacketId(configToClient, ['add_resource_pack', 'resource_pack_send']) ?? missing,
            serverLinks: resolvePacketId(configToClient, ['server_links']) ?? missing,
        };

        this.configurationServerIds = {
            finishConfiguration: resolvePacketId(configToServer, ['finish_configuration']) ?? missing,
            keepAlive: resolvePacketId(configToServer, ['keep_alive']) ?? missing,
            pong: resolvePacketId(configToServer, ['pong']) ?? missing,
            selectKnownPacks: resolvePacketId(configToServer, ['select_known_packs']) ?? missing,
        };

        this.playClientIds = {
            keepAlive: resolvePacketId(playToClient, ['keep_alive']) ?? missing,
            chunkBatchFinished: resolvePacketId(playToClient, ['chunk_batch_finished']) ?? missing,
            login: resolvePacketId(playToClient, ['login']) ?? missing,
            position: resolvePacketId(playToClient, ['position']) ?? missing,
            updateHealth: resolvePacketId(playToClient, ['update_health']) ?? missing,
            blockChange: resolvePacketId(playToClient, ['block_change']) ?? missing,
            bossBar: resolvePacketId(playToClient, ['boss_bar']) ?? missing,
            spawnEntity: resolvePacketId(playToClient, ['spawn_entity']) ?? missing,
            entityDestroy: resolvePacketId(playToClient, ['entity_destroy']) ?? missing,
            relEntityMove: resolvePacketId(playToClient, ['rel_entity_move']) ?? missing,
            entityMoveLook: resolvePacketId(playToClient, ['entity_move_look']) ?? missing,
            entityVelocity: resolvePacketId(playToClient, ['entity_velocity']) ?? missing,
            entityHeadRotation: resolvePacketId(playToClient, ['entity_head_rotation']) ?? missing,
            gameStateChange: resolvePacketId(playToClient, ['game_state_change']) ?? missing,
            respawn: resolvePacketId(playToClient, ['respawn']) ?? missing,
            experience: resolvePacketId(playToClient, ['experience']) ?? missing,
            updateTime: resolvePacketId(playToClient, ['update_time']) ?? missing,
            spawnPosition: resolvePacketId(playToClient, ['spawn_position']) ?? missing,
            openWindow: resolvePacketId(playToClient, ['open_window']) ?? missing,
            windowItems: resolvePacketId(playToClient, ['window_items']) ?? missing,
            setSlot: resolvePacketId(playToClient, ['set_slot']) ?? missing,
            closeWindow: resolvePacketId(playToClient, ['close_window']) ?? missing,
            ping: resolvePacketId(playToClient, ['ping']) ?? missing,
            acknowledgePlayerDigging: resolvePacketId(playToClient, ['acknowledge_player_digging']) ?? missing,
            disconnect: resolvePacketId(playToClient, ['kick_disconnect']) ?? missing,
            abilities: resolvePacketId(playToClient, ['abilities']) ?? missing,
            systemChat: resolvePacketId(playToClient, ['system_chat']) ?? missing,
            profilelessChat: resolvePacketId(playToClient, ['profileless_chat']) ?? missing,
            legacyChat: resolvePacketId(playToClient, ['chat']) ?? missing,
        };

        this.playServerIds = {
            keepAlive: resolvePacketId(playToServer, ['keep_alive']) ?? missing,
            chunkBatchReceived: resolvePacketId(playToServer, ['chunk_batch_received']) ?? missing,
            teleportConfirm: resolvePacketId(playToServer, ['teleport_confirm']) ?? missing,
            position: resolvePacketId(playToServer, ['position']) ?? missing,
            positionLook: resolvePacketId(playToServer, ['position_look']) ?? missing,
            look: resolvePacketId(playToServer, ['look']) ?? missing,
            flying: resolvePacketId(playToServer, ['flying']) ?? missing,
            chat: resolvePacketId(playToServer, ['chat']) ?? missing,
            chatMessage: resolvePacketId(playToServer, ['chat_message']) ?? missing,
            chatCommand: resolvePacketId(playToServer, ['chat_command']) ?? missing,
            useEntity: resolvePacketId(playToServer, ['use_entity']) ?? missing,
            armAnimation: resolvePacketId(playToServer, ['arm_animation']) ?? missing,
            entityAction: resolvePacketId(playToServer, ['entity_action']) ?? missing,
            blockDig: resolvePacketId(playToServer, ['block_dig']) ?? missing,
            blockPlace: resolvePacketId(playToServer, ['block_place']) ?? missing,
            useItem: resolvePacketId(playToServer, ['use_item']) ?? missing,
            heldItemSlot: resolvePacketId(playToServer, ['held_item_slot']) ?? missing,
            abilities: resolvePacketId(playToServer, ['abilities']) ?? missing,
            clientCommand: resolvePacketId(playToServer, ['client_command']) ?? missing,
            closeWindow: resolvePacketId(playToServer, ['close_window']) ?? missing,
            pong: resolvePacketId(playToServer, ['pong']) ?? missing,
        };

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

    private requirePacketId(packetId: number, packetName: string): number {
        if (packetId === MISSING_PACKET_ID) {
            throw new Error(
                `Packet '${packetName}' is unavailable for protocol ${this.options.version} (${this.protocolInfo.minecraftVersion})`
            );
        }
        return packetId;
    }

    private sendPlayPacket(packetId: number, data: Buffer, packetName: string): void {
        this.connection.sendPacket(this.requirePacketId(packetId, packetName), data);
    }

    private emitChatFromComponent(rawContent: string, isOverlay: boolean): void {
        const message = ChatMessage.parse(rawContent);
        this.emit('chatMessage', message, isOverlay);
        this.emit('chat', message.toString(), isOverlay);
    }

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
            this.requirePacketId(this.loginServerIds.loginStart, 'login_start'),
            buildLoginStartPacket(this._username, uuid, this.options.version)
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
            case this.loginClientIds.encryptionBegin: {
                await this.handleEncryptionRequest(packet.data);
                break;
            }

            case this.loginClientIds.compress: {
                const { threshold } = parseSetCompressionPacket(packet.data);
                this.connection.enableCompression(threshold);
                this.logger.info(`Compression enabled (threshold: ${threshold})`);
                break;
            }

            case this.loginClientIds.success: {
                const success = parseLoginSuccessPacket(packet.data, this.options.version);
                this._username = success.username;
                this._uuid = success.uuid;
                this.logger.info(`Login successful! ${success.username} (${success.uuid})`);

                // Send Login Acknowledged
                if (this.loginServerIds.loginAcknowledged !== MISSING_PACKET_ID) {
                    this.connection.sendPacket(
                        this.loginServerIds.loginAcknowledged,
                        buildLoginAcknowledgedPacket()
                    );
                }

                // Remove login handler FIRST, then enter Configuration state
                onComplete();

                // Enter Configuration state — handle config packets before Play
                if (this.protocolInfo.supportsConfigurationState) {
                    this.handleConfigurationState().then(() => {
                        this.setupPlayStateHandlers();
                        this.emit('login');
                    }).catch((err: unknown) => {
                        this.logger.error('Configuration state failed:', err);
                        const error = err instanceof Error ? err : new Error(String(err));
                        this.emit('error', error);
                        this.disconnect();
                    });
                } else {
                    this.setupPlayStateHandlers();
                    this.emit('login');
                }
                break;
            }

            case this.loginClientIds.disconnect: {
                const { reason } = parseDisconnectPacket(packet.data);
                this.logger.error(`Disconnected during login: ${reason}`);
                this.emit('kicked', reason);
                throw new Error(`Disconnected during login: ${reason}`);
            }

            case this.loginClientIds.loginPluginRequest: {
                const pluginReq = parseLoginPluginRequestPacket(packet.data);
                this.logger.debug(`Login plugin request: ${pluginReq.channel}`);
                // Respond with "not understood"
                if (this.loginServerIds.loginPluginResponse !== MISSING_PACKET_ID) {
                    this.connection.sendPacket(
                        this.loginServerIds.loginPluginResponse,
                        buildLoginPluginResponsePacket(pluginReq.messageId)
                    );
                }
                break;
            }
        }
    }

    private async handleEncryptionRequest(data: Buffer): Promise<void> {
        const request = parseEncryptionRequestPacket(data, this.options.version);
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
            this.requirePacketId(this.loginServerIds.encryptionBegin, 'encryption_begin'),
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
     * Example configuration clientbound packet IDs (latest protocol):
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
                    case this.configurationClientIds.finishConfiguration: {
                        // Finish Configuration (clientbound)
                        this.logger.info('Configuration complete, entering Play state...');

                        // Send Acknowledge Finish Configuration (serverbound)
                        this.connection.sendPacket(
                            this.requirePacketId(this.configurationServerIds.finishConfiguration, 'finish_configuration'),
                            Buffer.alloc(0)
                        );

                        finish(resolve);
                        break;
                    }

                    case this.configurationClientIds.keepAlive: {
                        // Keep Alive (clientbound) — must respond or get kicked
                        if (this.configurationServerIds.keepAlive !== MISSING_PACKET_ID) {
                            this.connection.sendPacket(this.configurationServerIds.keepAlive, packet.data);
                        }
                        break;
                    }

                    case this.configurationClientIds.customPayload: {
                        // Plugin Message (clientbound) — ignore
                        this.logger.debug('Config: Plugin message received');
                        break;
                    }

                    case this.configurationClientIds.registryData: {
                        // Registry Data — ignore (we don't track registry data yet)
                        this.logger.debug('Config: Registry data received');
                        break;
                    }

                    case this.configurationClientIds.featureFlags: {
                        // Feature Flags — ignore
                        this.logger.debug('Config: Feature flags received');
                        break;
                    }

                    case this.configurationClientIds.tags: {
                        // Update Tags — ignore
                        this.logger.debug('Config: Tags update received');
                        break;
                    }

                    case this.configurationClientIds.selectKnownPacks: {
                        // Known Packs (clientbound) — respond with empty known packs
                        this.logger.debug('Config: Known packs request');
                        // Send Known Packs response (serverbound 0x07) — empty
                        const knownPacksWriter = new BufferWriter();
                        knownPacksWriter.writeVarInt(0); // 0 known packs
                        if (this.configurationServerIds.selectKnownPacks !== MISSING_PACKET_ID) {
                            this.connection.sendPacket(
                                this.configurationServerIds.selectKnownPacks,
                                knownPacksWriter.toBuffer()
                            );
                        }
                        break;
                    }

                    case this.configurationClientIds.ping: {
                        // Ping — respond with pong
                        this.logger.debug('Config: Ping received');
                        if (this.configurationServerIds.pong !== MISSING_PACKET_ID) {
                            this.connection.sendPacket(this.configurationServerIds.pong, packet.data);
                        }
                        break;
                    }

                    case this.configurationClientIds.cookieRequest: {
                        // Cookie Request — ignore
                        this.logger.debug('Config: Cookie request');
                        break;
                    }

                    case this.configurationClientIds.addResourcePack: {
                        // Add Resource Pack — respond with accepted (status 3 = accepted)
                        this.logger.debug('Config: Resource pack request');
                        break;
                    }

                    case this.configurationClientIds.serverLinks: {
                        // Server Links — ignore
                        this.logger.debug('Config: Server links received');
                        break;
                    }

                    case this.configurationClientIds.disconnect: {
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
            case this.playClientIds.keepAlive: {
                if (this.playServerIds.keepAlive !== MISSING_PACKET_ID) {
                    // Keep alive payload type changes by protocol; echo raw payload safely.
                    this.connection.sendPacket(this.playServerIds.keepAlive, packet.data);
                }
                break;
            }

            case this.playClientIds.chunkBatchFinished: {
                // Must respond with chunk_batch_received or server kicks
                if (this.playServerIds.chunkBatchReceived !== MISSING_PACKET_ID) {
                    const writer = new BufferWriter();
                    writer.writeFloat(20.0); // chunks per tick
                    this.connection.sendPacket(
                        this.playServerIds.chunkBatchReceived,
                        writer.toBuffer()
                    );
                }
                break;
            }

            case this.playClientIds.login: {
                try {
                    const login = parseLoginPlay(packet.data, this.options.version);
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

            case this.playClientIds.position: {
                try {
                    const pos = parsePlayerPosition(packet.data, this.options.version);

                    // Apply relative/absolute position based on flags
                    const flags = pos.flags;
                    const x = (flags & 0x01) ? this.entity.position.x + pos.x : pos.x;
                    const y = (flags & 0x02) ? this.entity.position.y + pos.y : pos.y;
                    const z = (flags & 0x04) ? this.entity.position.z + pos.z : pos.z;

                    this.entity.position = new Vec3(x, y, z);
                    this.entity.yaw = pos.yaw;
                    this.entity.pitch = pos.pitch;

                    // Must confirm teleportation
                    if (
                        this.playServerIds.teleportConfirm !== MISSING_PACKET_ID &&
                        pos.teleportId >= 0
                    ) {
                        this.connection.sendPacket(
                            this.playServerIds.teleportConfirm,
                            buildConfirmTeleportationPacket(pos.teleportId)
                        );
                    }

                    this.emit('position', this.entity.position);
                } catch (err) {
                    this.logger.error('Failed to parse Player Position:', err);
                }
                break;
            }

            case this.playClientIds.updateHealth: {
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

            case this.playClientIds.blockChange: {
                try {
                    const update = parseBlockUpdate(packet.data);
                    this.world.setBlock(update.x, update.y, update.z, update.blockId);
                    this.emit('blockUpdate', update.x, update.y, update.z, update.blockId);
                } catch (err) {
                    this.logger.error('Failed to parse block update:', err);
                }
                break;
            }

            case this.playClientIds.bossBar: {
                try {
                    const boss = parseBossBar(packet.data);
                    this.bossBars.handleBossBar(boss.uuid, boss.action, boss.data);
                } catch (err) {
                    this.logger.error('Failed to parse boss bar:', err);
                }
                break;
            }

            case this.playClientIds.spawnEntity: {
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

            case this.playClientIds.entityDestroy: {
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

            case this.playClientIds.relEntityMove: {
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

            case this.playClientIds.entityMoveLook: {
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

            case this.playClientIds.entityVelocity: {
                try {
                    const vel = parseEntityVelocity(packet.data);
                    this.emit('entityVelocity', vel.entityId, new Vec3(vel.velocityX, vel.velocityY, vel.velocityZ));
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.entityHeadRotation: {
                try {
                    const rot = parseEntityHeadRotation(packet.data);
                    const entity = this.entities.get(rot.entityId);
                    if (entity) {
                        entity.yaw = rot.headYaw;
                    }
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.gameStateChange: {
                try {
                    const ev = parseGameEvent(packet.data);
                    if (ev.event === GameEventType.CHANGE_GAME_MODE) {
                        this._gameMode = ev.value;
                    }
                    this.weather.handleGameEvent(ev.event, ev.value);
                    if (ev.event === GameEventType.START_WAITING_FOR_LEVEL_CHUNKS) {
                        // Send position confirmation after chunks start loading
                        if (this.playServerIds.positionLook !== MISSING_PACKET_ID) {
                            this.connection.sendPacket(
                                this.playServerIds.positionLook,
                                buildSetPlayerPositionAndRotationPacket(
                                    this.entity.position.x, this.entity.position.y, this.entity.position.z,
                                    this.entity.yaw, this.entity.pitch, true,
                                    this.options.version
                                )
                            );
                        }
                    }
                    this.emit('gameEvent', ev.event, ev.value);
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.respawn: {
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

            case this.playClientIds.experience: {
                try {
                    const exp = parseSetExperience(packet.data);
                    this._experience = exp.totalExperience;
                    this._level = exp.level;
                    this.emit('experience', exp.level, exp.experienceBar, exp.totalExperience);
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.updateTime: {
                try {
                    const time = parseUpdateTime(packet.data);
                    this._worldAge = time.worldAge;
                    this._timeOfDay = time.timeOfDay;
                    this.emit('time', time.worldAge, time.timeOfDay);
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.spawnPosition: {
                try {
                    const sp = parseSetDefaultSpawnPosition(packet.data);
                    this._spawnPosition = new Vec3(sp.x, sp.y, sp.z);
                    this.emit('spawnPosition', sp.x, sp.y, sp.z);
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.openWindow: {
                try {
                    const open = parseOpenScreen(packet.data);
                    this.inventory.openWindow(open.windowId, 0);
                } catch (err) {
                    this.logger.error('Failed to parse open screen:', err);
                }
                break;
            }

            case this.playClientIds.windowItems: {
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

            case this.playClientIds.setSlot: {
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

            case this.playClientIds.closeWindow: {
                this.inventory.closeWindow();
                break;
            }

            case this.playClientIds.ping: {
                try {
                    const reader = new BufferReader(packet.data);
                    const pingId = reader.readInt();
                    if (this.playServerIds.pong !== MISSING_PACKET_ID) {
                        this.connection.sendPacket(
                            this.playServerIds.pong,
                            buildPongPacket(pingId)
                        );
                    }
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.acknowledgePlayerDigging: {
                try {
                    parseAcknowledgeBlockChange(packet.data);
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.disconnect: {
                const { reason } = parseDisconnectPlay(packet.data);
                this.logger.warn(`Kicked: ${reason}`);
                this.stopPhysicsTick();
                this.emit('kicked', reason);
                break;
            }

            case this.playClientIds.abilities: {
                try {
                    const abilities = parsePlayerAbilities(packet.data);
                    this.logger.debug(`Abilities: flags=${abilities.flags} fly=${abilities.flyingSpeed} walk=${abilities.walkingSpeed}`);
                } catch (err) {
                    this.logger.error('Failed to parse abilities:', err);
                }
                break;
            }

            case this.playClientIds.systemChat: {
                try {
                    const chat = parseSystemChat(packet.data);
                    this.emitChatFromComponent(chat.content, chat.isOverlay);
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.profilelessChat: {
                try {
                    const reader = new BufferReader(packet.data);
                    const content = reader.readString();
                    this.emitChatFromComponent(content, false);
                } catch (_) { /* ignore */ }
                break;
            }

            case this.playClientIds.legacyChat: {
                try {
                    const reader = new BufferReader(packet.data);
                    const content = reader.readString();
                    const position = reader.remaining > 0 ? reader.readByte() : 0;
                    this.emitChatFromComponent(content, position === 2);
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
                this.sendPlayPacket(
                    this.playServerIds.positionLook,
                    buildSetPlayerPositionAndRotationPacket(
                        this.entity.position.x,
                        this.entity.position.y,
                        this.entity.position.z,
                        this.entity.yaw,
                        this.entity.pitch,
                        true,
                        this.options.version
                    ),
                    'position_look'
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
        if (this.playServerIds.chatMessage !== MISSING_PACKET_ID) {
            this.sendPlayPacket(
                this.playServerIds.chatMessage,
                buildChatMessagePacket(message, this.options.version),
                'chat_message'
            );
            return;
        }

        if (this.playServerIds.chat !== MISSING_PACKET_ID) {
            this.sendPlayPacket(
                this.playServerIds.chat,
                buildChatMessagePacket(message, this.options.version),
                'chat'
            );
            return;
        }

        throw new Error(`Chat is not supported for protocol ${this.options.version}`);
    }

    /**
     * Send a / command (e.g. bot.command('gamemode creative')).
     */
    command(cmd: string): void {
        if (this.playServerIds.chatCommand !== MISSING_PACKET_ID) {
            try {
                this.sendPlayPacket(
                    this.playServerIds.chatCommand,
                    buildChatCommandPacket(cmd, this.options.version),
                    'chat_command'
                );
                return;
            } catch (_) {
                // Fallback to plain chat command below.
            }
        }

        this.chat(`/${cmd}`);
    }

    /**
     * Attack an entity.
     */
    attack(entity: Entity): void {
        this.attackEntity(entity.id);
    }

    /**
     * Attack entity by ID (raw packet).
     */
    attackEntity(entityId: number): void {
        this.sendPlayPacket(
            this.playServerIds.useEntity,
            buildInteractEntityPacket(
                entityId,
                InteractEntityType.ATTACK,
                this._isSneaking,
                undefined,
                undefined,
                undefined,
                undefined,
                this.options.version
            ),
            'use_entity'
        );
        this.sendPlayPacket(
            this.playServerIds.armAnimation,
            buildSwingArmPacket(0, this.options.version),
            'arm_animation'
        );
    }

    /**
     * Right-click / use an entity (villager trade, mount, etc.).
     */
    useEntity(entityId: number, hand: number = 0): void {
        this.sendPlayPacket(
            this.playServerIds.useEntity,
            buildInteractEntityPacket(
                entityId,
                InteractEntityType.INTERACT,
                this._isSneaking,
                undefined,
                undefined,
                undefined,
                hand,
                this.options.version
            ),
            'use_entity'
        );
    }

    /**
     * Set the bot's position (sends position packet to server).
     */
    setPosition(x: number, y: number, z: number, onGround: boolean = true): void {
        this.entity.position = new Vec3(x, y, z);
        this.entity.onGround = onGround;
        this.sendPlayPacket(
            this.playServerIds.position,
            buildSetPlayerPositionPacket(x, y, z, onGround, this.options.version),
            'position'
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
        this.sendPlayPacket(
            this.playServerIds.positionLook,
            buildSetPlayerPositionAndRotationPacket(x, y, z, yaw, pitch, onGround, this.options.version),
            'position_look'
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

        this.sendPlayPacket(
            this.playServerIds.positionLook,
            buildSetPlayerPositionAndRotationPacket(
                this.entity.position.x,
                this.entity.position.y,
                this.entity.position.z,
                yaw,
                pitch,
                this.entity.onGround,
                this.options.version
            ),
            'position_look'
        );
    }

    /**
     * Start/stop sprinting.
     */
    sprint(enabled: boolean): void {
        this._isSprinting = enabled;
        this.sendPlayPacket(
            this.playServerIds.entityAction,
            buildPlayerCommandPacket(
                this._entityId,
                enabled ? PlayerCommandAction.START_SPRINTING : PlayerCommandAction.STOP_SPRINTING
            ),
            'entity_action'
        );
    }

    /**
     * Start/stop sneaking.
     */
    sneak(enabled: boolean): void {
        this._isSneaking = enabled;
        this.sendPlayPacket(
            this.playServerIds.entityAction,
            buildPlayerCommandPacket(
                this._entityId,
                enabled ? PlayerCommandAction.START_SNEAKING : PlayerCommandAction.STOP_SNEAKING
            ),
            'entity_action'
        );
    }

    /**
     * Start digging a block.
     */
    dig(x: number, y: number, z: number, face: number = 1): void {
        this._actionSequence++;
        // Start digging
        this.sendPlayPacket(
            this.playServerIds.blockDig,
            buildPlayerActionPacket(
                PlayerActionStatus.STARTED_DIGGING,
                x,
                y,
                z,
                face,
                this._actionSequence,
                this.options.version
            ),
            'block_dig'
        );

        // Swing arm animation
        this.sendPlayPacket(
            this.playServerIds.armAnimation,
            buildSwingArmPacket(0, this.options.version),
            'arm_animation'
        );

        // For creative mode, finish immediately
        if (this._gameMode === 1) {
            this._actionSequence++;
            this.sendPlayPacket(
                this.playServerIds.blockDig,
                buildPlayerActionPacket(
                    PlayerActionStatus.FINISHED_DIGGING,
                    x,
                    y,
                    z,
                    face,
                    this._actionSequence,
                    this.options.version
                ),
                'block_dig'
            );
        }
    }

    /**
     * Place a block on a target block face.
     */
    placeBlock(x: number, y: number, z: number, face: number = 1, hand: number = 0): void {
        this._actionSequence++;
        this.sendPlayPacket(
            this.playServerIds.blockPlace,
            buildUseItemOnPacket(
                hand,
                x,
                y,
                z,
                face,
                0.5,
                0.5,
                0.5,
                false,
                false,
                this._actionSequence,
                this.options.version
            ),
            'block_place'
        );
        this.sendPlayPacket(
            this.playServerIds.armAnimation,
            buildSwingArmPacket(hand, this.options.version),
            'arm_animation'
        );
    }

    /**
     * Use the item in hand (eat, throw, shoot bow, etc.).
     */
    useItem(hand: number = 0): void {
        this._actionSequence++;
        this.sendPlayPacket(
            this.playServerIds.useItem,
            buildUseItemPacket(
                hand,
                this._actionSequence,
                this.entity.yaw,
                this.entity.pitch,
                this.options.version
            ),
            'use_item'
        );
    }

    /**
     * Select a hotbar slot (0-8).
     */
    setHeldItem(slot: number): void {
        if (slot < 0 || slot > 8) throw new Error('Slot must be 0-8');
        this.sendPlayPacket(
            this.playServerIds.heldItemSlot,
            buildSetHeldItemPacket(slot),
            'held_item_slot'
        );
    }

    /**
     * Swing arm animation.
     */
    swingArm(hand: number = 0): void {
        this.sendPlayPacket(
            this.playServerIds.armAnimation,
            buildSwingArmPacket(hand, this.options.version),
            'arm_animation'
        );
    }

    /**
     * Drop the held item.
     */
    dropItem(dropStack: boolean = false): void {
        this._actionSequence++;
        this.sendPlayPacket(
            this.playServerIds.blockDig,
            buildPlayerActionPacket(
                dropStack ? PlayerActionStatus.DROP_ITEM_STACK : PlayerActionStatus.DROP_ITEM,
                0,
                0,
                0,
                0,
                this._actionSequence,
                this.options.version
            ),
            'block_dig'
        );
    }

    /**
     * Swap items between main and off hand.
     */
    swapHands(): void {
        this._actionSequence++;
        this.sendPlayPacket(
            this.playServerIds.blockDig,
            buildPlayerActionPacket(
                PlayerActionStatus.SWAP_ITEM_IN_HAND,
                0,
                0,
                0,
                0,
                this._actionSequence,
                this.options.version
            ),
            'block_dig'
        );
    }

    /**
     * Toggle flying (creative/spectator mode).
     */
    fly(enabled: boolean): void {
        this.sendPlayPacket(
            this.playServerIds.abilities,
            buildPlayerAbilitiesServerboundPacket(enabled, this.options.version),
            'abilities'
        );
    }

    /**
     * Respawn after death.
     */
    respawn(): void {
        this.sendPlayPacket(
            this.playServerIds.clientCommand,
            buildClientStatusPacket(ClientStatusAction.PERFORM_RESPAWN),
            'client_command'
        );
        this._isAlive = true;
    }

    /**
     * Close the currently open container.
     */
    closeContainer(windowId: number = 0): void {
        this.sendPlayPacket(
            this.playServerIds.closeWindow,
            buildCloseContainerPacket(windowId),
            'close_window'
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
