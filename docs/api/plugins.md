# 🧩 Plugin Sistemi

SpecProtocol, modüler bir eklenti sistemi sunar. Kendi pluginlerinizi yazarak bot'un işlevselliğini genişletebilirsiniz.

## Dahili Pluginler

### ChatPlugin
Chat mesajı gönderme ve alma.

```typescript
// Otomatik yüklenir, doğrudan bot üzerinden kullanabilirsiniz:
bot.chat('Merhaba!');
```

### CombatPlugin
Saldırı ve item kullanma.

```typescript
// Otomatik yüklenir:
bot.attack(entity);
```

## Plugin Interface

```typescript
import { type Plugin, type BotAPI } from 'specprotocol';

interface Plugin {
  /** Benzersiz eklenti adı */
  name: string;

  /** Bot bağlandığında başlatılır */
  initialize(bot: BotAPI): void;

  /** Eklenti kaldırıldığında çalışır (opsiyonel) */
  destroy?(): void;
}
```

## Kendi Plugininizi Yazma

### Basit Örnek: Geri Sayım Plugin

```typescript
import { type Plugin, type BotAPI } from 'specprotocol';

class CountdownPlugin implements Plugin {
  name = 'countdown';
  private bot!: BotAPI;

  initialize(bot: BotAPI): void {
    this.bot = bot;

    bot.on('chat', (message: string) => {
      if (message.includes('!countdown')) {
        this.startCountdown(5);
      }
    });
  }

  private startCountdown(seconds: number): void {
    let remaining = seconds;
    const interval = setInterval(() => {
      this.bot.chat(`⏰ ${remaining}...`);
      remaining--;
      if (remaining < 0) {
        clearInterval(interval);
        this.bot.chat('💥 BOOM!');
      }
    }, 1000);
  }
}

// Kullanım:
const bot = await createBot({
  host: 'localhost',
  username: 'Bot',
  plugins: [new CountdownPlugin()],
});
```

### Gelişmiş Örnek: Pozisyon Kayıt Plugin

```typescript
import { type Plugin, type BotAPI } from 'specprotocol';
import { Vec3 } from 'specprotocol';

class WaypointPlugin implements Plugin {
  name = 'waypoints';
  private bot!: BotAPI;
  private waypoints = new Map<string, Vec3>();

  initialize(bot: BotAPI): void {
    this.bot = bot;

    bot.on('chat', (message: string) => {
      const parts = message.split(' ');

      if (parts[1] === '!save') {
        const name = parts[2];
        if (name) {
          const pos = bot.position;
          this.waypoints.set(name, pos.clone());
          bot.chat(`📍 "${name}" kaydedildi: ${pos}`);
        }
      }

      if (parts[1] === '!list') {
        if (this.waypoints.size === 0) {
          bot.chat('Kayıtlı waypoint yok');
          return;
        }
        for (const [name, pos] of this.waypoints) {
          bot.chat(`📍 ${name}: ${pos}`);
        }
      }

      if (parts[1] === '!goto') {
        const name = parts[2];
        const pos = this.waypoints.get(name ?? '');
        if (pos) {
          bot.chat(`🚶 "${name}" konumuna gidiyorum...`);
          bot.setPosition(pos.x, pos.y, pos.z);
        }
      }
    });
  }

  destroy(): void {
    this.waypoints.clear();
  }
}
```

### Paket Dinleyicili Plugin

```typescript
import { type Plugin, type BotAPI, PlayClientboundPackets, BufferReader } from 'specprotocol';

class BlockSpyPlugin implements Plugin {
  name = 'block-spy';

  initialize(bot: BotAPI): void {
    // Ham paket dinle
    bot.onPacket(PlayClientboundPackets.BLOCK_UPDATE, (data: Buffer) => {
      const reader = new BufferReader(data);
      const posValue = reader.readLong();
      const blockId = reader.readVarInt();
      console.log(`Blok değişti! ID: ${blockId}`);
    });
  }
}
```

## PluginManager API

```typescript
// Plugin ekle
bot.plugins.register(new MyPlugin());

// Plugin kaldır
bot.plugins.unregister('plugin-adi');

// Plugin var mı?
bot.plugins.has('plugin-adi'); // boolean

// Plugin al
const plugin = bot.plugins.get<MyPlugin>('plugin-adi');

// Tüm plugin adları
const names = bot.plugins.getAll(); // string[]

// Tüm pluginleri kaldır
bot.plugins.destroyAll();
```

## BotAPI Interface

Plugin'lerin gördüğü bot arayüzü:

```typescript
interface BotAPI {
  // Bilgiler
  readonly username: string;
  readonly uuid: string;
  readonly entityId: number;
  readonly health: number;
  readonly food: number;
  readonly position: Vec3;
  readonly entity: Entity;
  readonly world: World;
  readonly entities: EntityManager;

  // Aksiyonlar
  sendPacket(packetId: number, data: Buffer): void;
  onPacket(packetId: number, handler: (data: Buffer) => void): void;
  chat(message: string): void;
  attack(entity: Entity): void;
  lookAt(target: Vec3): void;
  disconnect(): void;

  // Eventler
  on(event: string, listener: (...args: any[]) => void): any;
  once(event: string, listener: (...args: any[]) => void): any;
  emit(event: string, ...args: any[]): boolean;
}
```
