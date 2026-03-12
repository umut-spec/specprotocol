# 🔌 Protokol Katmanı

SpecProtocol, Minecraft Java Edition protokolünü sıfırdan implemente eder.

## Bağlantı Akışı

```
[TCP Connect] → [Handshake] → [Login] → [Compression] → [Configuration] → [Play]
```

## Connection Sınıfı

TCP bağlantısını yönetir: paket framing, compression, encryption.

```typescript
import { Connection } from 'specprotocol';

const conn = new Connection({
  host: 'localhost',
  port: 25565,
});

await conn.connect();
conn.on('packet', (packet) => { /* ... */ });
conn.sendPacket(0x00, data);

conn.enableCompression(256);
conn.enableEncryption(sharedSecret);
conn.disconnect();
```

## Veri Tipleri

Minecraft protokolü özel veri tipleri kullanır:

| Tip | Boyut | Açıklama |
|-----|-------|----------|
| VarInt | 1-5 byte | Değişken uzunluklu integer |
| VarLong | 1-10 byte | Değişken uzunluklu long |
| String | N byte | Length-prefixed UTF-8 |
| UUID | 16 byte | İki Long olarak |
| Boolean | 1 byte | 0x00 veya 0x01 |
| Byte | 1 byte | İşaretli (-128 to 127) |
| UByte | 1 byte | İşaretsiz (0-255) |
| Short | 2 byte | Big-endian |
| Int | 4 byte | Big-endian |
| Long | 8 byte | Big-endian, BigInt |
| Float | 4 byte | IEEE 754 |
| Double | 8 byte | IEEE 754 |
| Position | 8 byte | x(26) \| z(26) \| y(12) |

## Paket Yapısı

```
Sıkıştırmasız:
┌─────────┬───────────┬──────┐
│ Length   │ Packet ID │ Data │
│ VarInt   │ VarInt    │ ...  │
└─────────┴───────────┴──────┘

Sıkıştırmalı:
┌─────────┬─────────────┬──────────────────┐
│ Length   │ Data Length  │ Compressed Data  │
│ VarInt   │ VarInt (0=no)│ Zlib            │
└─────────┴─────────────┴──────────────────┘
```

## Encryption

AES/CFB8 şifreleme, Login sırasında etkinleştirilir:

```typescript
import { generateSharedSecret, encryptRSA, computeServerHash } from 'specprotocol';

const secret = generateSharedSecret();           // 16 byte random
const encrypted = encryptRSA(publicKey, secret);  // RSA PKCS1
const hash = computeServerHash(serverId, secret, publicKey); // Notch's hex digest
```

## Protokol State'leri

### Handshake (0x00)
```typescript
import { buildHandshakePacket, PROTOCOL_VERSION, NextState } from 'specprotocol';
```

### Login
```typescript
import {
  LoginServerboundPackets,
  LoginClientboundPackets,
  buildLoginStartPacket,
  buildEncryptionResponsePacket,
  // ...
} from 'specprotocol';
```

### Play (version-adaptive)

**Serverbound (Client → Server):**

| ID | Paket |
|----|-------|
| `0x00` | Confirm Teleportation |
| `0x06` | Chat Message |
| `0x0A` | Client Information |
| `0x13` | Interact |
| `0x18` | Keep Alive |
| `0x1A` | Position |
| `0x1B` | Position + Rotation |
| `0x24` | Player Action |
| `0x2F` | Set Held Item |
| `0x36` | Swing Arm |

**Clientbound (Server → Client):**

| ID | Paket |
|----|-------|
| `0x01` | Spawn Entity |
| `0x09` | Block Update |
| `0x1D` | Disconnect |
| `0x27` | Keep Alive |
| `0x28` | Chunk Data |
| `0x2C` | Login (Play) |
| `0x3A` | Player Abilities |
| `0x40` | Player Info Update |
| `0x42` | Synchronize Player Position |
| `0x5B` | Set Health |
| `0x73` | System Chat |
