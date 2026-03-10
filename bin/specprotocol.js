#!/usr/bin/env node

/**
 * SpecProtocol CLI — Start a bot directly from the terminal.
 * 
 * After `npm install specprotocol`, just run:
 *   specprotocol
 * 
 * Or with arguments:
 *   specprotocol --host localhost --port 25565 --username MyBot
 */

const { createBot } = require('../dist/index.js');
const readline = require('readline');

const args = process.argv.slice(2);

function getArg(name) {
    const idx = args.indexOf(`--${name}`);
    if (idx !== -1 && args[idx + 1]) return args[idx + 1];
    return null;
}

function ask(question) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer);
        });
    });
}

async function main() {
    console.log('');
    console.log('  ╔═══════════════════════════════════╗');
    console.log('  ║       🎮 SpecProtocol v1.0        ║');
    console.log('  ║   Minecraft Bot Framework (1.21.4) ║');
    console.log('  ╚═══════════════════════════════════╝');
    console.log('');

    // Get config from args or ask interactively
    const host = getArg('host') || await ask('  Sunucu adresi (localhost): ') || 'localhost';
    const port = parseInt(getArg('port') || await ask('  Port (25565): ') || '25565');
    const username = getArg('username') || await ask('  Bot adı (SpecBot): ') || 'SpecBot';
    const auth = getArg('auth') || 'offline';

    console.log('');
    console.log(`  → ${host}:${port} adresine "${username}" olarak bağlanılıyor...`);
    console.log('');

    try {
        const bot = await createBot({
            host,
            port,
            username,
            auth,
        });

        bot.on('spawn', () => {
            console.log(`  ✅ Dünyada doğuldu! Pozisyon: ${bot.position}`);
            console.log('');
            console.log('  Komutlar:');
            console.log('    say <mesaj>   — Chat mesajı gönder');
            console.log('    pos           — Pozisyonu göster');
            console.log('    health        — Sağlık bilgisi');
            console.log('    quit          — Çıkış');
            console.log('');
            startRepl(bot);
        });

        bot.on('chat', (message, isOverlay) => {
            if (!isOverlay) {
                console.log(`  💬 ${message}`);
            }
        });

        bot.on('health', (health, food) => {
            if (health <= 0) console.log('  💀 Bot öldü!');
        });

        bot.on('kicked', (reason) => {
            console.log(`  🚫 Sunucudan atıldı: ${reason}`);
            process.exit(1);
        });

        bot.on('error', (err) => {
            console.error(`  ❌ Hata: ${err.message}`);
        });

        bot.on('end', () => {
            console.log('  🔌 Bağlantı kesildi');
            process.exit(0);
        });

    } catch (err) {
        console.error(`  ❌ Bağlantı kurulamadı: ${err.message}`);
        process.exit(1);
    }
}

function startRepl(bot) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        prompt: '  > ',
    });

    rl.prompt();

    rl.on('line', (line) => {
        const input = line.trim();

        if (input.startsWith('say ')) {
            bot.chat(input.substring(4));
        } else if (input === 'pos') {
            console.log(`  📍 ${bot.position}`);
        } else if (input === 'health') {
            console.log(`  ❤️ Can: ${bot.health}/20 | 🍖 Açlık: ${bot.food}/20`);
        } else if (input === 'quit' || input === 'exit') {
            bot.disconnect();
            process.exit(0);
        } else if (input) {
            console.log('  Bilinmeyen komut. Komutlar: say, pos, health, quit');
        }

        rl.prompt();
    });

    rl.on('close', () => {
        bot.disconnect();
        process.exit(0);
    });
}

main();
