/**
 * Play State — the main game state.
 * 
 * Contains packet definitions for the most common play-state packets.
 * Minecraft has 900+ packet types in Play state; we implement the essential ones
 * and provide raw packet access for the rest.
 */

import { BufferReader, BufferWriter } from '../types.js';
import { PROTOCOL_VERSION } from './handshake.js';

// ─── Play Serverbound Packet IDs (Client → Server) ─────

export enum PlayServerboundPackets {
    CONFIRM_TELEPORTATION = 0x00,
    CHAT_COMMAND = 0x05,
    CHAT_MESSAGE = 0x07,
    CHUNK_BATCH_RECEIVED = 0x09,
    CLIENT_STATUS = 0x0A,
    CLIENT_INFORMATION = 0x0C,
    CLOSE_CONTAINER = 0x11,
    CLICK_CONTAINER = 0x10,
    INTERACT = 0x18,
    KEEP_ALIVE = 0x1A,
    SET_PLAYER_POSITION = 0x1C,
    SET_PLAYER_POSITION_AND_ROTATION = 0x1D,
    SET_PLAYER_ROTATION = 0x1E,
    SET_PLAYER_ON_GROUND = 0x1F,
    PLAYER_ABILITIES = 0x26,
    PLAYER_ACTION = 0x27,
    PLAYER_COMMAND = 0x28,
    PLUGIN_MESSAGE = 0x14,
    PONG = 0x2B,
    RESOURCE_PACK_RESPONSE = 0x2F,
    SET_HELD_ITEM = 0x33,
    SET_CREATIVE_MODE_SLOT = 0x36,
    SWING_ARM = 0x3A,
    USE_ITEM_ON = 0x3C,
    USE_ITEM = 0x3D,
}

// ─── Play Clientbound Packet IDs (Server → Client) ─────

export enum PlayClientboundPackets {
    BUNDLE_DELIMITER = 0x00,
    SPAWN_ENTITY = 0x01,
    ENTITY_ANIMATION = 0x03,
    ACKNOWLEDGE_BLOCK_CHANGE = 0x05,
    BLOCK_UPDATE = 0x09,
    BOSS_BAR = 0x0A,
    CHUNK_BATCH_START = 0x0C,
    CHUNK_BATCH_FINISHED = 0x0D,
    CONTAINER_CLOSE = 0x0E,
    SET_CONTAINER_CONTENT = 0x13,
    SET_CONTAINER_SLOT = 0x15,
    PLUGIN_MESSAGE = 0x19,
    DISCONNECT = 0x1D,
    ENTITY_EVENT = 0x1F,
    UNLOAD_CHUNK = 0x21,
    GAME_EVENT = 0x22,
    OPEN_SCREEN = 0x35,
    SET_ENTITY_LINK = 0x57,
    KEEP_ALIVE = 0x27,
    CHUNK_DATA = 0x28,
    ENTITY_POSITION = 0x30,
    ENTITY_POSITION_AND_ROTATION = 0x31,
    ENTITY_ROTATION = 0x32,
    LOGIN = 0x2C,
    PING = 0x38,
    PLAYER_ABILITIES = 0x3A,
    PLAYER_INFO_UPDATE = 0x40,
    PLAYER_POSITION = 0x42,
    REMOVE_ENTITIES = 0x44,
    ENTITY_HEAD_ROTATION = 0x48,
    RESPAWN = 0x4B,
    SET_DEFAULT_SPAWN_POSITION = 0x56,
    SET_ENTITY_METADATA = 0x58,
    SET_ENTITY_VELOCITY = 0x5A,
    SET_HEALTH = 0x5B,
    SET_EXPERIENCE = 0x5E,
    UPDATE_TIME = 0x64,
    SOUND_EFFECT = 0x68,
    SYSTEM_CHAT = 0x73,
    SET_SUBTITLE_TEXT = 0x63,
    SET_TITLE_TEXT = 0x65,
    SET_TITLE_ANIMATION_TIMES = 0x66,
}

// ─── Serverbound Builders ───────────────────────────────

/**
 * Keep Alive — must respond to server keep alive within 30s or get kicked.
 */
export function buildKeepAlivePacket(keepAliveId: bigint): Buffer {
    const writer = new BufferWriter();
    writer.writeLong(keepAliveId);
    return writer.toBuffer();
}

/**
 * Chat Message (unsigned).
 */
