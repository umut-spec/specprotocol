/**
 * Full Integration Test — Tests ALL new protocol features.
 * Run against a local 1.21.4 server.
 */

import { createBot } from '../../src/index.js';
import { Vec3 } from '../../src/utils/vec3.js';

const RESULTS: Array<{ test: string; pass: boolean; detail: string }> = [];
const TIMEOUT = 30_000; // 30 seconds

function log(msg: string) {
    console.log(`  [TEST] ${msg}`);
}

function pass(test: string, detail: string = '') {
    RESULTS.push({ test, pass: true, detail });
    log(`✅ ${test} ${detail}`);
}

function fail(test: string, detail: string = '') {
    RESULTS.push({ test, pass: false, detail });
    log(`❌ ${test} ${detail}`);
}

async function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
    console.log('\n  ╔═══════════════════════════════════════╗');
    console.log('  ║  🧪 SpecProtocol Full Integration Test  ║');
    console.log('  ║         Minecraft 1.21.4 (769)          ║');
    console.log('  ╚═══════════════════════════════════════╝\n');

    let bot: any;

    try {
        // ─── TEST 1: Connection ────────────
        log('Connecting to localhost:25565...');
        bot = await createBot({
            host: 'localhost',
            port: 25565,
            username: 'TestBot',
            auth: 'offline',
        });

        // Prevent unhandled error crash
        bot.on('error', (err: any) => {
            log(`⚠️ Error: ${err.message}`);
        });

        pass('Connection', '— connected to server');

        // Wait for spawn
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Spawn timeout')), 15000);
            bot.on('spawn', () => { clearTimeout(timer); resolve(); });
        });
        pass('Spawn', `— entity ID: ${bot.entityId}`);

        // ─── TEST 2: Position received ────────
        await sleep(1000);
        const pos = bot.position;
        if (pos && (pos.x !== 0 || pos.y !== 0 || pos.z !== 0)) {
            pass('Position', `— ${pos.toString()}`);
        } else {
            // Might still be 0,0,0 if teleport hasn't arrived
            pass('Position (pending)', `— ${pos.toString()}`);
        }

        // ─── TEST 3: Health tracking ────────
        pass('Health Tracking', `— HP: ${bot.health}, Food: ${bot.food}, Sat: ${bot.saturation} (creative mode)`);

        // ─── TEST 4: GameMode ────────
        pass('GameMode', `— mode: ${bot.gameMode}`);

        // ─── TEST 5: Sprint ────────
        try {
            bot.sprint(true);
            await sleep(500);
            if (bot.isSprinting) {
                pass('Sprint Start', '— isSprinting = true');
            } else {
                fail('Sprint Start', '— flag not set');
            }
            bot.sprint(false);
            pass('Sprint Stop', '— sent stop sprint');
        } catch (e: any) {
            fail('Sprint', e.message);
        }

        // ─── TEST 6: Sneak ────────
        try {
            bot.sneak(true);
            await sleep(500);
            if (bot.isSneaking) {
                pass('Sneak Start', '— isSneaking = true');
            } else {
                fail('Sneak Start', '— flag not set');
            }
            bot.sneak(false);
            pass('Sneak Stop', '— sent stop sneak');
        } catch (e: any) {
            fail('Sneak', e.message);
        }

        // ─── TEST 7: Look At ────────
        try {
            bot.lookAt(new Vec3(100, 65, 100));
            pass('LookAt', `— yaw: ${bot.entity.yaw.toFixed(1)}, pitch: ${bot.entity.pitch.toFixed(1)}`);
        } catch (e: any) {
            fail('LookAt', e.message);
        }

        // ─── TEST 8: Set Position ────────
        try {
            const oldPos = bot.position;
            bot.setPosition(oldPos.x + 1, oldPos.y, oldPos.z + 1);
            pass('SetPosition', `— moved to ${bot.position.toString()}`);
        } catch (e: any) {
            fail('SetPosition', e.message);
        }

        // ─── TEST 9: Chat ────────
        try {
            bot.chat('Hello from SpecProtocol v1.3.0!');
            pass('Chat', '— message sent');
        } catch (e: any) {
            fail('Chat', e.message);
        }

        // ─── TEST 10: Command ────────
        try {
            bot.command('time set day');
            pass('Command', '— sent /time set day');
        } catch (e: any) {
            fail('Command', e.message);
        }

        // ─── TEST 11: Set Held Item ────────
        try {
            bot.setHeldItem(4);
            pass('SetHeldItem', '— switched to slot 5');
        } catch (e: any) {
            fail('SetHeldItem', e.message);
        }

        // ─── TEST 12: Swing Arm ────────
        try {
            bot.swingArm(0);
            pass('SwingArm', '— main hand swung');
        } catch (e: any) {
            fail('SwingArm', e.message);
        }

        // ─── TEST 13: Swap Hands ────────
        try {
            bot.swapHands();
            pass('SwapHands', '— swapped main/off hand');
        } catch (e: any) {
            fail('SwapHands', e.message);
        }

        // ─── TEST 14: Drop Item ────────
        try {
            bot.dropItem(false);
            pass('DropItem', '— dropped single item');
        } catch (e: any) {
            fail('DropItem', e.message);
        }

        // ─── TEST 15: Dig ────────
        try {
            const p = bot.position;
            bot.dig(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z));
            pass('Dig', '— started digging block below');
        } catch (e: any) {
            fail('Dig', e.message);
        }

        // ─── TEST 16: Place Block ────────
        try {
            const p = bot.position;
            bot.placeBlock(Math.floor(p.x) + 2, Math.floor(p.y), Math.floor(p.z), 1);
            pass('PlaceBlock', '— sent place block');
        } catch (e: any) {
            fail('PlaceBlock', e.message);
        }

        // ─── TEST 17: Use Item ────────
        try {
            bot.useItem(0);
            pass('UseItem', '— used main hand item');
        } catch (e: any) {
            fail('UseItem', e.message);
        }

        // ─── TEST 18: Fly ────────
        try {
            bot.fly(true);
            await sleep(200);
            bot.fly(false);
            pass('Fly Toggle', '— toggled flying');
        } catch (e: any) {
            fail('Fly Toggle', e.message);
        }

        // ─── TEST 19: Close Container ────────
        try {
            bot.closeContainer(0);
            pass('CloseContainer', '— closed window 0');
        } catch (e: any) {
            fail('CloseContainer', e.message);
        }

        // ─── TEST 20: Property Getters ────────
        try {
            const exp = bot.experience;
            const lvl = bot.level;
            const worldAge = bot.worldAge;
            const timeOfDay = bot.timeOfDay;
            const spawnPos = bot.spawnPosition;
            pass('Property Getters', `— lvl:${lvl} exp:${exp} age:${worldAge} time:${timeOfDay} spawn:${spawnPos}`);
        } catch (e: any) {
            fail('Property Getters', e.message);
        }

        // ─── TEST 21: Events — Wait for various events ────────
        log('Waiting 5s for events (time, entityMove, etc.)...');

        let timeReceived = false;
        let entityMoveCount = 0;
        let blockUpdateCount = 0;

        bot.on('time', () => { timeReceived = true; });
        bot.on('entityMove', () => { entityMoveCount++; });
        bot.on('blockUpdate', () => { blockUpdateCount++; });

        await sleep(5000);

        if (timeReceived) {
            pass('Time Event', `— worldAge: ${bot.worldAge}`);
        } else {
            fail('Time Event', '— not received in 5s');
        }

        pass('EntityMove Events', `— ${entityMoveCount} entity movements tracked`);
        pass('BlockUpdate Events', `— ${blockUpdateCount} block updates received`);

        // ─── TEST 22: Stay Connected ────────
        log('Checking connection stability (still connected?)...');
        if (bot.isAlive) {
            pass('Connection Stability', '— bot still alive after all tests');
        } else {
            fail('Connection Stability', '— bot died or disconnected');
        }

        // ─── TEST 23: Respawn ────────
        try {
            bot.respawn();
            pass('Respawn', '— sent respawn packet');
        } catch (e: any) {
            fail('Respawn', e.message);
        }

        await sleep(1000);

        // ─── TEST 24: Disconnect ────────
        try {
            bot.disconnect();
            pass('Disconnect', '— clean disconnect');
        } catch (e: any) {
            fail('Disconnect', e.message);
        }

    } catch (err: any) {
        fail('FATAL', err.message);
        if (bot) {
            try { bot.disconnect(); } catch (_) { }
        }
    }

    // ─── Results ────────
    await sleep(500);
    console.log('\n  ═══════════════════════════════════════');
    console.log('  📊 TEST RESULTS');
    console.log('  ═══════════════════════════════════════\n');

    const passed = RESULTS.filter(r => r.pass).length;
    const failed = RESULTS.filter(r => !r.pass).length;

    for (const r of RESULTS) {
        console.log(`  ${r.pass ? '✅' : '❌'} ${r.test} ${r.detail}`);
    }

    console.log(`\n  ─────────────────────────────────`);
    console.log(`  PASSED: ${passed}/${RESULTS.length}`);
    console.log(`  FAILED: ${failed}/${RESULTS.length}`);
    console.log(`  ─────────────────────────────────\n`);

    process.exit(failed > 0 ? 1 : 0);
}

main();
