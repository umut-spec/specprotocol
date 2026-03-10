# 📦 Raw Packet Erişimi

SpecProtocol, protokol paketlerine doğrudan erişim sağlar.

## Tüm Paketleri Dinleme

```typescript
bot.on('rawPacket', (packet) => {
  console.log(`ID: 0x${packet.id.toString(16)} | ${packet.data.length} bytes`);
});
```

## Belirli Paketleri Dinleme

```typescript
import { PlayClientboundPackets, BufferReader } from 'specprotocol';

// Keep Alive paketlerini dinle
bot.onPacket(PlayClientboundPackets.KEEP_ALIVE, (data) => {
  const reader = new BufferReader(data);
  const keepAliveId = reader.readLong();
  console.log(`Keep Alive: ${keepAliveId}`);
});
```

## Ham Paket Gönderme

```typescript
import { BufferWriter, PlayServerboundPackets } from 'specprotocol';

// Özel paket oluştur ve gönder
const writer = new BufferWriter();
writer.writeVarInt(1);        // Entity ID
writer.writeVarInt(1);        // Type: Attack
writer.writeBool(false);      // Sneaking

bot.sendPacket(PlayServerboundPackets.INTERACT, writer.toBuffer());
```

## Hex Dump ile Debug

```typescript
bot.on('rawPacket', (packet) => {
  const hex = packet.data.subarray(0, 32).toString('hex');
  console.log(`[0x${packet.id.toString(16).padStart(2, '0')}] ${packet.data.length}b | ${hex}`);
});
```

## Bilinmeyen Paketleri Analiz Etme

```typescript
bot.on('rawPacket', (packet) => {
  // Tanınmayan paketleri logla
  const knownIds = new Set([0x01, 0x09, 0x1D, 0x27, 0x28, 0x2C, 0x3A, 0x42, 0x5B, 0x73]);
  if (!knownIds.has(packet.id)) {
    console.log(`Bilinmeyen paket: 0x${packet.id.toString(16)} (${packet.data.length} bytes)`);
  }
});
```

## Paket Istatistikleri

```typescript
const stats = new Map<number, { count: number; bytes: number }>();

bot.on('rawPacket', (packet) => {
  const existing = stats.get(packet.id) ?? { count: 0, bytes: 0 };
  existing.count++;
  existing.bytes += packet.data.length;
  stats.set(packet.id, existing);
});

// Her 10 saniyede istatistikleri yazdır
setInterval(() => {
  console.log('\n--- Paket İstatistikleri ---');
  for (const [id, stat] of [...stats.entries()].sort((a, b) => b[1].count - a[1].count)) {
    console.log(`0x${id.toString(16).padStart(2, '0')}: ${stat.count} paket, ${stat.bytes} bytes`);
  }
}, 10000);
```