export function buildChatMessagePacket(
    message: string,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();

    if (protocolVersion <= 758) {
        writer.writeString(message);
        return writer.toBuffer();
    }

    if (protocolVersion === 760) {
        throw new Error('Chat message format for protocol 760 is not supported yet');
    }

    writer.writeString(message);
    writer.writeLong(BigInt(Date.now()));  // Timestamp
    writer.writeLong(0n);                  // Salt
    writer.writeBool(false);               // Has signature (none)
    writer.writeVarInt(0);                 // Offset (last seen message count)
    writer.writeBytes(Buffer.alloc(3));    // Acknowledged bitset (fixed 3 bytes)
    return writer.toBuffer();
}

/**
 * Confirm Teleportation — must respond to synchronize position.
 */
export function buildConfirmTeleportationPacket(teleportId: number): Buffer {
    const writer = new BufferWriter();
    writer.writeVarInt(teleportId);
    return writer.toBuffer();
}

/**
 * Set Player Position.
 */
export function buildSetPlayerPositionPacket(
    x: number,
    y: number,
    z: number,
    onGround: boolean,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    writer.writeDouble(x);
    writer.writeDouble(y);
    writer.writeDouble(z);
    if (protocolVersion >= 769) {
        writer.writeUByte(onGround ? 0x01 : 0x00); // MovementFlags
    } else {
        writer.writeBool(onGround);
    }
    return writer.toBuffer();
}

/**
 * Set Player Position and Rotation.
 */
export function buildSetPlayerPositionAndRotationPacket(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    onGround: boolean,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    writer.writeDouble(x);
    writer.writeDouble(y);
    writer.writeDouble(z);
    writer.writeFloat(yaw);
    writer.writeFloat(pitch);
    if (protocolVersion >= 769) {
        writer.writeUByte(onGround ? 0x01 : 0x00); // MovementFlags
    } else {
        writer.writeBool(onGround);
    }
    return writer.toBuffer();
}

/**
 * Player Action (digging, etc.)
 */
export enum PlayerActionStatus {
    STARTED_DIGGING = 0,
    CANCELLED_DIGGING = 1,
    FINISHED_DIGGING = 2,
    DROP_ITEM_STACK = 3,
    DROP_ITEM = 4,
    SHOOT_ARROW_FINISH_EATING = 5,
    SWAP_ITEM_IN_HAND = 6,
}

export function buildPlayerActionPacket(
    status: PlayerActionStatus,
    x: number,
    y: number,
    z: number,
    face: number,
    sequence: number,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    writer.writeVarInt(status);
    // Encode position as a 64-bit value
    const position = encodePosition(x, y, z);
    writer.writeLong(position);
    writer.writeByte(face);
    if (protocolVersion >= 759) {
        writer.writeVarInt(sequence);
    }
    return writer.toBuffer();
}

/**
 * Swing Arm.
 */
export function buildSwingArmPacket(
    hand: number = 0,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    if (protocolVersion < 107) {
        return Buffer.alloc(0); // 1.8.x has empty arm animation payload
    }

    const writer = new BufferWriter();
    writer.writeVarInt(hand); // 0 = main hand, 1 = off hand
    return writer.toBuffer();
}

/**
 * Set Held Item (hotbar slot).
 */
export function buildSetHeldItemPacket(slot: number): Buffer {
    const writer = new BufferWriter();
    writer.writeUShort(slot);
    return writer.toBuffer();
}

/**
 * Client Information — sent after login/respawn.
 */
export function buildClientInformationPacket(
    locale: string = 'en_US',
    viewDistance: number = 10,
    chatMode: number = 0,
    chatColors: boolean = true,
    skinParts: number = 0x7F,
    mainHand: number = 1
): Buffer {
    const writer = new BufferWriter();
    writer.writeString(locale);
    writer.writeByte(viewDistance);
    writer.writeVarInt(chatMode);
    writer.writeBool(chatColors);
    writer.writeUByte(skinParts);
    writer.writeVarInt(mainHand);
    writer.writeBool(false); // Enable text filtering
    writer.writeBool(true);  // Allow server listing
    return writer.toBuffer();
}

// ─── Clientbound Parsers ────────────────────────────────

export interface KeepAliveClientbound {
    keepAliveId: bigint;
}

export function parseKeepAlive(data: Buffer): KeepAliveClientbound {
    const reader = new BufferReader(data);
    return { keepAliveId: reader.readLong() };
}

export interface LoginPlayPacket {
    entityId: number;
    isHardcore: boolean;
    dimensionCount: number;
    dimensionNames: string[];
    maxPlayers: number;
    viewDistance: number;
    simulationDistance: number;
    reducedDebugInfo: boolean;
    enableRespawnScreen: boolean;
    doLimitedCrafting: boolean;
    dimensionType: number;
    dimensionName: string;
    hashedSeed: bigint;
    gameMode: number;
    previousGameMode: number;
    isDebug: boolean;
    isFlat: boolean;
    portalCooldown: number;
    seaLevel: number;
}

