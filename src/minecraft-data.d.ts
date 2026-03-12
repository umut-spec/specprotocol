declare module 'minecraft-data' {
    export interface MinecraftVersionEntry {
        minecraftVersion: string;
        version: number;
        dataVersion: number;
        usesNetty: boolean;
        majorVersion: string;
        releaseType?: string;
    }

    export interface MinecraftDataVersion {
        version: number;
        minecraftVersion: string;
        majorVersion: string;
        dataVersion: number;
    }

    export interface MinecraftData {
        version: MinecraftDataVersion;
        protocol: any;
    }

    export interface MinecraftDataFactory {
        (version: string | number): MinecraftData;
        versions: {
            pc: MinecraftVersionEntry[];
        };
        versionsByMinecraftVersion: {
            pc: Record<string, MinecraftVersionEntry>;
        };
        postNettyVersionsByProtocolVersion: {
            pc: Record<string, MinecraftVersionEntry[]>;
        };
    }

    const minecraftData: MinecraftDataFactory;
    export default minecraftData;
}
