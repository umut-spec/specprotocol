/**
 * Combat Plugin — handles attacking entities.
 */

import type { BotAPI } from '../../types.js';
import type { Plugin } from '../plugin-manager.js';
import type { Entity } from '../../entity/entity.js';
import {
    PlayServerboundPackets,
    buildSwingArmPacket,
} from '../../protocol/states/play.js';
import { BufferWriter } from '../../protocol/types.js';

export class CombatPlugin implements Plugin {
    name = 'combat';
    private bot!: BotAPI;

    initialize(bot: BotAPI): void {
        this.bot = bot;
    }

    /**
     * Attack an entity.
     */
    attack(entity: Entity): void {
        // Send Interact packet (attack)
        const writer = new BufferWriter();
        writer.writeVarInt(entity.id);         // Entity ID
        writer.writeVarInt(1);                  // Type: Attack
        writer.writeBool(false);                // Sneaking

        this.bot.sendPacket(PlayServerboundPackets.INTERACT, writer.toBuffer());

        // Swing arm
        this.bot.sendPacket(
            PlayServerboundPackets.SWING_ARM,
            buildSwingArmPacket(0) // Main hand
        );
    }

    /**
     * Use item in hand.
     */
    useItem(hand: number = 0): void {
        const writer = new BufferWriter();
        writer.writeVarInt(hand);
        writer.writeVarInt(0); // Sequence
        writer.writeFloat(this.bot.entity.yaw);
        writer.writeFloat(this.bot.entity.pitch);

        this.bot.sendPacket(PlayServerboundPackets.USE_ITEM, writer.toBuffer());
    }
}