export function parseLoginPlay(
    data: Buffer,
    protocolVersion: number = PROTOCOL_VERSION
): LoginPlayPacket {
    const reader = new BufferReader(data);

    const entityId = reader.readInt();
    const defaults: Omit<LoginPlayPacket, 'entityId'> = {
        isHardcore: false,
        dimensionCount: 0,
        dimensionNames: [],
        maxPlayers: 0,
        viewDistance: 10,
        simulationDistance: 10,
        reducedDebugInfo: false,
        enableRespawnScreen: true,
        doLimitedCrafting: false,
        dimensionType: 0,
        dimensionName: 'minecraft:overworld',
        hashedSeed: 0n,
        gameMode: 0,
        previousGameMode: -1,
        isDebug: false,
        isFlat: false,
        portalCooldown: 0,
        seaLevel: 63,
    };

    const legacyDimensionName = (dimension: number): string => {
        switch (dimension) {
            case -1: return 'minecraft:the_nether';
            case 1: return 'minecraft:the_end';
            default: return 'minecraft:overworld';
        }
    };

    // 1.8-1.12.2 legacy format.
    if (protocolVersion <= 340) {
        const gameMode = reader.readUByte();
        const dimension = protocolVersion <= 47 ? reader.readByte() : reader.readInt();
        return {
            entityId,
            ...defaults,
            gameMode,
            dimensionName: legacyDimensionName(dimension),
        };
    }

    // 1.13-1.15 (best-effort: entity + game mode).
    if (protocolVersion < 754) {
        const gameMode = reader.readUByte();
        return {
            entityId,
            ...defaults,
            gameMode,
        };
    }

    // 1.16-1.20.1: entityId, isHardcore, gameMode, previousGameMode, then complex payload.
    if (protocolVersion < 764) {
        const isHardcore = reader.readBool();
        const gameMode = reader.readUByte();
        const previousGameMode = reader.readByte();
        return {
            entityId,
            ...defaults,
            isHardcore,
            gameMode,
            previousGameMode,
        };
    }

    // 1.20.2-1.20.4: fully parseable without NBT.
    if (protocolVersion < 766) {
        const isHardcore = reader.readBool();
        const dimensionCount = reader.readVarInt();
        const dimensionNames: string[] = [];
        for (let i = 0; i < dimensionCount; i++) {
            dimensionNames.push(reader.readString());
        }

        const maxPlayers = reader.readVarInt();
        const viewDistance = reader.readVarInt();
        const simulationDistance = reader.readVarInt();
        const reducedDebugInfo = reader.readBool();
        const enableRespawnScreen = reader.readBool();
        const doLimitedCrafting = reader.readBool();
        reader.readString(); // worldType
        const worldName = reader.readString();
        const hashedSeed = reader.readLong();
        const gameMode = reader.readUByte();
        const previousGameMode = reader.readByte();
        const isDebug = reader.readBool();
        const isFlat = reader.readBool();

        const hasDeathLocation = reader.readBool();
        if (hasDeathLocation) {
            reader.readString();
            reader.readLong();
        }

        const portalCooldown = reader.readVarInt();

        return {
            entityId,
            ...defaults,
            isHardcore,
            dimensionCount,
            dimensionNames,
            maxPlayers,
            viewDistance,
            simulationDistance,
            reducedDebugInfo,
            enableRespawnScreen,
            doLimitedCrafting,
            dimensionName: worldName,
            hashedSeed,
            gameMode,
            previousGameMode,
            isDebug,
            isFlat,
            portalCooldown,
        };
    }

    // 1.20.5-1.21.x SpawnInfo is complex; parse what is stable.
    const isHardcore = reader.readBool();
    const dimensionCount = reader.readVarInt();
    const dimensionNames: string[] = [];
    for (let i = 0; i < dimensionCount; i++) {
        dimensionNames.push(reader.readString());
    }
    const maxPlayers = reader.readVarInt();
    const viewDistance = reader.readVarInt();
    const simulationDistance = reader.readVarInt();
    const reducedDebugInfo = reader.readBool();
    const enableRespawnScreen = reader.readBool();
    const doLimitedCrafting = reader.readBool();

    return {
        entityId,
        ...defaults,
        isHardcore,
        dimensionCount,
        dimensionNames,
        maxPlayers,
        viewDistance,
        simulationDistance,
        reducedDebugInfo,
        enableRespawnScreen,
        doLimitedCrafting,
        dimensionName: dimensionNames[0] ?? defaults.dimensionName,
    };
}

