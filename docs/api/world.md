# 🌍 World (Dünya) Yönetimi

## World Sınıfı

```typescript
bot.world  // World instance'ına erişim
```

### Properties

```typescript
bot.world.dimension    // string — "minecraft:overworld", "minecraft:the_nether", vb.
bot.world.seaLevel     // number — Deniz seviyesi (varsayılan: 63)
```

### Blok Erişimi

```typescript
// Tek blok oku
const block = bot.world.getBlock(10, 64, 20);
// Döndürür: { stateId: number } | null

// Blok güncelle
bot.world.setBlock(10, 64, 20, 1);
```

### Chunk Yönetimi

```typescript
// Chunk var mı?
bot.world.hasChunk(0, 0);  // boolean (chunk X, chunk Z)

// Chunk al
const chunk = bot.world.getChunk(0, 0);  // ChunkColumn | undefined
```

## ChunkColumn

Bir chunk kolonu, 24 tane `ChunkSection` (16x16x16) içerir (Y: -64 → 319).

```typescript
const chunk = bot.world.getChunk(0, 0);

// Section'a erişim (0-23 arası, Y offset: -64)
const section = chunk?.getSection(4); // Y: 0-15 arası section
```

## ChunkSection

```typescript
// Blok al (section-içi koordinatlar: 0-15)
const block = section?.getBlock(8, 0, 8); // { stateId: number }

// Blok set et
section?.setBlock(8, 0, 8, 42);
```

## Block Update Event

```typescript
bot.on('blockUpdate', (x, y, z, stateId) => {
  console.log(`(${x}, ${y}, ${z}) → stateId: ${stateId}`);
});
```

---

# 👾 Entity (Varlık) Yönetimi

## EntityManager

```typescript
bot.entities  // EntityManager instance'ına erişim
```

### Varlık Sorgulama

```typescript
// ID ile bul
const entity = bot.entities.getById(42);

// UUID ile bul
const player = bot.entities.getByUUID('550e8400-...');

// En yakını bul
const nearest = bot.entities.getNearestTo(bot.position);

// Filtreli en yakın
const nearestMob = bot.entities.getNearestTo(bot.position, (e) => {
  return e.id !== bot.entityId; // Kendini hariç tut
});

// Yarıçapta ara
const nearby = bot.entities.getInRadius(bot.position, 10);

// Tüm varlıklar
const all = bot.entities.getAll();
```

## Entity Sınıfı

```typescript
entity.id         // number — Entity ID
entity.uuid       // string — UUID
entity.type       // number — Entity type ID
entity.position   // Vec3 — Pozisyon
entity.velocity   // Vec3 — Hız vektörü
entity.yaw        // number — Yatay yön (derece)
entity.pitch      // number — Dikey yön (derece)
entity.onGround   // boolean — Yerde mi?
entity.metadata    // Map<number, any> — NBT metadata
```

## PlayerEntity

`Entity`'den türer, ek player bilgileri içerir:

```typescript
if (entity instanceof PlayerEntity) {
  entity.username  // string
  entity.gameMode  // number
  entity.ping      // number
}
```

## Entity Events

```typescript
// Yeni varlık doğduğunda
bot.on('entitySpawn', (entity: Entity) => {
  console.log(`Yeni: ${entity.id} pos=${entity.position}`);
});

// Varlık kaldırıldığında
bot.on('entityRemove', (entityId: number) => {
  console.log(`Kaldırıldı: ${entityId}`);
});
```
