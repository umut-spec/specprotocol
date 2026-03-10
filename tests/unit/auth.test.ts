import { describe, it, expect } from 'vitest';
import { offlineUUID, createOfflineProfile } from '../../src/auth/offline.js';

describe('Offline Auth', () => {
    it('should generate a consistent UUID for a username', () => {
        const uuid1 = offlineUUID('TestBot');
        const uuid2 = offlineUUID('TestBot');
        expect(uuid1).toBe(uuid2);
    });

    it('should generate different UUIDs for different usernames', () => {
        const uuid1 = offlineUUID('Bot1');
        const uuid2 = offlineUUID('Bot2');
        expect(uuid1).not.toBe(uuid2);
    });

    it('should generate a valid UUID format', () => {
        const uuid = offlineUUID('TestPlayer');
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
        expect(uuid).toMatch(uuidRegex);
    });

    it('should create a complete offline profile', () => {
        const profile = createOfflineProfile('MCBot');
        expect(profile.username).toBe('MCBot');
        expect(profile.uuid).toBeTruthy();
        expect(profile.uuid.split('-').length).toBe(5);
    });
});