export interface PlayerPositionPacket {
    teleportId: number;
    x: number;
    y: number;
    z: number;
    velocityX: number;
    velocityY: number;
    velocityZ: number;
    yaw: number;
    pitch: number;
    flags: number;
}

export function parsePlayerPosition(
    data: Buffer,
    protocolVersion: number = PROTOCOL_VERSION
): PlayerPositionPacket {
    const reader = new BufferReader(data);

    if (protocolVersion >= 769) {
        const teleportId = reader.readVarInt();
        const x = reader.readDouble();
        const y = reader.readDouble();
        const z = reader.readDouble();
        const velocityX = reader.readDouble();
        const velocityY = reader.readDouble();
        const velocityZ = reader.readDouble();
        const yaw = reader.readFloat();
        const pitch = reader.readFloat();
        const flags = reader.readUByte();
        return { teleportId, x, y, z, velocityX, velocityY, velocityZ, yaw, pitch, flags };
    }

    const x = reader.readDouble();
    const y = reader.readDouble();
    const z = reader.readDouble();
    const yaw = reader.readFloat();
    const pitch = reader.readFloat();
    const flags = reader.readByte() & 0xFF;
    const teleportId = reader.remaining > 0 ? reader.readVarInt() : -1;

    return {
        teleportId,
        x,
        y,
        z,
        velocityX: 0,
        velocityY: 0,
        velocityZ: 0,
        yaw,
        pitch,
        flags,
    };
}

export interface SystemChatPacket {
    content: string;
    isOverlay: boolean;
}

export function parseSystemChat(data: Buffer): SystemChatPacket {
    const reader = new BufferReader(data);
    const content = reader.readString();
    const isOverlay = reader.readBool();
    return { content, isOverlay };
}

export interface SetHealthPacket {
    health: number;
    food: number;
    saturation: number;
}

export function parseSetHealth(data: Buffer): SetHealthPacket {
    const reader = new BufferReader(data);
    return {
        health: reader.readFloat(),
        food: reader.readVarInt(),
        saturation: reader.readFloat(),
    };
}

export interface BlockUpdatePacket {
    x: number;
    y: number;
    z: number;
    blockId: number;
}

export function parseBlockUpdate(data: Buffer): BlockUpdatePacket {
    const reader = new BufferReader(data);
    const positionValue = reader.readLong();
    const { x, y, z } = decodePosition(positionValue);
    const blockId = reader.readVarInt();
    return { x, y, z, blockId };
}

export interface DisconnectPlayPacket {
    reason: string;
}

export function parseDisconnectPlay(data: Buffer): DisconnectPlayPacket {
    const reader = new BufferReader(data);
    return { reason: reader.readString() };
}

export interface BossBarPacket {
    uuid: string;
    action: number;
    data: Record<string, unknown>;
}

export function parseBossBar(data: Buffer): BossBarPacket {
    const reader = new BufferReader(data);
    const uuid = reader.readUUID();
    const action = reader.readVarInt();
    const parsed: Record<string, unknown> = {};

    switch (action) {
        case 0: // Add
            parsed.title = reader.readString();
            parsed.health = reader.readFloat();
            parsed.color = reader.readVarInt();
            parsed.division = reader.readVarInt();
            parsed.flags = reader.readUByte();
            break;
        case 1: // Remove
            break;
        case 2: // Update health
            parsed.health = reader.readFloat();
            break;
        case 3: // Update title
            parsed.title = reader.readString();
            break;
        case 4: // Update style
            parsed.color = reader.readVarInt();
            parsed.division = reader.readVarInt();
            break;
        case 5: // Update flags
            parsed.flags = reader.readUByte();
            break;
        default:
            throw new Error(`Unknown boss bar action: ${action}`);
    }

    return { uuid, action, data: parsed };
}

export interface PlayerAbilitiesPacket {
    flags: number;
    flyingSpeed: number;
    walkingSpeed: number;
}

export function parsePlayerAbilities(data: Buffer): PlayerAbilitiesPacket {
    const reader = new BufferReader(data);
    return {
        flags: reader.readByte(),
        flyingSpeed: reader.readFloat(),
        walkingSpeed: reader.readFloat(),
    };
}

