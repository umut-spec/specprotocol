/**
 * Inventory Manager (Core)
 * 
 * Tracks the player's inventory: 36 main slots (0-35 = hotbar 0-8 + main 9-35),
 * armor slots (36-39), off-hand (40), and open container slots.
 */

import { TypedEventEmitter } from './utils/events.js';
import { BufferReader } from './protocol/types.js';

export interface ItemStack {
    /** Item count (0 = empty) */
    count: number;
    /** Item ID (registry ID) */
    itemId: number;
    /** Additional components count */
    addComponentsCount: number;
    /** Removed components count */
    removeComponentsCount: number;
    /** Raw component data */
    rawData: Buffer;
}

export interface InventoryEvents {
    'slotUpdate': (slot: number, item: ItemStack | null, windowId: number) => void;
    'inventoryUpdate': (windowId: number) => void;
    'heldItemChange': (slot: number) => void;
}

export class Inventory extends TypedEventEmitter<InventoryEvents> {
    /** Player inventory slots: 0-8 hotbar, 9-35 main, 36-39 armor, 40 off-hand, 41-45 crafting */
    private slots: (ItemStack | null)[] = new Array(46).fill(null);
    /** Currently open container slots */
    private containerSlots: (ItemStack | null)[] = [];
    /** Current held hotbar slot (0-8) */
    private _selectedSlot: number = 0;
    /** Current open window ID */
    private _windowId: number = 0;
    /** State ID for click container packets */
    private _stateId: number = 0;
    /** Carried item (cursor item) */
    private _carriedItem: ItemStack | null = null;

    constructor() {
        super();
    }

    // ─── Getters ────────────────────────────

    /** Currently selected hotbar slot (0-8) */
    get selectedSlot(): number { return this._selectedSlot; }
    set selectedSlot(slot: number) {
        this._selectedSlot = slot;
        this.emit('heldItemChange', slot);
    }

    /** Current open window ID */
    get windowId(): number { return this._windowId; }

    /** State ID for container operations */
    get stateId(): number { return this._stateId; }

    /** Item currently on cursor */
    get carriedItem(): ItemStack | null { return this._carriedItem; }

    // ─── Slot Access ────────────────────────

    /** Get item in a player inventory slot (0-45) */
    getSlot(slot: number): ItemStack | null {
        if (slot < 0 || slot >= this.slots.length) return null;
        return this.slots[slot] ?? null;
    }

    /** Get item in currently held hotbar slot */
    get heldItem(): ItemStack | null {
        return this.getSlot(this._selectedSlot);
    }

    /** Get hotbar items (slots 0-8) */
    get hotbar(): (ItemStack | null)[] {
        return this.slots.slice(0, 9);
    }

    /** Get main inventory items (slots 9-35) */
    get main(): (ItemStack | null)[] {
        return this.slots.slice(9, 36);
    }

    /** Get armor slots: [helmet, chestplate, leggings, boots] */
    get armor(): (ItemStack | null)[] {
        return this.slots.slice(36, 40);
    }

    /** Get off-hand item (slot 40) */
    get offHand(): ItemStack | null {
        return this.slots[40] ?? null;
    }

    /** Get helmet (slot 36) */
    get helmet(): ItemStack | null { return this.slots[36] ?? null; }
    /** Get chestplate (slot 37) */
    get chestplate(): ItemStack | null { return this.slots[37] ?? null; }
    /** Get leggings (slot 38) */
    get leggings(): ItemStack | null { return this.slots[38] ?? null; }
    /** Get boots (slot 39) */
    get boots(): ItemStack | null { return this.slots[39] ?? null; }

    /** Get all non-null items */
    get items(): ItemStack[] {
        return this.slots.filter(Boolean) as ItemStack[];
    }

    /** Count of non-empty slots */
    get usedSlots(): number {
        return this.items.length;
    }

    /** Count of empty slots in main inventory (9-35) + hotbar (0-8) */
    get emptySlots(): number {
        let count = 0;
        for (let i = 0; i < 36; i++) {
            if (!this.slots[i]) count++;
        }
        return count;
    }

    /** Find first slot with matching item ID */
    findItem(itemId: number): number {
        for (let i = 0; i < this.slots.length; i++) {
            if (this.slots[i]?.itemId === itemId) return i;
        }
        return -1;
    }

    /** Find all slots with matching item ID */
    findAllItems(itemId: number): number[] {
        const result: number[] = [];
        for (let i = 0; i < this.slots.length; i++) {
            if (this.slots[i]?.itemId === itemId) result.push(i);
        }
        return result;
    }

    /** Count total items of a given ID across all slots */
    countItem(itemId: number): number {
        let count = 0;
        for (const slot of this.slots) {
            if (slot?.itemId === itemId) count += slot.count;
        }
        return count;
    }

    // ─── Container Slots ────────────────────

    /** Get item in container slot */
    getContainerSlot(slot: number): ItemStack | null {
        if (slot < 0 || slot >= this.containerSlots.length) return null;
        return this.containerSlots[slot] ?? null;
    }

    /** Get all container slots */
    get container(): (ItemStack | null)[] {
        return this.containerSlots;
    }

    // ─── Updates ────────────────────────────

    /** Set a single slot (from server packet) */
    setSlot(windowId: number, slot: number, item: ItemStack | null, stateId?: number): void {
        if (stateId !== undefined) this._stateId = stateId;

        if (windowId === 0 || windowId === -1) {
            // Player inventory
            if (slot >= 0 && slot < this.slots.length) {
                this.slots[slot] = item;
                this.emit('slotUpdate', slot, item, windowId);
            }
        } else {
            // Container
            if (slot >= 0) {
                if (slot >= this.containerSlots.length) {
                    this.containerSlots.length = slot + 1;
                }
                this.containerSlots[slot] = item;
                this.emit('slotUpdate', slot, item, windowId);
            }
        }
    }

    /** Set all container contents (from server packet) */
    setContainerContent(windowId: number, items: (ItemStack | null)[], stateId: number, carriedItem: ItemStack | null): void {
        this._windowId = windowId;
        this._stateId = stateId;
        this._carriedItem = carriedItem;

        if (windowId === 0) {
            // Player inventory update
            for (let i = 0; i < Math.min(items.length, this.slots.length); i++) {
                this.slots[i] = items[i] ?? null;
            }
        } else {
            // Container
            this.containerSlots = items;
        }
        this.emit('inventoryUpdate', windowId);
    }

    /** Open a new container window */
    openWindow(windowId: number, slotCount: number): void {
        this._windowId = windowId;
        this.containerSlots = new Array(slotCount).fill(null);
    }

    /** Close current container */
    closeWindow(): void {
        this._windowId = 0;
        this.containerSlots = [];
    }

    /** Clear all inventory data */
    clear(): void {
        this.slots.fill(null);
        this.containerSlots = [];
        this._selectedSlot = 0;
        this._windowId = 0;
        this._stateId = 0;
        this._carriedItem = null;
    }

    // ─── Item Parsing ───────────────────────

    /** Parse an item stack from buffer data */
    static parseItem(reader: BufferReader): ItemStack | null {
        const count = reader.readVarInt();
        if (count <= 0) return null;

        const itemId = reader.readVarInt();
        const addComponentsCount = reader.readVarInt();
        const removeComponentsCount = reader.readVarInt();

        // Skip component data for now (complex NBT-like structure)
        const rawData = reader.readBytes(reader.remaining);

        return {
            count,
            itemId,
            addComponentsCount,
            removeComponentsCount,
            rawData,
        };
    }
}
