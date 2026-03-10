# 🧩 Kendi Plugin'inizi Yazın

Bu rehber, sıfırdan gelişmiş bir plugin oluşturmayı adım adım gösterir.

## Plugin Yaşam Döngüsü

```
register() → initialize(bot) → [bot çalışırken] → destroy()
```

## Temel Şablon

```typescript
import { type Plugin, type BotAPI } from 'specprotocol';

export class MyPlugin implements Plugin {
  name = 'my-plugin'; // Benzersiz olmalı

  private bot!: BotAPI;

  initialize(bot: BotAPI): void {
    this.bot = bot;
    // Event listener'ları buraya ekleyin
    // Timer'ları buraya başlatın
  }

  destroy(): void {
    // Temizlik: timer'ları durdurun, kaynakları serbest bırakın
  }
}
```

## Örnek 1: Auto-Respawn Plugin

Öldüğünde otomatik yeniden doğar:

```typescript
import { type Plugin, type BotAPI, BufferWriter, PlayServerboundPackets } from 'specprotocol';

export class AutoRespawnPlugin implements Plugin {
  name = 'auto-respawn';
  private bot!: BotAPI;

  initialize(bot: BotAPI): void {
    this.bot = bot;

    bot.on('death', () => {
      console.log('💀 Öldüm, yeniden doğuyorum...');

      // 1 saniye bekle sonra respawn
      setTimeout(() => {
        // Client Status paketi: 0 = Perform Respawn
        const writer = new BufferWriter();
        writer.writeVarInt(0);
        bot.sendPacket(0x09, writer.toBuffer());
      }, 1000);
    });
  }
}
```

## Örnek 2: AFK Prevention Plugin

Düzenli olarak hareket ederek AFK kick'i önler:

```typescript
import { type Plugin, type BotAPI } from 'specprotocol';

export class AntiAFKPlugin implements Plugin {
  name = 'anti-afk';
  private bot!: BotAPI;
  private interval?: ReturnType<typeof setInterval>;

  initialize(bot: BotAPI): void {
    this.bot = bot;

    bot.on('spawn', () => {
      this.interval = setInterval(() => {
        // Küçük bir hareket yap
        const pos = bot.position;
        bot.setPosition(
          pos.x + (Math.random() - 0.5) * 0.1,
          pos.y,
          pos.z + (Math.random() - 0.5) * 0.1
        );
      }, 30000); // 30 saniyede bir
    });
  }

  destroy(): void {
    if (this.interval) {
      clearInterval(this.interval);
    }
  }
}
```

## Örnek 3: Chat Logger Plugin

Chat mesajlarını dosyaya kaydeder:

```typescript
import { type Plugin, type BotAPI } from 'specprotocol';
import * as fs from 'fs';

export class ChatLoggerPlugin implements Plugin {
  name = 'chat-logger';
  private stream?: fs.WriteStream;

  initialize(bot: BotAPI): void {
    this.stream = fs.createWriteStream('chat.log', { flags: 'a' });

    bot.on('chat', (message: string, isOverlay: boolean) => {
      if (isOverlay) return;
      const timestamp = new Date().toISOString();
      this.stream?.write(`[${timestamp}] ${message}\n`);
    });
  }

  destroy(): void {
    this.stream?.end();
  }
}
```

## Örnek 4: Guard Bot Plugin

Belirli bir alanı korur ve yaklaşan varlıklara saldırır:

```typescript
import { type Plugin, type BotAPI, type Entity, Vec3 } from 'specprotocol';

export class GuardPlugin implements Plugin {
  name = 'guard';
  private bot!: BotAPI;
  private guardCenter!: Vec3;
  private guardRadius: number;
  private interval?: ReturnType<typeof setInterval>;

  constructor(radius: number = 10) {
    this.guardRadius = radius;
  }

  initialize(bot: BotAPI): void {
    this.bot = bot;

    bot.on('spawn', () => {
      this.guardCenter = bot.position.clone();
      this.startGuarding();
    });
  }

  private startGuarding(): void {
    this.interval = setInterval(() => {
      const nearest = this.bot.entities.getNearestTo(
        this.guardCenter,
        (entity: Entity) => {
          if (entity.id === this.bot.entityId) return false;
          return entity.position.distanceTo(this.guardCenter) <= this.guardRadius;
        }
      );

      if (nearest && nearest.position.distanceTo(this.bot.position) <= 3) {
        this.bot.lookAt(nearest.position);
        this.bot.attack(nearest);
      }
    }, 500);
  }

  destroy(): void {
    if (this.interval) clearInterval(this.interval);
  }
}

// Kullanım:
// const bot = await createBot({ ..., plugins: [new GuardPlugin(15)] });
```

## Plugin'leri Kullanma

```typescript
import { createBot } from 'specprotocol';
import { AutoRespawnPlugin } from './plugins/auto-respawn';
import { AntiAFKPlugin } from './plugins/anti-afk';
import { ChatLoggerPlugin } from './plugins/chat-logger';

const bot = await createBot({
  host: 'localhost',
  username: 'Bot',
  plugins: [
    new AutoRespawnPlugin(),
    new AntiAFKPlugin(),
    new ChatLoggerPlugin(),
  ],
});
```

## Runtime'da Plugin Yönetimi

```typescript
// Çalışırken plugin ekle
bot.plugins.register(new MyPlugin());

// Plugin kaldır
bot.plugins.unregister('my-plugin');

// Plugin var mı kontrol
if (bot.plugins.has('auto-respawn')) {
  console.log('Auto-respawn aktif');
}
```