export interface SpawnEntityPacket {
    entityId: number;
    entityUUID: string;
    type: number;
    x: number;
    y: number;
    z: number;
    pitch: number;
    yaw: number;
    headYaw: number;
    data: number;
    velocityX: number;
    velocityY: number;
    velocityZ: number;
}

export function parseSpawnEntity(data: Buffer): SpawnEntityPacket {
    const reader = new BufferReader(data);
    return {
        entityId: reader.readVarInt(),
        entityUUID: reader.readUUID(),
        type: reader.readVarInt(),
        x: reader.readDouble(),
        y: reader.readDouble(),
        z: reader.readDouble(),
        pitch: reader.readByte() * (360 / 256),
        yaw: reader.readByte() * (360 / 256),
        headYaw: reader.readByte() * (360 / 256),
        data: reader.readVarInt(),
        velocityX: reader.readUShort(),
        velocityY: reader.readUShort(),
        velocityZ: reader.readUShort(),
    };
}

// ─── New Serverbound Builders ───────────────────────────

/**
 * Player Command — sprint, sneak, leave bed, start/stop flying, etc.
 */
export enum PlayerCommandAction {
    START_SNEAKING = 0,
    STOP_SNEAKING = 1,
    LEAVE_BED = 2,
    START_SPRINTING = 3,
    STOP_SPRINTING = 4,
    START_HORSE_JUMP = 5,
    STOP_HORSE_JUMP = 6,
    OPEN_VEHICLE_INVENTORY = 7,
    START_FLYING_WITH_ELYTRA = 8,
}

export function buildPlayerCommandPacket(
    entityId: number,
    action: PlayerCommandAction,
    jumpBoost: number = 0
): Buffer {
    const writer = new BufferWriter();
    writer.writeVarInt(entityId);
    writer.writeVarInt(action);
    writer.writeVarInt(jumpBoost);
    return writer.toBuffer();
}

/**
 * Chat Command — sends a / command (1.19+, different from chat message).
 */
export function buildChatCommandPacket(
    command: string,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();

    if (protocolVersion >= 766) {
        writer.writeString(command);
        return writer.toBuffer();
    }

    if (protocolVersion >= 761) {
        writer.writeString(command);
        writer.writeLong(BigInt(Date.now())); // timestamp
        writer.writeLong(0n);                 // salt
        writer.writeVarInt(0);                // argument signatures count
        writer.writeVarInt(0);                // message count
        writer.writeBytes(Buffer.alloc(3));   // acknowledged bitset
        return writer.toBuffer();
    }

    throw new Error(`Command packet format is unsupported for protocol ${protocolVersion}`);
}

/**
 * Client Status — respawn or request stats.
 */
export enum ClientStatusAction {
    PERFORM_RESPAWN = 0,
    REQUEST_STATS = 1,
}

export function buildClientStatusPacket(action: ClientStatusAction): Buffer {
    const writer = new BufferWriter();
    writer.writeVarInt(action);
    return writer.toBuffer();
}

/**
 * Use Item On — place a block or interact with a block.
 */
export function buildUseItemOnPacket(
    hand: number,
    x: number, y: number, z: number,
    face: number,
    cursorX: number, cursorY: number, cursorZ: number,
    insideBlock: boolean,
    worldBorderHit: boolean,
    sequence: number,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    if (protocolVersion < 759) {
        throw new Error(`Use-item-on packet format is unsupported for protocol ${protocolVersion}`);
    }

    const writer = new BufferWriter();
    writer.writeVarInt(hand); // 0 = main, 1 = off
    writer.writeLong(encodePosition(x, y, z));
    writer.writeVarInt(face); // 0=bottom,1=top,2=north,3=south,4=west,5=east
    writer.writeFloat(cursorX);
    writer.writeFloat(cursorY);
    writer.writeFloat(cursorZ);
    writer.writeBool(insideBlock);
    if (protocolVersion >= 769) {
        writer.writeBool(worldBorderHit);
    }
    writer.writeVarInt(sequence);
    return writer.toBuffer();
}

/**
 * Use Item — use the item in hand (eat, throw, shoot bow, etc.).
 */
export function buildUseItemPacket(
    hand: number,
    sequence: number,
    yaw: number = 0,
    pitch: number = 0,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();

    if (protocolVersion >= 769) {
        writer.writeVarInt(hand);
        writer.writeVarInt(sequence);
        writer.writeFloat(yaw);
        writer.writeFloat(pitch);
        return writer.toBuffer();
    }

    if (protocolVersion >= 759) {
        writer.writeVarInt(hand);
        writer.writeVarInt(sequence);
        return writer.toBuffer();
    }

    if (protocolVersion >= 107) {
        writer.writeVarInt(hand);
        return writer.toBuffer();
    }

    throw new Error(`Use-item packet format is unsupported for protocol ${protocolVersion}`);
}

