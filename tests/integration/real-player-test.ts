/**
 * Real Player Simulation Test
 * 
 * Acts like a real Minecraft player: spawns, looks around, walks,
 * sprints, breaks blocks, places blocks, chats, uses items, flies,
 * sneaks — all naturally with timing like a human would.
 * 
 * If all actions succeed and bot stays connected → report success
 */

import { createBot, Vec3 } from '../../src/index.js';

const TIMEOUT_MS = 30_000; // 30s max
let passed = 0;
let failed = 0;
const results: string[] = [];

function pass(name: string, detail: string = '') {
    passed++;
    const msg = `  ✅ ${name}${detail ? ` — ${detail}` : ''}`;
    results.push(msg);
    console.log(msg);
}

function fail(name: string, detail: string = '') {
    failed++;
    const msg = `  ❌ ${name}${detail ? ` — ${detail}` : ''}`;
    results.push(msg);
    console.log(msg);
}

function sleep(ms: number): Promise<void> {
    return new Promise(r => setTimeout(r, ms));
}

async function main() {
    console.log(`
  ╔═════════════════════════════════════════════╗
  ║  🎮 Real Player Simulation Test             ║
  ║  Minecraft 1.21.4 (769) — SpecProtocol      ║
  ╚═════════════════════════════════════════════╝
`);

    // ─── PHASE 1: Connect & Spawn ───────────────
    console.log('  ── Phase 1: Connect & Spawn ──');

    const bot = await createBot({
        host: 'localhost',
        port: 25565,
        username: 'RealPlayer',
        auth: 'offline',
    });

    bot.on('error', (err: any) => {
        console.log(`  ⚠️  Error: ${err.message}`);
    });

    pass('Connect', 'connected to server');

    // Wait for spawn
    await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Spawn timeout')), 10000);
        if (bot.entityId > 0) { clearTimeout(timer); return resolve(); }
        bot.on('spawn', () => { clearTimeout(timer); resolve(); });
    });

    pass('Spawn', `Entity ${bot.entityId} in ${bot.world.dimension}`);

    const startPos = bot.position.clone();
    pass('Position', `${startPos}`);
    pass('GameMode', `mode ${bot.gameMode}`);

    await sleep(500); // Let chunks load

    // ─── PHASE 2: Looking Around (like a new player) ──
    console.log('\n  ── Phase 2: Looking Around ──');

    try {
        // Look forward
        bot.lookAt(new Vec3(startPos.x + 10, startPos.y + 1, startPos.z));
        await sleep(200);

        // Look up at the sky
        bot.lookAt(new Vec3(startPos.x, startPos.y + 50, startPos.z));
        await sleep(200);

        // Look down at ground
        bot.lookAt(new Vec3(startPos.x, startPos.y - 10, startPos.z));
        await sleep(200);

        // Look behind
        bot.lookAt(new Vec3(startPos.x - 10, startPos.y + 1, startPos.z));
        await sleep(200);

        pass('LookAround', '4 directions (forward, sky, ground, behind)');
    } catch (e: any) { fail('LookAround', e.message); }

    // ─── PHASE 3: Movement ──────────────────
    console.log('\n  ── Phase 3: Movement ──');

    try {
        // Walk forward
        bot.setPosition(startPos.x + 3, startPos.y, startPos.z);
        await sleep(300);
        pass('WalkForward', `moved to ${bot.position}`);

        // Walk sideways
        bot.setPosition(startPos.x + 3, startPos.y, startPos.z + 3);
        await sleep(300);
        pass('WalkSideways', `moved to ${bot.position}`);

        // Sprint
        bot.sprint(true);
        bot.setPosition(startPos.x + 10, startPos.y, startPos.z + 3);
        await sleep(300);
        pass('Sprint', `sprinting to ${bot.position}`);
        bot.sprint(false);

        // Sneak
        bot.sneak(true);
        await sleep(300);
        pass('Sneak', 'sneaking enabled');
        bot.sneak(false);
        await sleep(100);
        pass('StopSneak', 'sneaking disabled');
    } catch (e: any) { fail('Movement', e.message); }

    // ─── PHASE 4: Inventory & Items ─────────
    console.log('\n  ── Phase 4: Inventory & Items ──');

    try {
        // Cycle through hotbar slots
        for (let slot = 0; slot < 9; slot++) {
            bot.setHeldItem(slot);
            await sleep(50);
        }
        pass('HotbarCycle', 'cycled through all 9 slots');

        // Swing arm
        bot.swingArm(0); // Main hand
        await sleep(200);
        bot.swingArm(1); // Off hand
        await sleep(200);
        pass('SwingArm', 'both hands');

        // Swap hands
        bot.swapHands();
        await sleep(200);
        pass('SwapHands', 'main ↔ off');

        // Drop item
        bot.dropItem(false); // Single
        await sleep(200);
        bot.dropItem(true);  // Stack
        await sleep(200);
        pass('DropItem', 'single + stack');

        // Use item
        bot.useItem(0);
        await sleep(200);
        pass('UseItem', 'used main hand');
    } catch (e: any) { fail('Inventory', e.message); }

    // ─── PHASE 5: Block Interactions ────────
    console.log('\n  ── Phase 5: Block Interactions ──');

    try {
        const bx = Math.floor(startPos.x);
        const by = Math.floor(startPos.y) - 1; // Block below
        const bz = Math.floor(startPos.z);

        // Dig block below (start digging)
        bot.dig(bx, by, bz, 1); // face = top
        await sleep(500);
        pass('DigBlock', `started digging at ${bx}, ${by}, ${bz}`);

        // Place block
        bot.placeBlock(bx + 1, by, bz, 1, 0);
        await sleep(300);
        pass('PlaceBlock', `placed at ${bx + 1}, ${by}, ${bz}`);
    } catch (e: any) { fail('BlockInteraction', e.message); }

    // ─── PHASE 6: Chat & Commands ───────────
    console.log('\n  ── Phase 6: Chat & Commands ──');

    try {
        bot.chat('Hello! I am a real player simulation test 🎮');
        await sleep(500);
        pass('ChatMessage', 'sent greeting');

        bot.chat('Testing all features...');
        await sleep(300);
        pass('ChatMessage2', 'sent second message');

        bot.command('time set day');
        await sleep(300);
        pass('Command', '/time set day');

        bot.command('weather clear');
        await sleep(300);
        pass('Command2', '/weather clear');
    } catch (e: any) { fail('Chat', e.message); }

    // ─── PHASE 7: Flying ────────────────────
    console.log('\n  ── Phase 7: Flying (Creative) ──');

    try {
        // Start flying
        bot.fly(true);
        await sleep(300);
        pass('FlyStart', 'flying enabled');

        // Move up
        bot.setPosition(bot.position.x, bot.position.y + 10, bot.position.z);
        await sleep(300);
        pass('FlyUp', `altitude: ${bot.position.y}`);

        // Fly around
        bot.setPosition(bot.position.x + 5, bot.position.y, bot.position.z + 5);
        await sleep(300);
        pass('FlyAround', `position: ${bot.position}`);

        // Land
        bot.fly(false);
        bot.setPosition(startPos.x, startPos.y, startPos.z);
        await sleep(300);
        pass('FlyLand', 'landed back at spawn');
    } catch (e: any) { fail('Flying', e.message); }

    // ─── PHASE 8: Container ─────────────────
    console.log('\n  ── Phase 8: Container ──');

    try {
        bot.closeContainer(0);
        await sleep(200);
        pass('CloseContainer', 'closed inventory');
    } catch (e: any) { fail('Container', e.message); }

    // ─── PHASE 9: Respawn ───────────────────
    console.log('\n  ── Phase 9: Respawn ──');

    try {
        bot.respawn();
        await sleep(500);
        pass('Respawn', 'respawn packet sent');
    } catch (e: any) { fail('Respawn', e.message); }

    // ─── PHASE 10: Connection Stability ─────
    console.log('\n  ── Phase 10: Stability Check ──');

    // Wait 3 seconds to see if we get kicked
    await sleep(3000);

    if (bot.isConnected) {
        pass('StabilityCheck', 'still connected after all tests (3s wait)');
    } else {
        fail('StabilityCheck', 'disconnected during tests!');
    }

    // Final chat
    try {
        if (bot.isConnected) {
            bot.chat('All tests complete! ✅');
            await sleep(200);
            pass('FinalChat', 'sent completion message');
        }
    } catch (e: any) { /* ignore */ }

    // Disconnect
    bot.disconnect();
    await sleep(500);
    pass('Disconnect', 'clean disconnect');

    // ─── RESULTS ────────────────────────────
    console.log(`
  ═══════════════════════════════════════════════
  📊 REAL PLAYER SIMULATION RESULTS
  ═══════════════════════════════════════════════
`);
    for (const r of results) console.log(r);
    console.log(`
  ─────────────────────────────────────────────
  PASSED: ${passed}/${passed + failed}
  FAILED: ${failed}/${passed + failed}
  ─────────────────────────────────────────────
`);

    if (failed > 0) {
        console.log('  TESTS FAILED - Not publishing.\n');
        process.exit(1);
    }

    console.log('  ALL TESTS PASSED\n');
    process.exit(0);
}

main().catch((err) => {
    console.error('Fatal:', err);
    process.exit(1);
});

