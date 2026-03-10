/**
 * AES/CFB8 Encryption for Minecraft protocol.
 * 
 * Minecraft uses AES/CFB8 encryption for all packets after the Encryption Response.
 * Both the key and IV are the shared secret (16 bytes).
 */

import * as crypto from 'crypto';

const ALGORITHM = 'aes-128-cfb8';

/**
 * Create a cipher transform for encrypting outgoing data.
 */
export function createCipher(sharedSecret: Buffer) {
    return crypto.createCipheriv(ALGORITHM, sharedSecret, sharedSecret);
}

/**
 * Create a decipher transform for decrypting incoming data.
 */
export function createDecipher(sharedSecret: Buffer) {
    return crypto.createDecipheriv(ALGORITHM, sharedSecret, sharedSecret);
}

/**
 * Generate a random shared secret (16 bytes).
 */
export function generateSharedSecret(): Buffer {
    return crypto.randomBytes(16);
}

/**
 * Encrypt the shared secret with the server's public key (RSA PKCS1).
 */
export function encryptRSA(publicKeyDer: Buffer, data: Buffer): Buffer {
    const publicKey = crypto.createPublicKey({
        key: publicKeyDer,
        format: 'der',
        type: 'spki',
    });

    return crypto.publicEncrypt(
        {
            key: publicKey,
            padding: crypto.constants.RSA_PKCS1_PADDING,
        },
        data
    );
}

/**
 * Compute the "server hash" for Minecraft authentication.
 * Minecraft uses a non-standard hex digest (Notch's twos-complement hex).
 */
export function computeServerHash(serverId: string, sharedSecret: Buffer, publicKey: Buffer): string {
    const hash = crypto.createHash('sha1');
    hash.update(serverId);
    hash.update(sharedSecret);
    hash.update(publicKey);
    const digest = hash.digest();

    return minecraftHexDigest(digest);
}

/**
 * Minecraft's non-standard hex digest.
 * If the most significant bit is set, the value is negative (two's complement).
 */
function minecraftHexDigest(buffer: Buffer): string {
    const isNegative = (buffer[0]! & 0x80) !== 0;

    if (isNegative) {
        // Two's complement
        let carry = true;
        const flipped = Buffer.alloc(buffer.length);
        for (let i = buffer.length - 1; i >= 0; i--) {
            let byte = ~buffer[i]! & 0xFF;
            if (carry) {
                byte++;
                carry = byte > 0xFF;
                byte &= 0xFF;
            }
            flipped[i] = byte;
        }
        return '-' + flipped.toString('hex').replace(/^0+/, '');
    }

    return buffer.toString('hex').replace(/^0+/, '');
}
