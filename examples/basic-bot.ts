/**
 * Basic Bot Example — Connect to a server and respond to chat.
 * 
 * Usage:
 *   npx tsx examples/basic-bot.ts
 */

import { createBot } from '../src/index.js';
import { LogLevel } from '../src/utils/logger.js';

async function main() {
    const bot = await createBot({
        host: 'localhost',
        port: 25565,
        username: 'MCBot',
        auth: 'offline',
        logLevel: LogLevel.DEBUG,
    });

    bot.on('spawn', () => {
        console.log(`✅ Spawned at ${bot.position}`);
        bot.chat('Merhaba! Ben MCBot 🤖');
    });

    bot.on('chat', (message, isOverlay) => {
        if (isOverlay) return;
        console.log(`💬 Chat: ${message}`);

        // Echo back messages that mention the bot
        if (message.toLowerCase().includes('hello') || message.toLowerCase().includes('merhaba')) {
            bot.chat('Selam! 👋');
        }

        if (message.toLowerCase().includes('pos')) {
            bot.chat(`Pozisyonum: ${bot.position}`);
        }

        if (message.toLowerCase().includes('health')) {
            bot.chat(`Can: ${bot.health}/20 | Açlık: ${bot.food}/20`);
        }
    });

    bot.on('health', (health, food, saturation) => {
        console.log(`❤️ Health: ${health} | 🍖 Food: ${food} | ✨ Saturation: ${saturation}`);
    });

    bot.on('death', () => {
        console.log('💀 Bot öldü!');
    });

    bot.on('kicked', (reason) => {
        console.log(`🚫 Kick: ${reason}`);
    });

    bot.on('error', (err) => {
        console.error('❌ Error:', err);
    });

    bot.on('end', () => {
        console.log('🔌 Bağlantı kesildi');
        process.exit(0);
    });

    // Graceful shutdown
    process.on('SIGINT', () => {
        console.log('\n👋 Çıkış yapılıyor...');
        bot.disconnect();
        process.exit(0);
    });
}

main().catch(console.error);
