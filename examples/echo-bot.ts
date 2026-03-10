/**
 * Echo Bot Example — Echoes back every chat message it receives.
 * 
 * Usage:
 *   npx tsx examples/echo-bot.ts
 */

import { createBot } from '../src/index.js';
import { LogLevel } from '../src/utils/logger.js';

async function main() {
    const bot = await createBot({
        host: 'localhost',
        port: 25565,
        username: 'EchoBot',
        auth: 'offline',
        logLevel: LogLevel.INFO,
    });

    bot.on('spawn', () => {
        console.log(`✅ EchoBot spawned at ${bot.position}`);
        bot.chat('Echo Bot aktif! Yazdığınız her şeyi tekrar ederim 🔊');
    });

    bot.on('chat', (message, isOverlay) => {
        if (isOverlay) return;

        console.log(`💬 ${message}`);

        // Don't echo own messages (prevent infinite loop)
        if (message.includes('EchoBot')) return;
        if (message.includes('[Echo]')) return;

        // Echo the message back
        bot.chat(`[Echo] ${message}`);
    });

    bot.on('kicked', (reason) => {
        console.log(`🚫 Kicked: ${reason}`);
    });

    bot.on('error', (err) => {
        console.error('❌ Error:', err.message);
    });

    bot.on('end', () => {
        console.log('🔌 Disconnected');
        process.exit(0);
    });

    process.on('SIGINT', () => {
        bot.disconnect();
        process.exit(0);
    });
}

main().catch(console.error);
