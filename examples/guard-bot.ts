/**
 * Guard Bot Example — A bot that watches an area and attacks nearby hostile entities.
 * 
 * Usage:
 *   npx tsx examples/guard-bot.ts
 */

import { createBot, type Plugin, type Bot, type Entity } from '../src/index.js';
import { Vec3 } from '../src/utils/vec3.js';
import { LogLevel } from '../src/utils/logger.js';

/**
 * Custom plugin example: Guard Plugin
 * Demonstrates how to create your own plugins.
 */
class GuardPlugin implements Plugin {
    name = 'guard';
    private bot!: Bot;
    private guardCenter: Vec3 = Vec3.zero();
    private guardRadius: number = 10;
    private interval: ReturnType<typeof setInterval> | null = null;

    initialize(bot: Bot): void {
        this.bot = bot;

        bot.on('spawn', () => {
            this.guardCenter = bot.position.clone();
            console.log(`🛡️ Guard bot aktif! Merkez: ${this.guardCenter}, Yarıçap: ${this.guardRadius}`);
            this.startGuarding();
        });
    }

    private startGuarding(): void {
        this.interval = setInterval(() => {
            // Find nearest entity within guard radius
            const nearestEntity = this.bot.entities.getNearestTo(
                this.guardCenter,
                (entity: Entity) => {
                    // Don't attack self
                    if (entity.id === this.bot.entityId) return false;
                    // Only entities within guard radius
                    return entity.position.distanceTo(this.guardCenter) <= this.guardRadius;
                }
            );

            if (nearestEntity) {
                // Look at the entity
                this.bot.lookAt(nearestEntity.position);

                // Attack if close enough (3 blocks)
                if (nearestEntity.position.distanceTo(this.bot.position) <= 3) {
                    this.bot.attack(nearestEntity);
                }
            }
        }, 1000); // Check every second
    }

    destroy(): void {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
    }
}

async function main() {
    const bot = await createBot({
        host: 'localhost',
        port: 25565,
        username: 'GuardBot',
        auth: 'offline',
        logLevel: LogLevel.INFO,
        plugins: [new GuardPlugin()],
    });

    bot.on('chat', (message) => {
        console.log(`💬 ${message}`);
    });

    bot.on('error', (err) => console.error('❌', err));

    process.on('SIGINT', () => {
        bot.disconnect();
        process.exit(0);
    });
}

main().catch(console.error);