/**
 * Interact Entity — attack or use/interact with an entity.
 */
export enum InteractEntityType {
    INTERACT = 0,
    ATTACK = 1,
    INTERACT_AT = 2,
}

export function buildInteractEntityPacket(
    entityId: number,
    type: InteractEntityType,
    sneaking: boolean,
    targetX?: number, targetY?: number, targetZ?: number,
    hand?: number,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    writer.writeVarInt(entityId);
    writer.writeVarInt(type);
    if (type === InteractEntityType.INTERACT_AT) {
        writer.writeFloat(targetX ?? 0);
        writer.writeFloat(targetY ?? 0);
        writer.writeFloat(targetZ ?? 0);
        writer.writeVarInt(hand ?? 0);
    } else if (type === InteractEntityType.INTERACT) {
        writer.writeVarInt(hand ?? 0);
    }
    if (protocolVersion >= 754) {
        writer.writeBool(sneaking);
    }
    return writer.toBuffer();
}

/**
 * Player Abilities (Serverbound) — toggle flying.
 */
export function buildPlayerAbilitiesServerboundPacket(
    flying: boolean,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    writer.writeByte(flying ? 0x02 : 0x00); // 0x02 = flying flag
    if (protocolVersion < 754) {
        writer.writeFloat(0.05); // flying speed
        writer.writeFloat(0.10); // walking speed
    }
    return writer.toBuffer();
}

/**
 * Close Container — close an open container.
 */
export function buildCloseContainerPacket(windowId: number): Buffer {
    const writer = new BufferWriter();
    writer.writeUByte(windowId);
    return writer.toBuffer();
}

/**
 * Click Container — click a slot in a container.
 */
export enum ClickContainerMode {
    NORMAL_CLICK = 0,
    SHIFT_CLICK = 1,
    NUMBER_KEY = 2,
    MIDDLE_CLICK = 3,
    DROP = 4,
    DRAG = 5,
    DOUBLE_CLICK = 6,
}

export function buildClickContainerPacket(
    windowId: number,
    stateId: number,
    slot: number,
    button: number,
    mode: ClickContainerMode,
    changedSlots: Array<{ slot: number; data: Buffer }>,
    carriedItem: Buffer
): Buffer {
    const writer = new BufferWriter();
    writer.writeUByte(windowId);
    writer.writeVarInt(stateId);
    writer.writeShort(slot);
    writer.writeByte(button);
    writer.writeVarInt(mode);
    // Changed slots
    writer.writeVarInt(changedSlots.length);
    for (const s of changedSlots) {
        writer.writeShort(s.slot);
        writer.writeBytes(s.data);
    }
    writer.writeBytes(carriedItem);
    return writer.toBuffer();
}

/**
 * Set Creative Mode Slot — set a slot in creative mode inventory.
 */
export function buildSetCreativeModeSlotPacket(slot: number, itemData: Buffer): Buffer {
    const writer = new BufferWriter();
    writer.writeShort(slot);
    writer.writeBytes(itemData);
    return writer.toBuffer();
}

/**
 * Plugin Message (Play) — send a plugin channel message.
 */
export function buildPluginMessagePacket(channel: string, data: Buffer): Buffer {
    const writer = new BufferWriter();
    writer.writeString(channel);
    writer.writeBytes(data);
    return writer.toBuffer();
}

/**
 * Resource Pack Response.
 */
export enum ResourcePackStatus {
    SUCCESSFULLY_LOADED = 0,
    DECLINED = 1,
    FAILED_DOWNLOAD = 2,
    ACCEPTED = 3,
}

export function buildResourcePackResponsePacket(uuid: string, status: ResourcePackStatus): Buffer {
    const writer = new BufferWriter();
    writer.writeUUID(uuid);
    writer.writeVarInt(status);
    return writer.toBuffer();
}

/**
 * Set Player Rotation only.
 */
export function buildSetPlayerRotationPacket(
    yaw: number,
    pitch: number,
    onGround: boolean,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    writer.writeFloat(yaw);
    writer.writeFloat(pitch);
    if (protocolVersion >= 769) {
        writer.writeUByte(onGround ? 0x01 : 0x00); // MovementFlags
    } else {
        writer.writeBool(onGround);
    }
    return writer.toBuffer();
}

/**
 * Set Player On Ground only.
 */
