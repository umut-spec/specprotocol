/**
 * Plugin System — extensible architecture for bot functionality.
 */

import type { BotAPI } from '../types.js';

export interface Plugin {
    /** Unique plugin name */
    name: string;

    /** Initialize the plugin with the bot instance */
    initialize(bot: BotAPI): void;

    /** Clean up when plugin is unloaded */
    destroy?(): void;
}

/**
 * Plugin Manager — handles plugin registration and lifecycle.
 */
export class PluginManager {
    private plugins = new Map<string, Plugin>();
    private bot: BotAPI | null = null;

    setBotInstance(bot: BotAPI): void {
        this.bot = bot;
    }

    /**
     * Register and initialize a plugin.
     */
    register(plugin: Plugin): void {
        if (this.plugins.has(plugin.name)) {
            throw new Error(`Plugin "${plugin.name}" is already registered`);
        }

        if (this.bot) {
            plugin.initialize(this.bot);
        }
        this.plugins.set(plugin.name, plugin);
    }

    /**
     * Initialize all registered plugins (called when bot is ready).
     */
    initializeAll(bot: BotAPI): void {
        this.bot = bot;
        for (const plugin of this.plugins.values()) {
            plugin.initialize(bot);
        }
    }

    /**
     * Unregister and destroy a plugin.
     */
    unregister(name: string): void {
        const plugin = this.plugins.get(name);
        if (plugin) {
            plugin.destroy?.();
            this.plugins.delete(name);
        }
    }

    /**
     * Get a plugin by name.
     */
    get<T extends Plugin>(name: string): T | undefined {
        return this.plugins.get(name) as T | undefined;
    }

    /**
     * Check if a plugin is registered.
     */
    has(name: string): boolean {
        return this.plugins.has(name);
    }

    /**
     * Get all registered plugin names.
     */
    getAll(): string[] {
        return Array.from(this.plugins.keys());
    }

    /**
     * Destroy all plugins.
     */
    destroyAll(): void {
        for (const plugin of this.plugins.values()) {
            plugin.destroy?.();
        }
        this.plugins.clear();
    }
}
