# SpecProtocol

A **Minecraft bot framework** built from scratch in TypeScript — a Mineflayer alternative with full protocol support for **Java Edition 1.21.4** (Protocol 769).

```bash
npm install specprotocol
```

## ✨ Features

- 🔌 **From-scratch protocol** — No dependency on `node-minecraft-protocol`
- 🔐 **Auth support** — Offline (cracked) & Microsoft (Device Code Flow)
- 🗜️ **Compression & Encryption** — Zlib + AES/CFB8 fully implemented
- 🌍 **World management** — Chunk sections, block access by coordinates
- 👾 **Entity tracking** — Spawn, remove, find nearest, spatial queries
- 🧩 **Plugin system** — Built-in chat & combat + custom plugin API
- 📦 **TypeScript-first** — Full type safety with typed events

## 🚀 Quick Start

```typescript
import { createBot } from 'specprotocol';

const bot = await createBot({
  host: 'localhost',
  port: 25565,
  username: 'MyBot',
  auth: 'offline', // or 'microsoft'
});

bot.on('spawn', () => {
  console.log(`Spawned at ${bot.position}`);
  bot.chat('Hello from SpecProtocol! 🤖');
});

bot.on('chat', (message) => {
  console.log(`Chat: ${message}`);
});

bot.on('health', (health, food) => {
  console.log(`Health: ${health}/20 | Food: ${food}/20`);
});
```

## 📖 API

### `createBot(options)`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `host` | `string` | required | Server hostname |
| `port` | `number` | `25565` | Server port |
| `username` | `string` | required | Bot username |
| `auth` | `'offline' \| 'microsoft'` | `'offline'` | Authentication mode |
| `viewDistance` | `number` | `10` | Requested view distance |
| `logLevel` | `LogLevel` | `INFO` | Logging verbosity |
| `plugins` | `Plugin[]` | `[]` | Custom plugins to load |

### Bot Events

| Event | Payload | Description |
|-------|---------|-------------|
| `spawn` | — | Bot spawned in world |
| `chat` | `(message, isOverlay)` | Chat message received |
| `health` | `(health, food, saturation)` | Health updated |
| `death` | — | Bot died |
| `position` | `(Vec3)` | Position updated by server |
| `kicked` | `(reason)` | Kicked from server |
| `entitySpawn` | `(Entity)` | Entity spawned nearby |
| `entityRemove` | `(entityId)` | Entity removed |
| `blockUpdate` | `(x, y, z, stateId)` | Block changed |
| `error` | `(Error)` | Connection error |
| `end` | — | Disconnected |

### Bot Methods

```typescript
bot.chat('Hello!')                     // Send chat message
bot.attack(entity)                     // Attack an entity
bot.setPosition(x, y, z)             // Move to position
bot.lookAt(new Vec3(x, y, z))        // Look at coordinates
bot.dig(x, y, z)                     // Break a block
bot.setHeldItem(slot)                // Select hotbar slot (0-8)
bot.disconnect()                      // Disconnect from server
```

## 🧩 Custom Plugins

```typescript
import { createBot, type Plugin, type BotAPI } from 'specprotocol';

class MyPlugin implements Plugin {
  name = 'my-plugin';

  initialize(bot: BotAPI): void {
    bot.on('spawn', () => {
      console.log('Bot spawned!');
    });
  }

  destroy(): void {
    // Cleanup
  }
}

const bot = await createBot({
  host: 'localhost',
  username: 'Bot',
  plugins: [new MyPlugin()],
});
```

## 🛠️ Low-Level Access

```typescript
import { Connection, BufferReader, BufferWriter, PROTOCOL_VERSION } from 'specprotocol';

// Direct packet access
bot.on('rawPacket', (packet) => {
  console.log(`Packet 0x${packet.id.toString(16)}: ${packet.data.length} bytes`);
});

// Send raw packets
const writer = new BufferWriter();
writer.writeVarInt(42);
writer.writeString('hello');
bot.sendPacket(0x06, writer.toBuffer());
```

## 📂 Architecture

```
specprotocol/
├── src/
│   ├── index.ts           # Public API exports
│   ├── bot.ts             # Main Bot orchestrator
│   ├── types.ts           # Shared types (BotAPI)
│   ├── auth/
│   │   ├── offline.ts     # Offline auth & UUID generation
│   │   └── microsoft.ts   # Microsoft OAuth (Device Code Flow)
│   ├── protocol/
│   │   ├── types.ts       # VarInt, VarLong, BufferReader/Writer
│   │   ├── packet.ts      # Packet framing, splitting, registry
│   │   ├── connection.ts  # TCP connection manager
│   │   ├── compression.ts # Zlib compression
│   │   ├── encryption.ts  # AES/CFB8 encryption
│   │   └── states/
│   │       ├── handshake.ts
│   │       ├── login.ts
│   │       └── play.ts
│   ├── entity/
│   │   └── entity.ts      # Entity, PlayerEntity, EntityManager
│   ├── world/
│   │   ├── block.ts       # ChunkSection, ChunkColumn
│   │   └── world.ts       # World manager
│   ├── plugins/
│   │   ├── plugin-manager.ts
│   │   └── built-in/
│   │       ├── chat.ts
│   │       └── combat.ts
│   └── utils/
│       ├── vec3.ts        # 3D vector class
│       ├── logger.ts      # Leveled logger
│       └── events.ts      # Typed event emitter
```

## ⚙️ Requirements

- **Node.js** ≥ 18
- **Minecraft Java Edition** 1.21.4 (Protocol 769)

## 📄 License

MIT