export function buildSetPlayerOnGroundPacket(
    onGround: boolean,
    protocolVersion: number = PROTOCOL_VERSION
): Buffer {
    const writer = new BufferWriter();
    if (protocolVersion >= 769) {
        writer.writeUByte(onGround ? 0x01 : 0x00); // MovementFlags
    } else {
        writer.writeBool(onGround);
    }
    return writer.toBuffer();
}

/**
 * Pong — response to server Ping.
 */
export function buildPongPacket(id: number): Buffer {
    const writer = new BufferWriter();
    writer.writeInt(id);
    return writer.toBuffer();
}

// ─── New Clientbound Parsers ────────────────────────────

export interface EntityPositionPacket {
    entityId: number;
    deltaX: number;
    deltaY: number;
    deltaZ: number;
    onGround: boolean;
}

export function parseEntityPosition(data: Buffer): EntityPositionPacket {
    const reader = new BufferReader(data);
    return {
        entityId: reader.readVarInt(),
        deltaX: reader.readShort() / 4096,
        deltaY: reader.readShort() / 4096,
        deltaZ: reader.readShort() / 4096,
        onGround: reader.readBool(),
    };
}

export interface EntityPositionAndRotationPacket {
    entityId: number;
    deltaX: number;
    deltaY: number;
    deltaZ: number;
    yaw: number;
    pitch: number;
    onGround: boolean;
}

export function parseEntityPositionAndRotation(data: Buffer): EntityPositionAndRotationPacket {
    const reader = new BufferReader(data);
    return {
        entityId: reader.readVarInt(),
        deltaX: reader.readShort() / 4096,
        deltaY: reader.readShort() / 4096,
        deltaZ: reader.readShort() / 4096,
        yaw: reader.readByte() * (360 / 256),
        pitch: reader.readByte() * (360 / 256),
        onGround: reader.readBool(),
    };
}

export interface EntityVelocityPacket {
    entityId: number;
    velocityX: number;
    velocityY: number;
    velocityZ: number;
}

export function parseEntityVelocity(data: Buffer): EntityVelocityPacket {
    const reader = new BufferReader(data);
    return {
        entityId: reader.readVarInt(),
        velocityX: reader.readShort() / 8000,
        velocityY: reader.readShort() / 8000,
        velocityZ: reader.readShort() / 8000,
    };
}

export interface EntityHeadRotationPacket {
    entityId: number;
    headYaw: number;
}

export function parseEntityHeadRotation(data: Buffer): EntityHeadRotationPacket {
    const reader = new BufferReader(data);
    return {
        entityId: reader.readVarInt(),
        headYaw: reader.readByte() * (360 / 256),
    };
}

export interface GameEventPacket {
    event: number;
    value: number;
}

export enum GameEventType {
    NO_RESPAWN_BLOCK = 0,
    BEGIN_RAINING = 1,
    END_RAINING = 2,
    CHANGE_GAME_MODE = 3,
    WIN_GAME = 4,
    DEMO_EVENT = 5,
    ARROW_HIT_PLAYER = 6,
    RAIN_LEVEL_CHANGE = 7,
    THUNDER_LEVEL_CHANGE = 8,
    PLAY_PUFFERFISH_STING = 9,
    PLAY_ELDER_GUARDIAN_APPEARANCE = 10,
    ENABLE_RESPAWN_SCREEN = 11,
    LIMITED_CRAFTING = 12,
    START_WAITING_FOR_LEVEL_CHUNKS = 13,
}

export function parseGameEvent(data: Buffer): GameEventPacket {
    const reader = new BufferReader(data);
    return {
        event: reader.readUByte(),
        value: reader.readFloat(),
    };
}

export interface RespawnPacket {
    dimensionType: number;
    dimensionName: string;
    hashedSeed: bigint;
    gameMode: number;
    previousGameMode: number;
    isDebug: boolean;
    isFlat: boolean;
    dataKept: number;
    portalCooldown: number;
    seaLevel: number;
}

export function parseRespawn(data: Buffer): RespawnPacket {
    const reader = new BufferReader(data);
    const dimensionType = reader.readVarInt();
    const dimensionName = reader.readString();
    const hashedSeed = reader.readLong();
    const gameMode = reader.readUByte();
    const previousGameMode = reader.readByte();
    const isDebug = reader.readBool();
    const isFlat = reader.readBool();

    // Death location (optional)
    const hasDeathLocation = reader.readBool();
    if (hasDeathLocation) {
        reader.readString();
        reader.readLong();
    }

    const portalCooldown = reader.readVarInt();
    const seaLevel = reader.readVarInt();
    const dataKept = reader.readUByte();

    return {
        dimensionType, dimensionName, hashedSeed, gameMode,
        previousGameMode, isDebug, isFlat, dataKept,
        portalCooldown, seaLevel,
    };
}

