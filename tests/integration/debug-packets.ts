/**
 * Debug bot — dumps raw packet IDs around the kick
 */

import { createBot, Bot } from '../../src/index.js';

async function main() {
    console.log('Starting debug bot...');

    const bot = await createBot({
        host: 'localhost',
        port: 25565,
        username: 'DebugBot',
        auth: 'offline',
    }) as any;

    // Listen for ALL raw packets
    bot.on('rawPacket', (packet: any) => {
        const hexId = '0x' + packet.id.toString(16).toUpperCase().padStart(2, '0');
        const preview = packet.data.subarray(0, Math.min(32, packet.data.length)).toString('hex');
        console.log(`[PACKET] ${hexId} (${packet.data.length} bytes): ${preview}`);
    });

    bot.on('kicked', (reason: string) => {
        console.log('[KICKED]', JSON.stringify(reason));
        console.log('[KICKED hex]', Buffer.from(reason).toString('hex'));
    });

    bot.on('spawn', () => {
        console.log('[SPAWN] Bot spawned!');
    });

    bot.on('error', (err: any) => {
        console.log('[ERROR]', err.message);
    });

    // Stay alive for 5 seconds
    setTimeout(() => {
        console.log('[TIMEOUT] Disconnecting...');
        bot.disconnect();
        process.exit(0);
    }, 5000);
}

main().catch(console.error);
