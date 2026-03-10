# 🔐 Authentication (Kimlik Doğrulama)

SpecProtocol iki kimlik doğrulama modu destekler.

## Offline Mod

Cracked (lisanssız) sunucular için. UUID, kullanıcı adından üretilir.

```typescript
const bot = await createBot({
  host: 'localhost',
  username: 'Bot',
  auth: 'offline',
});
```

### offlineUUID Fonksiyonu

```typescript
import { offlineUUID, createOfflineProfile } from 'specprotocol';

// UUID üret (deterministik — aynı isim = aynı UUID)
const uuid = offlineUUID('Steve');
// → "abccda02-8f11-3f9b-9e0f-d5336ec6b535"

// Tam profil
const profile = createOfflineProfile('Steve');
// → { username: 'Steve', uuid: '...' }
```

## Microsoft Girişi

Online (lisanslı) sunucular için. Device Code Flow kullanır.

```typescript
const bot = await createBot({
  host: 'online-server.com',
  username: 'Steve',  // Gerçek Minecraft adınız ile değiştirilecek
  auth: 'microsoft',
});
```

### Giriş Akışı

1. Bot terminalde bir kod ve URL gösterir
2. Tarayıcınızda `https://microsoft.com/link` adresini açarsınız
3. Gösterilen kodu girersiniz
4. Microsoft hesabınızla giriş yaparsınız
5. Bot otomatik olarak bağlanır

```
════════════════════════════════════════
Open this URL: https://microsoft.com/link
Enter code: ABCD-1234
════════════════════════════════════════
```

### Kimlik Doğrulama Zinciri

```
Microsoft OAuth2 (Device Code)
    ↓
Xbox Live Token
    ↓
XSTS Token
    ↓
Minecraft Access Token
    ↓
Minecraft Profile (UUID + username)
    ↓
Session Server Join
```

### Gelişmiş Kullanım

```typescript
import { authenticateMicrosoft, joinServer } from 'specprotocol';

// Manuel authentication
const result = await authenticateMicrosoft((code, uri) => {
  console.log(`Kod: ${code}, URL: ${uri}`);
});

console.log(result.username);     // Minecraft kullanıcı adı
console.log(result.uuid);         // Minecraft UUID
console.log(result.accessToken);  // Minecraft access token

// Session server'a katılma
await joinServer(accessToken, uuid, serverHash);
```

---

# 📐 Vec3 — 3D Vektör

Koordinat ve uzaysal hesaplamalar için kullanılır.

```typescript
import { Vec3 } from 'specprotocol';
```

## Oluşturma

```typescript
const v = new Vec3(10, 64, 20);
const zero = Vec3.zero();           // (0, 0, 0)
const fromArr = Vec3.from([1, 2, 3]);
```

## Properties

```typescript
v.x  // number
v.y  // number
v.z  // number
```

## Aritmetik

```typescript
const a = new Vec3(1, 2, 3);
const b = new Vec3(4, 5, 6);

a.add(b)         // Vec3(5, 7, 9)
a.subtract(b)    // Vec3(-3, -3, -3)
a.scale(2)       // Vec3(2, 4, 6)
a.dot(b)         // number (skaler çarpım)
a.cross(b)       // Vec3 (vektörel çarpım)
```

## Uzaklık & Büyüklük

```typescript
a.length()        // Vektör uzunluğu
a.distanceTo(b)   // İki nokta arası mesafe
a.normalize()     // Birim vektör (uzunluk = 1)
```

## Dönüşümler

```typescript
a.floor()          // Aşağı yuvarla (blok koordinatı)
a.clone()          // Kopyala
a.toArray()        // [x, y, z]
a.toString()       // "Vec3(1, 2, 3)"
a.equals(b)        // Eşitlik kontrolü
```

---

# 📝 BufferReader & BufferWriter

Paket verisi okuma/yazma için kullanılır.

```typescript
import { BufferReader, BufferWriter } from 'specprotocol';
```

## BufferWriter

```typescript
const writer = new BufferWriter();
writer.writeVarInt(42);
writer.writeString('hello');
writer.writeBool(true);
writer.writeFloat(3.14);
writer.writeDouble(2.718);
writer.writeLong(123456n);
writer.writeByte(-1);
writer.writeUByte(255);
writer.writeShort(1000);
writer.writeUShort(65535);
writer.writeInt(100000);
writer.writeUUID('550e8400-...');
writer.writeBytes(Buffer.from([0x01, 0x02]));

const buffer = writer.toBuffer();
```

## BufferReader

```typescript
const reader = new BufferReader(buffer);
const a = reader.readVarInt();     // number
const b = reader.readString();     // string
const c = reader.readBool();       // boolean
const d = reader.readFloat();      // number
const e = reader.readDouble();     // number
const f = reader.readLong();       // bigint
const g = reader.readByte();       // number (-128..127)
const h = reader.readUByte();      // number (0..255)
const i = reader.readShort();      // number
const j = reader.readUShort();     // number
const k = reader.readInt();        // number
const l = reader.readUUID();       // string
const m = reader.readByteArray();  // Buffer

reader.offset    // Mevcut okuma pozisyonu
reader.remaining // Kalan byte sayısı
```

## Standalone Fonksiyonlar

```typescript
import { readVarInt, writeVarInt, varIntSize } from 'specprotocol';

const buf = writeVarInt(300);
const { value, bytesRead } = readVarInt(buf);
const size = varIntSize(300); // 2 byte
```