export interface SetExperiencePacket {
    experienceBar: number;
    level: number;
    totalExperience: number;
}

export function parseSetExperience(data: Buffer): SetExperiencePacket {
    const reader = new BufferReader(data);
    return {
        experienceBar: reader.readFloat(),
        level: reader.readVarInt(),
        totalExperience: reader.readVarInt(),
    };
}

export interface UpdateTimePacket {
    worldAge: bigint;
    timeOfDay: bigint;
    timeOfDayFixed: boolean;
}

export function parseUpdateTime(data: Buffer): UpdateTimePacket {
    const reader = new BufferReader(data);
    return {
        worldAge: reader.readLong(),
        timeOfDay: reader.readLong(),
        timeOfDayFixed: reader.readBool(),
    };
}

export interface OpenScreenPacket {
    windowId: number;
    windowType: number;
    title: string;
}

export function parseOpenScreen(data: Buffer): OpenScreenPacket {
    const reader = new BufferReader(data);
    return {
        windowId: reader.readVarInt(),
        windowType: reader.readVarInt(),
        title: reader.readString(),
    };
}

export interface SetContainerContentPacket {
    windowId: number;
    stateId: number;
    items: Buffer[];
    carriedItem: Buffer;
}

export function parseSetContainerContent(data: Buffer): SetContainerContentPacket {
    const reader = new BufferReader(data);
    const windowId = reader.readUByte();
    const stateId = reader.readVarInt();
    const count = reader.readVarInt();
    const items = new Array(count).fill(Buffer.alloc(0));
    return { windowId, stateId, items, carriedItem: Buffer.alloc(0) };
}

export interface SetContainerSlotPacket {
    windowId: number;
    stateId: number;
    slot: number;
    slotData: Buffer;
}

export function parseSetContainerSlot(data: Buffer): SetContainerSlotPacket {
    const reader = new BufferReader(data);
    return {
        windowId: reader.readByte(),
        stateId: reader.readVarInt(),
        slot: reader.readShort(),
        slotData: data.subarray(reader.offset), // Raw slot data
    };
}

export interface RemoveEntitiesPacket {
    entityIds: number[];
}

export function parseRemoveEntities(data: Buffer): RemoveEntitiesPacket {
    const reader = new BufferReader(data);
    const count = reader.readVarInt();
    const entityIds: number[] = [];
    for (let i = 0; i < count; i++) {
        entityIds.push(reader.readVarInt());
    }
    return { entityIds };
}

export interface SetDefaultSpawnPositionPacket {
    x: number;
    y: number;
    z: number;
    angle: number;
}

export function parseSetDefaultSpawnPosition(data: Buffer): SetDefaultSpawnPositionPacket {
    const reader = new BufferReader(data);
    const posVal = reader.readLong();
    const { x, y, z } = decodePosition(posVal);
    const angle = reader.readFloat();
    return { x, y, z, angle };
}

export interface AcknowledgeBlockChangePacket {
    sequenceId: number;
}

export function parseAcknowledgeBlockChange(data: Buffer): AcknowledgeBlockChangePacket {
    const reader = new BufferReader(data);
    return { sequenceId: reader.readVarInt() };
}

// ─── Position Encoding ──────────────────────────────────

/**
 * Encode x, y, z into Minecraft's packed 64-bit position format.
 * x: 26 bits | z: 26 bits | y: 12 bits
 */
export function encodePosition(x: number, y: number, z: number): bigint {
    const bx = BigInt(Math.floor(x));
    const by = BigInt(Math.floor(y));
    const bz = BigInt(Math.floor(z));
    return BigInt.asIntN(64,
        ((bx & 0x3FFFFFFn) << 38n) |
        ((bz & 0x3FFFFFFn) << 12n) |
        (by & 0xFFFn)
    );
}

/**
 * Decode Minecraft's packed 64-bit position format.
 */
export function decodePosition(val: bigint): { x: number; y: number; z: number } {
    let x = Number(val >> 38n);
    let y = Number(val & 0xFFFn);
    let z = Number((val >> 12n) & 0x3FFFFFFn);

    // Sign extend
    if (x >= 0x2000000) x -= 0x4000000;
    if (y >= 0x800) y -= 0x1000;
    if (z >= 0x2000000) z -= 0x4000000;

    return { x, y, z };
}


