/**
 * 1-Hour Stability Test for SpecProtocol
 * 
 * This test connects the bot and performs random actions every few seconds
 * to simulate a real player, logging stats and checking connection health.
 * Target: 1 hour (3600 seconds)
 */

import { createBot, Bot, Vec3 } from '../../src/index.js';

const DURATION_MS = 60 * 60 * 1000; // 1 hour
const ACTION_INTERVAL_MS = 3000;     // do something every 3 seconds
const STATS_INTERVAL_MS = 60_000;    // print stats every 60s

let packetsReceived = 0;
let packetsSent = 0;
let keepAlives = 0;
let errors = 0;
let kicks = 0;
let startTime = Date.now();
let lastActionTime = 0;

function elapsed(): string {
    const ms = Date.now() - startTime;
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m ${s % 60}s`;
}

function log(msg: string) {
    const ts = new Date().toISOString().slice(11, 19);
    console.log(`  [${ts}] ${msg}`);
}

async function main() {
    console.log(`
  ╔═══════════════════════════════════════╗
  ║  🔥 SpecProtocol Stability Test       ║
  ║  Duration: 1 hour                     ║
  ║  Server: localhost:25565              ║
  ╚═══════════════════════════════════════╝
`);

    const bot = await createBot({
        host: 'localhost',
        port: 25565,
        username: 'StabilityBot',
        auth: 'offline',
    });

    // Track raw packets
    bot.on('rawPacket', () => { packetsReceived++; });

    // Track keep alives
    const origHealth = bot.health;

    bot.on('error', (err: any) => {
        errors++;
        log(`⚠️  Error #${errors}: ${err.message}`);
    });

    bot.on('kicked', (reason: string) => {
        kicks++;
        log(`💀 KICKED #${kicks}: ${reason}`);
    });

    bot.on('end', () => {
        log('🔌 Connection ended');
        printFinalStats();
        process.exit(kicks > 0 || errors > 3 ? 1 : 0);
    });

    // Wait for spawn
    await new Promise<void>((resolve) => {
        if (bot.entityId > 0) return resolve();
        bot.on('spawn', () => resolve());
    });

    log(`✅ Spawned! Entity ID: ${bot.entityId}`);
    log(`📍 Position: ${bot.position}`);
    log(`🌍 Dimension: ${bot.world.dimension}`);
    log(`🎮 GameMode: ${bot.gameMode}`);
    log('');
    log('Starting stability test — performing random actions every 3s...');
    log('─'.repeat(50));

    // Random actions the bot can perform
    const actions: Array<{ name: string; fn: () => void }> = [
        { name: 'Sprint', fn: () => { bot.sprint(true); setTimeout(() => bot.sprint(false), 500); } },
        { name: 'Sneak', fn: () => { bot.sneak(true); setTimeout(() => bot.sneak(false), 500); } },
        {
            name: 'LookRandom', fn: () => {
                const yaw = Math.random() * 360 - 180;
                const tx = bot.position.x + Math.cos(yaw * Math.PI / 180) * 10;
                const tz = bot.position.z + Math.sin(yaw * Math.PI / 180) * 10;
                bot.lookAt(new Vec3(tx, bot.position.y + 1, tz));
            }
        },
        {
            name: 'Move', fn: () => {
                const dx = (Math.random() - 0.5) * 2;
                const dz = (Math.random() - 0.5) * 2;
                bot.setPosition(bot.position.x + dx, bot.position.y, bot.position.z + dz);
            }
        },
        { name: 'SwingArm', fn: () => bot.swingArm() },
        { name: 'SwitchSlot', fn: () => bot.setHeldItem(Math.floor(Math.random() * 9)) },
        { name: 'SwapHands', fn: () => bot.swapHands() },
        { name: 'Chat', fn: () => bot.chat(`Tick ${Math.floor((Date.now() - startTime) / 1000)}s — still alive!`) },
        { name: 'Fly', fn: () => { bot.fly(true); setTimeout(() => bot.fly(false), 1000); } },
    ];

    // Action loop
    const actionTimer = setInterval(() => {
        if (!(bot as any).connection.connected) {
            clearInterval(actionTimer);
            return;
        }

        const action = actions[Math.floor(Math.random() * actions.length)];
        try {
            action.fn();
            lastActionTime = Date.now();
        } catch (err: any) {
            errors++;
            log(`❌ Action "${action.name}" failed: ${err.message}`);
        }
    }, ACTION_INTERVAL_MS);

    // Stats logger
    const statsTimer = setInterval(() => {
        if (!(bot as any).connection.connected) {
            clearInterval(statsTimer);
            return;
        }

        log(`📊 [${elapsed()}] Packets: ${packetsReceived} rx | Errors: ${errors} | Kicks: ${kicks} | Position: ${bot.position}`);
    }, STATS_INTERVAL_MS);

    // Timeout — end after 1 hour
    setTimeout(() => {
        log('');
        log('⏰ 1 HOUR REACHED — test complete!');
        clearInterval(actionTimer);
        clearInterval(statsTimer);
        printFinalStats();
        bot.disconnect();
        setTimeout(() => process.exit(0), 1000);
    }, DURATION_MS);

    function printFinalStats() {
        console.log(`
  ═══════════════════════════════════════
  📈 FINAL STATS
  ═══════════════════════════════════════
  Duration:        ${elapsed()}
  Packets RX:      ${packetsReceived}
  Errors:          ${errors}
  Kicks:           ${kicks}
  Connected:       ${(bot as any).connection.connected}
  Final Position:  ${bot.position}
  ═══════════════════════════════════════
  Result: ${kicks === 0 && errors < 3 ? '✅ STABLE' : '❌ UNSTABLE'}
  ═══════════════════════════════════════
`);
    }
}

main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
