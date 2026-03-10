# 📡 Event (Olay) Sistemi

SpecProtocol, tip-güvenli bir event sistemi kullanır. Tüm eventler tam tip desteğiyle gelir.

## Bot Events

### `spawn`
Bot dünyada doğduğunda tetiklenir.

```typescript
bot.on('spawn', () => {
  console.log('Dünyaya girdim!');
});
```

### `chat`
Chat mesajı alındığında tetiklenir.

```typescript
bot.on('chat', (message: string, isOverlay: boolean) => {
  // message: Mesaj metni (JSON bileşenlerinden çıkarılmış)
  // isOverlay: true ise actionbar mesajı, false ise normal chat
  if (!isOverlay) {
    console.log(`Chat: ${message}`);
  }
});
```

### `health`
Sağlık değiştiğinde tetiklenir.

```typescript
bot.on('health', (health: number, food: number, saturation: number) => {
  // health: Can (0-20, float)
  // food: Açlık seviyesi (0-20)
  // saturation: Tokluk değeri (0-20)
  console.log(`❤️ ${health}/20 | 🍖 ${food}/20`);
});
```

### `death`
Bot öldüğünde tetiklenir (health ≤ 0).

```typescript
bot.on('death', () => {
  console.log('Öldüm!');
});
```

### `position`
Sunucu tarafından pozisyon güncellendiğinde tetiklenir (teleport, spawn).

```typescript
bot.on('position', (position: Vec3) => {
  console.log(`Yeni konum: ${position}`);
});
```

### `kicked`
Sunucudan atıldığında tetiklenir.

```typescript
bot.on('kicked', (reason: string) => {
  console.log(`Atıldım: ${reason}`);
});
```

### `entitySpawn`
Yakında yeni bir varlık doğduğunda tetiklenir.

```typescript
bot.on('entitySpawn', (entity: Entity) => {
  console.log(`Yeni entity: ${entity.id} (tip: ${entity.type})`);
});
```

### `entityRemove`
Bir varlık kaldırıldığında tetiklenir.

```typescript
bot.on('entityRemove', (entityId: number) => {
  console.log(`Entity ${entityId} kaldırıldı`);
});
```

### `blockUpdate`
Bir blok değiştiğinde tetiklenir.

```typescript
bot.on('blockUpdate', (x: number, y: number, z: number, stateId: number) => {
  console.log(`Blok değişti: (${x}, ${y}, ${z}) → ${stateId}`);
});
```

### `rawPacket`
Her ham paket alındığında tetiklenir (gelişmiş kullanım).

```typescript
bot.on('rawPacket', (packet: RawPacket) => {
  console.log(`Paket 0x${packet.id.toString(16)}: ${packet.data.length} bytes`);
});
```

### `error`
Bağlantı hatası oluştuğunda tetiklenir.

```typescript
bot.on('error', (error: Error) => {
  console.error('Hata:', error.message);
});
```

### `connect`
Sunucuya TCP bağlantısı kurulduğunda tetiklenir.

```typescript
bot.on('connect', () => {
  console.log('TCP bağlantısı kuruldu');
});
```

### `end`
Bağlantı kesildiğinde tetiklenir.

```typescript
bot.on('end', () => {
  console.log('Bağlantı kapandı');
  process.exit(0);
});
```

## TypedEventEmitter

SpecProtocol kendi tip-güvenli event emitter'ını kullanır:

```typescript
import { TypedEventEmitter } from 'specprotocol';

interface MyEvents {
  'ready': () => void;
  'data': (value: number, label: string) => void;
}

class MyClass extends TypedEventEmitter<MyEvents> {
  start() {
    this.emit('ready');
    this.emit('data', 42, 'answer');
  }
}

const obj = new MyClass();
obj.on('data', (value, label) => {
  // value: number (otomatik çıkarım)
  // label: string (otomatik çıkarım)
});
```

### Metodlar

| Metod | Açıklama |
|-------|----------|
| `on(event, listener)` | Dinleyici ekler |
| `once(event, listener)` | Tek seferlik dinleyici |
| `off(event, listener)` | Dinleyici kaldırır |
| `emit(event, ...args)` | Olay tetikler |
| `removeAllListeners(event?)` | Tüm dinleyicileri kaldırır |
