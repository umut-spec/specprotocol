/**
 * SpecProtocol — A Minecraft bot framework built from scratch in TypeScript.
 * 
 * @example
 * ```ts
 * import { createBot } from 'specprotocol';
 * 
 * const bot = await createBot({
 *   host: 'localhost',
 *   port: 25565,
 *   username: 'MyBot',
 *   auth: 'offline',
 * });
 * 
 * bot.on('spawn', () => {
 *   bot.chat('Hello from SpecProtocol!');
 * });
 * ```
 */

// Main Bot
export { Bot, createBot, type BotOptions, type BotEvents } from './bot.js';

// Utils
export { Vec3 } from './utils/vec3.js';
export { Logger, LogLevel } from './utils/logger.js';
export { TypedEventEmitter } from './utils/events.js';

// Protocol
export { Connection, type ConnectionOptions } from './protocol/connection.js';
export { BufferReader, BufferWriter } from './protocol/types.js';
export {
    ProtocolState,
    PacketDirection,
    PacketRegistry,
    type RawPacket,
    type PacketDefinition,
} from './protocol/packet.js';
export { PROTOCOL_VERSION } from './protocol/states/handshake.js';
export {
    resolveProtocolInfo,
    resolvePacketId,
    MIN_SUPPORTED_PROTOCOL_VERSION,
    MAX_SUPPORTED_PROTOCOL_VERSION,
    DEFAULT_PROTOCOL_VERSION,
    type ProtocolVersionInput,
    type ResolvedProtocolInfo,
} from './protocol/version.js';

// World
export { World } from './world/world.js';
export { ChunkColumn, ChunkSection, type Block } from './world/block.js';

// Entity
export { Entity, PlayerEntity, EntityManager, EntityType } from './entity/entity.js';

// Core Modules
export { TabList, type TabListPlayer, type TabListEvents } from './tablist.js';
export { ChatMessage, type ChatComponent } from './chat.js';
export { Inventory, type ItemStack, type InventoryEvents } from './inventory.js';
export { Scoreboard, type ScoreboardObjective, type ScoreboardScore, type ScoreboardTeam, type ScoreboardEvents } from './scoreboard.js';
export { BossBarManager, type BossBar, BossBarColor, BossBarDivision, BossBarAction, type BossBarEvents } from './bossbar.js';
export { Weather, type WeatherState, type WeatherEvents } from './weather.js';
export { findBlocks, findBlock, type FindBlockOptions, type FoundBlock } from './block-finder.js';

// Plugins
export { PluginManager, type Plugin } from './plugins/plugin-manager.js';
export { ChatPlugin } from './plugins/built-in/chat.js';
export { CombatPlugin } from './plugins/built-in/combat.js';

// Auth
export { createOfflineProfile, offlineUUID } from './auth/offline.js';
export { authenticateMicrosoft, joinServer } from './auth/microsoft.js';
