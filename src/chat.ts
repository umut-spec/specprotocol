/**
 * Chat Component Parser
 * 
 * Parses Minecraft's JSON chat format into plain text, styled text,
 * and structured data. Supports colors, formatting, click/hover events.
 */

// Minecraft color code map
const COLOR_MAP: Record<string, string> = {
    black: '#000000',
    dark_blue: '#0000AA',
    dark_green: '#00AA00',
    dark_aqua: '#00AAAA',
    dark_red: '#AA0000',
    dark_purple: '#AA00AA',
    gold: '#FFAA00',
    gray: '#AAAAAA',
    dark_gray: '#555555',
    blue: '#5555FF',
    green: '#55FF55',
    aqua: '#55FFFF',
    red: '#FF5555',
    light_purple: '#FF55FF',
    yellow: '#FFFF55',
    white: '#FFFFFF',
};

// Section sign color codes
const SECTION_COLORS: Record<string, string> = {
    '0': 'black', '1': 'dark_blue', '2': 'dark_green', '3': 'dark_aqua',
    '4': 'dark_red', '5': 'dark_purple', '6': 'gold', '7': 'gray',
    '8': 'dark_gray', '9': 'blue', 'a': 'green', 'b': 'aqua',
    'c': 'red', 'd': 'light_purple', 'e': 'yellow', 'f': 'white',
};

export interface ChatComponent {
    text?: string;
    translate?: string;
    with?: ChatComponent[];
    extra?: ChatComponent[];
    color?: string;
    bold?: boolean;
    italic?: boolean;
    underlined?: boolean;
    strikethrough?: boolean;
    obfuscated?: boolean;
    insertion?: string;
    clickEvent?: { action: string; value: string };
    hoverEvent?: { action: string; contents?: any; value?: any };
}

export class ChatMessage {
    readonly raw: ChatComponent;

    constructor(component: ChatComponent | string) {
        if (typeof component === 'string') {
            try {
                this.raw = JSON.parse(component);
            } catch {
                this.raw = { text: component };
            }
        } else {
            this.raw = component;
        }
    }

    /** Convert to plain text (no formatting) */
    toString(): string {
        return this.extractText(this.raw);
    }

    /** Convert to ANSI colored text for terminal */
    toAnsi(): string {
        return this.extractAnsi(this.raw);
    }

    /** Convert to HTML */
    toHTML(): string {
        return this.extractHTML(this.raw);
    }

    /** Get the color of the root component */
    get color(): string | undefined {
        return this.raw.color;
    }

    /** Check if message contains text */
    includes(text: string): boolean {
        return this.toString().includes(text);
    }

    /** Get click event if present */
    get clickEvent(): { action: string; value: string } | undefined {
        return this.raw.clickEvent;
    }

    /** Parse a chat message from raw JSON string or NBT-like data */
    static parse(data: string | object): ChatMessage {
        if (typeof data === 'string') {
            return new ChatMessage(data);
        }
        return new ChatMessage(data as ChatComponent);
    }

    /** Parse section sign (§) formatted text */
    static fromLegacy(text: string): ChatMessage {
        const component: ChatComponent = { text: '', extra: [] };
        let current: ChatComponent = { text: '' };
        let i = 0;

        while (i < text.length) {
            if (text[i] === '§' && i + 1 < text.length) {
                // Push current segment
                if (current.text) {
                    component.extra!.push(current);
                    current = { text: '' };
                }

                const code = text[i + 1]!.toLowerCase();
                if (SECTION_COLORS[code]) {
                    current.color = SECTION_COLORS[code];
                } else if (code === 'l') current.bold = true;
                else if (code === 'o') current.italic = true;
                else if (code === 'n') current.underlined = true;
                else if (code === 'm') current.strikethrough = true;
                else if (code === 'k') current.obfuscated = true;
                else if (code === 'r') current = { text: '' }; // Reset

                i += 2;
            } else {
                current.text += text[i];
                i++;
            }
        }

        if (current.text) {
            component.extra!.push(current);
        }

        return new ChatMessage(component);
    }

    private extractText(comp: ChatComponent): string {
        let text = '';

        if (comp.text) text += comp.text;
        if (comp.translate) {
            text += comp.translate;
            if (comp.with) {
                for (let i = 0; i < comp.with.length; i++) {
                    text = text.replace(`%${i + 1}$s`, this.extractText(comp.with[i]!));
                    text = text.replace('%s', this.extractText(comp.with[i]!));
                }
            }
        }
        if (comp.extra) {
            for (const child of comp.extra) {
                text += this.extractText(child);
            }
        }

        return text;
    }

    private extractAnsi(comp: ChatComponent): string {
        let text = '';

        // Apply color
        if (comp.color && COLOR_MAP[comp.color]) {
            text += `\x1b[38;2;${this.hexToRgb(COLOR_MAP[comp.color]!)}m`;
        }
        if (comp.bold) text += '\x1b[1m';
        if (comp.italic) text += '\x1b[3m';
        if (comp.underlined) text += '\x1b[4m';
        if (comp.strikethrough) text += '\x1b[9m';

        if (comp.text) text += comp.text;
        if (comp.translate) text += comp.translate;

        if (comp.extra) {
            for (const child of comp.extra) {
                text += this.extractAnsi(child);
            }
        }

        text += '\x1b[0m';
        return text;
    }

    private extractHTML(comp: ChatComponent): string {
        let styles: string[] = [];

        if (comp.color && COLOR_MAP[comp.color]) {
            styles.push(`color:${COLOR_MAP[comp.color]}`);
        } else if (comp.color && /^#[0-9a-fA-F]{6}$/.test(comp.color)) {
            styles.push(`color:${comp.color}`);
        }
        if (comp.bold) styles.push('font-weight:bold');
        if (comp.italic) styles.push('font-style:italic');
        if (comp.underlined) styles.push('text-decoration:underline');
        if (comp.strikethrough) styles.push('text-decoration:line-through');

        let text = comp.text ?? '';
        if (comp.translate) text += comp.translate;

        let html = styles.length > 0
            ? `<span style="${styles.join(';')}">${this.escapeHtml(text)}`
            : this.escapeHtml(text);

        if (comp.extra) {
            for (const child of comp.extra) {
                html += this.extractHTML(child);
            }
        }

        if (styles.length > 0) html += '</span>';
        return html;
    }

    private hexToRgb(hex: string): string {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `${r};${g};${b}`;
    }

    private escapeHtml(text: string): string {
        return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
}
