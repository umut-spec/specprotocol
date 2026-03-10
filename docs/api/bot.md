# 🤖 Bot API Referansı

`Bot` sınıfı, tüm alt sistemleri koordine eden ana orkestratör sınıftır.

## Oluşturma

```typescript
import { createBot, Bot, type BotOptions } from 'specprotocol';

// Factory function (önerilen)
const bot = await createBot(options);

// Manual oluşturma
const bot = new Bot(options);
await bot.connect();
```

## BotOptions

| Parametre | Tip | Varsayılan | Açıklama |
|-----------|-----|------------|----------|
| `host` | `string` | **zorunlu** | Sunucu adresi |
| `port` | `number` | `25565` | Sunucu portu |
| `username` | `string` | **zorunlu** | Bot kullanıcı adı |
| `auth` | `'offline' \| 'microsoft'` | `'offline'` | Kimlik doğrulama modu |
| `version` | `number` | `769` | Protokol versiyonu |
| `viewDistance` | `number` | `10` | Görüş mesafesi |
| `logLevel` | `LogLevel` | `INFO` | Log seviyesi |
| `plugins` | `Plugin[]` | `[]` | Yüklenecek eklentiler |

## Properties (Salt Okunur)

```typescript
bot.username     // string — Bot kullanıcı adı
bot.uuid         // string — Bot UUID'si
bot.entityId     // number — Bot'un entity ID'si
bot.health       // number — Can (0-20)
bot.food         // number — Açlık (0-20)
bot.saturation   // number — Tokluk değeri
bot.gameMode     // number — 0=survival, 1=creative, 2=adventure, 3=spectator
bot.isAlive      // boolean — Hayatta mı?
bot.position     // Vec3 — Mevcut pozisyon
```

## Alt Sistemler

```typescript
bot.world        // World — Dünya yöneticisi (bloklar, chunk'lar)
bot.entities     // EntityManager — Varlık takibi
bot.plugins      // PluginManager — Eklenti yönetimi
bot.entity       // Entity — Bot'un kendi entity'si
```

## Metodlar

### `chat(message: string): void`
Chat mesajı gönderir.

```typescript
bot.chat('Merhaba!');
bot.chat('/gamemode creative'); // Komut da gönderebilirsiniz
```

### `attack(entity: Entity): void`
Bir varlığa saldırır.

```typescript
const nearest = bot.entities.getNearestTo(bot.position);
if (nearest) {
  bot.attack(nearest);
}
```

### `setPosition(x, y, z, onGround?): void`
Bot'un pozisyonunu günceller ve sunucuya bildirir.

```typescript
bot.setPosition(100, 64, 200);
bot.setPosition(100, 64, 200, false); // havada
```

### `setPositionAndRotation(x, y, z, yaw, pitch, onGround?): void`
Pozisyon ve yönü birlikte günceller.

```typescript
bot.setPositionAndRotation(100, 64, 200, 90, 0);
```

### `lookAt(target: Vec3): void`
Belirtilen koordinata bakar.

```typescript
import { Vec3 } from 'specprotocol';
bot.lookAt(new Vec3(100, 65, 200));
```

### `dig(x, y, z, face?): void`
Bir bloğu kırmaya başlar. Creative modda anında kırar.

```typescript
bot.dig(10, 64, 20);       // Üst yüzden
bot.dig(10, 64, 20, 0);    // Alt yüzden (face: 0=bottom, 1=top, 2-5=sides)
```

### `setHeldItem(slot: number): void`
Hotbar slotunu seçer (0-8).

```typescript
bot.setHeldItem(0); // İlk slot
bot.setHeldItem(4); // 5. slot
```

### `disconnect(): void`
Sunucudan bağlantıyı keser.

```typescript
bot.disconnect();
```

### `sendPacket(packetId, data): void`
Sunucuya ham paket gönderir (gelişmiş kullanım).

```typescript
import { BufferWriter } from 'specprotocol';
const writer = new BufferWriter();
writer.writeString('hello');
bot.sendPacket(0x06, writer.toBuffer());
```

### `onPacket(packetId, handler): void`
Belirli bir paket ID'si için dinleyici ekler (plugin'ler için).

```typescript
bot.onPacket(0x27, (data) => {
  console.log('Keep-alive paketi alındı');
});
```
