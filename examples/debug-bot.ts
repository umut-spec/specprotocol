/**
 * Debug Bot — Logs all raw packets to identify correct packet IDs.
 */

import { createBot } from '../src/index.js';
import { LogLevel } from '../src/utils/logger.js';

async function main() {
    const bot = await createBot({
        host: 'localhost',
        port: 25565,
        username: 'DebugBot',
        auth: 'offline',
        logLevel: LogLevel.DEBUG,
    });

    // Log ALL raw packets
    bot.on('rawPacket', (packet) => {
        console.log(`[PACKET] 0x${packet.id.toString(16).padStart(2, '0')} | ${packet.data.length} bytes | ${packet.data.subarray(0, 32).toString('hex')}`);
    });

    bot.on('spawn', () => {
        console.log(`\n✅ SPAWN OK at ${bot.position}`);
        console.log(`Entity ID: ${bot.entityId}`);
        console.log(`Health: ${bot.health} | Food: ${bot.food}`);
    });

    bot.on('position', (pos) => {
        console.log(`📍 Position: ${pos}`);
    });

    bot.on('kicked', (reason) => {
        console.log(`🚫 Kick: ${JSON.stringify(reason)}`);
    });

    bot.on('error', (err) => {
        console.error('❌', err.message);
    });

    bot.on('end', () => {
        console.log('🔌 Disconnected');
        process.exit(0);
    });

    // Auto-disconnect after 5 seconds
    setTimeout(() => {
        console.log('⏰ Timeout — disconnecting');
        bot.disconnect();
        process.exit(0);
    }, 5000);
}

main().catch(console.error);
