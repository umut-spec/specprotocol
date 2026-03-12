# 🚀 Kurulum & Hızlı Başlangıç

## Kurulum

```bash
npm install specprotocol
```

> **Gereksinimler:** Node.js ≥ 18, Minecraft Java Edition 1.8-1.21.x sunucusu

## Hızlı Başlangıç

### Offline Mod (Cracked Sunucu)

```typescript
import { createBot } from 'specprotocol';

const bot = await createBot({
  host: 'localhost',
  port: 25565,
  username: 'MyBot',
  auth: 'offline',
});

bot.on('spawn', () => {
  console.log('Bot dünyada doğdu!');
  bot.chat('Merhaba dünya! 🤖');
});
```

### Microsoft Girişli (Online Sunucu)

```typescript
import { createBot } from 'specprotocol';

const bot = await createBot({
  host: 'play.example.com',
  port: 25565,
  username: 'SteveBot',
  auth: 'microsoft',
});

// Microsoft giriş yapıldığında terminalde bir kod ve URL gösterilir.
// Tarayıcıda URL'yi açıp kodu girin, bot otomatik bağlanacak.
```

## Tüm Seçenekler

```typescript
const bot = await createBot({
  // Zorunlu
  host: 'localhost',          // Sunucu adresi
  username: 'BotAdi',        // Bot kullanıcı adı

  // Opsiyonel
  port: 25565,                // Sunucu portu (varsayılan: 25565)
  auth: 'offline',            // 'offline' veya 'microsoft'
  viewDistance: 10,            // İstenen görüş mesafesi
  logLevel: LogLevel.INFO,    // DEBUG, INFO, WARN, ERROR
  plugins: [],                // Yüklenecek eklentiler
});
```

## LogLevel Seviyeleri

```typescript
import { LogLevel } from 'specprotocol';

LogLevel.DEBUG  // Her şeyi logla (paket detayları dahil)
LogLevel.INFO   // Normal bilgiler (bağlantı, spawn, vb.)
LogLevel.WARN   // Sadece uyarılar ve hatalar
LogLevel.ERROR  // Sadece hatalar
```

## Proje Yapısı

Tipik bir bot projesi şöyle görünür:

```
my-bot/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts          # Ana bot dosyası
│   └── plugins/
│       └── my-plugin.ts  # Kendi eklentiniz
```

### Minimal tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "dist",
    "strict": true,
    "esModuleInterop": true
  },
  "include": ["src"]
}
```
