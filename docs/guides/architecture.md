# 🏗️ Mimari & Tasarım Kararları

## Genel Bakış

SpecProtocol, modüler katmanlı bir mimariye sahiptir:

```
┌──────────────────────────────────────────┐
│              Bot (Orkestratör)            │
├────────┬─────────┬───────────┬───────────┤
│ World  │ Entity  │ Plugins   │ Auth      │
│ Manager│ Manager │ Manager   │ Module    │
├────────┴─────────┴───────────┴───────────┤
│             Protocol Layer               │
├────────┬─────────┬───────────┬───────────┤
│ Packet │ Types   │ Compress  │ Encrypt   │
│ Frame  │ VarInt  │ Zlib      │ AES/CFB8  │
├────────┴─────────┴───────────┴───────────┤
│           TCP Connection (net)            │
└──────────────────────────────────────────┘
```

## Tasarım Kararları

### 1. Sıfırdan Yazılmış Protokol

**Neden?**
- `node-minecraft-protocol` gibi kütüphanelere bağımlılık yok
- Her byte üzerinde tam kontrol
- Eğitim amaçlı: protokolün nasıl çalıştığını anlama
- Özelleştirme: istenen herhangi bir versiyona uyarlama

### 2. TypeScript-First

**Neden?**
- Compile-time hata yakalama
- IDE otomatik tamamlama
- Tip-güvenli event sistemi
- Daha okunabilir API

### 3. Event-Driven Mimari

**Neden?**
- Node.js'in doğal async yapısına uygun
- Gevşek bağlı bileşenler
- Plugin sistemi kolayca entegre olur
- Kullanıcı dostane API

### 4. Plugin Sistemi

**Neden?**
- Modülerlik: özellikler bağımsız olarak eklenebilir/kaldırılabilir
- Genişletilebilirlik: topluluk katkısına açık
- Test edilebilirlik: her plugin bağımsız test edilebilir
- BotAPI interface ile circular dependency önleme

## Bağlantı Akışı (Detaylı)

```
1. TCP Socket → net.createConnection()
2. Handshake Paketi → Protocol Version + Host + Port + NextState
3. Login Start → Username + UUID
4. [Opsiyonel] Encryption Request/Response → RSA + AES/CFB8
5. Set Compression → Zlib threshold
6. Login Success → Authenticated username + UUID
7. Login Acknowledged → Geçiş: Login → Configuration
8. Configuration State:
   - Plugin Message → Sunucu bilgileri
   - Feature Flags → Sunucu özellikleri
   - Known Packs → Kaynak paket müzakeresi
   - Registry Data × 12 → Biome, dimension, entity tipleri vb.
   - Update Tags → Blok/item etiketleri
   - Finish Configuration → Geçiş: Configuration → Play
9. Play State:
   - Login (Play) → Entity ID, dimension, game mode
   - Player Abilities → Uçma hızı, yürüme hızı
   - Synchronize Player Position → İlk spawn pozisyonu
   - Chunk Data × N → Dünya verisi
   - Keep Alive ← → 30 saniyede bir, cevap verilmezse kick
```

## Dosya Yapısı

```
src/
├── index.ts              # Public API — sadece gerekli exportlar
├── bot.ts                # Bot: ana sınıf, tüm alt sistemleri koordine eder
├── types.ts              # BotAPI interface (circular dep çözümü)
│
├── utils/
│   ├── vec3.ts           # 3D vektör: pozisyon, hız, yön hesaplamaları
│   ├── logger.ts         # Seviyeli loglama: DEBUG → INFO → WARN → ERROR
│   └── events.ts         # TypedEventEmitter: tip-güvenli olaylar
│
├── protocol/
│   ├── types.ts          # VarInt, VarLong, String, UUID, BufferReader/Writer
│   ├── packet.ts         # Paket framing, splitting, registry
│   ├── connection.ts     # TCP bağlantı yönetimi + compression + encryption
│   ├── compression.ts    # Zlib deflate/inflate
│   ├── encryption.ts     # AES/CFB8 + RSA + server hash
│   └── states/
│       ├── handshake.ts  # Handshake paketi
│       ├── login.ts      # Login state paketleri
│       └── play.ts       # Play state paketleri (version-adaptive packet ID'leri)
│
├── auth/
│   ├── offline.ts        # Offline UUID generation (MD5-based v3)
│   └── microsoft.ts      # Microsoft OAuth2 → Xbox → XSTS → MC → Profile
│
├── entity/
│   └── entity.ts         # Entity, PlayerEntity, EntityManager
│
├── world/
│   ├── block.ts          # Block, ChunkSection, ChunkColumn
│   └── world.ts          # World: chunk depolama, blok erişimi
│
└── plugins/
    ├── plugin-manager.ts # Plugin yaşam döngüsü yönetimi
    └── built-in/
        ├── chat.ts       # ChatPlugin: mesaj gönder/al
        └── combat.ts     # CombatPlugin: saldırı, item kullanma
```
