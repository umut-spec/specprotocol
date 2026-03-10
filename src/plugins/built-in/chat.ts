/**
 * Chat Plugin — handles chat message sending and receiving.
 */

import type { BotAPI } from '../../types.js';
import type { Plugin } from '../plugin-manager.js';
import {
    PlayServerboundPackets,
    buildChatMessagePacket,
} from '../../protocol/states/play.js';

export class ChatPlugin implements Plugin {
    name = 'chat';
    private bot!: BotAPI;

    initialize(bot: BotAPI): void {
        this.bot = bot;
    }

    /**
     * Send a chat message.
     */
    chat(message: string): void {
        this.bot.sendPacket(
            PlayServerboundPackets.CHAT_MESSAGE,
            buildChatMessagePacket(message)
        );
    }

}
