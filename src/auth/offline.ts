/**
 * Offline Authentication — for cracked/offline mode servers.
 * 
 * In offline mode, no external auth is needed.
 * The client just provides a username and generates an offline UUID.
 */

import * as crypto from 'crypto';

export interface OfflineProfile {
    username: string;
    uuid: string;
}

/**
 * Generate an offline UUID from a username.
 * Minecraft uses "OfflinePlayer:<username>" hashed with MD5, then sets version/variant bits.
 */
export function offlineUUID(username: string): string {
    const md5 = crypto.createHash('md5').update(`OfflinePlayer:${username}`).digest();

    // Set version to 3 (name-based MD5)
    md5[6] = (md5[6]! & 0x0F) | 0x30;
    // Set variant to IETF
    md5[8] = (md5[8]! & 0x3F) | 0x80;

    const hex = md5.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Create an offline profile from a username.
 */
export function createOfflineProfile(username: string): OfflineProfile {
    return {
        username,
        uuid: offlineUUID(username),
    };
}
