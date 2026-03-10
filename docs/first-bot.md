# 🤖 İlk Botunuzu Yazın

Bu rehber adım adım bir Minecraft botu oluşturmanızı gösterir.

## 1. Proje Oluşturun

```bash
mkdir my-mc-bot && cd my-mc-bot
npm init -y
npm install specprotocol
npm install -D typescript @types/node tsx
```

## 2. Bot Kodunu Yazın

`src/index.ts` dosyası oluşturun:

```typescript
import { createBot, LogLevel } from 'specprotocol';

async function main() {
  // Sunucuya bağlan
  const bot = await createBot({
    host: 'localhost',
    port: 25565,
    username: 'MyFirstBot',
    auth: 'offline',
    logLevel: LogLevel.INFO,
  });

  // Dünyada doğduğunda
  bot.on('spawn', () => {
    console.log(`✅ Bot doğdu! Pozisyon: ${bot.position}`);
    bot.chat('Merhaba herkese!');
  });

  // Chat mesajı geldiğinde
  bot.on('chat', (message, isOverlay) => {
    if (isOverlay) return; // Actionbar mesajlarını atla

    console.log(`💬 ${message}`);

    // Komutlara yanıt ver
    if (message.includes('!ping')) {
      bot.chat('Pong! 🏓');
    }

    if (message.includes('!pos')) {
      const pos = bot.position;
      bot.chat(`Pozisyonum: X=${pos.x.toFixed(1)} Y=${pos.y.toFixed(1)} Z=${pos.z.toFixed(1)}`);
    }

    if (message.includes('!health')) {
      bot.chat(`❤️ Can: ${bot.health}/20 | 🍖 Açlık: ${bot.food}/20`);
    }
  });

  // Sağlık değiştiğinde
  bot.on('health', (health, food, saturation) => {
    console.log(`❤️ Can: ${health} | 🍖 Yemek: ${food}`);

    if (health <= 0) {
      console.log('💀 Bot öldü!');
    }
  });

  // Pozisyon sunucu tarafından güncellendiğinde
  bot.on('position', (pos) => {
    console.log(`📍 Yeni pozisyon: ${pos}`);
  });

  // Sunucudan atıldığında
  bot.on('kicked', (reason) => {
    console.log(`🚫 Sunucudan atıldı: ${reason}`);
  });

  // Bağlantı hatası
  bot.on('error', (err) => {
    console.error('❌ Hata:', err.message);
  });

  // Bağlantı kesildiğinde
  bot.on('end', () => {
    console.log('🔌 Bağlantı kesildi');
    process.exit(0);
  });

  // CTRL+C ile düzgün kapatma
  process.on('SIGINT', () => {
    bot.disconnect();
  });
}

main().catch(console.error);
```

## 3. Çalıştırın

```bash
npx tsx src/index.ts
```

## 4. Test Edin

Minecraft istemcinizle aynı sunucuya bağlanın ve chat'e yazın:
- `!ping` — Bot "Pong! 🏓" yanıtı verir
- `!pos` — Bot kendi pozisyonunu yazar
- `!health` — Bot sağlık bilgisini yazar

## Sonraki Adımlar

- [Bot API Referansı](./api/bot.md) — Tüm bot metodları
- [Event Sistemi](./api/events.md) — Tüm olaylar
- [Plugin Sistemi](./api/plugins.md) — Kendi eklentinizi yazın
