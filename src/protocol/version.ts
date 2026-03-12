import minecraftData, { type MinecraftData, type MinecraftVersionEntry } from 'minecraft-data';

export const MIN_SUPPORTED_PROTOCOL_VERSION = 47; // 1.8.x
const latestReleaseEntry = minecraftData.versions.pc
    .filter((entry) => entry.usesNetty && isRelease(entry) && entry.version >= MIN_SUPPORTED_PROTOCOL_VERSION)
    .sort((a, b) => {
        if (a.version !== b.version) return b.version - a.version;
        return b.dataVersion - a.dataVersion;
    })[0];
export const MAX_SUPPORTED_PROTOCOL_VERSION = latestReleaseEntry?.version ?? 769;
export const DEFAULT_PROTOCOL_VERSION = MAX_SUPPORTED_PROTOCOL_VERSION;

export type ProtocolVersionInput = number | string;

export interface PacketStateMappings {
    toClient: Record<string, number>;
    toServer: Record<string, number>;
}

export interface PacketMappings {
    login: PacketStateMappings;
    play: PacketStateMappings;
    configuration?: PacketStateMappings;
}

export interface ResolvedProtocolInfo {
    protocolVersion: number;
    minecraftVersion: string;
    majorVersion: string;
    packetMappings: PacketMappings;
    supportsConfigurationState: boolean;
}

interface PacketTypeMapperContainer {
    type?: [string, { mappings?: Record<string, string> }];
}

interface PacketDefinition {
    1?: unknown;
}

function isRelease(entry: MinecraftVersionEntry): boolean {
    return entry.releaseType !== 'snapshot' && entry.releaseType !== 'old_snapshot';
}

function isPatchVersion(version: string): boolean {
    return /^1\.\d+\.\d+$/.test(version);
}

function parseMaybeProtocolNumber(input: string): number | null {
    if (!/^\d+$/.test(input)) return null;
    const parsed = Number.parseInt(input, 10);
    return Number.isFinite(parsed) ? parsed : null;
}

function findPreferredEntryForProtocol(protocol: number): MinecraftVersionEntry | null {
    const byProtocol = minecraftData.postNettyVersionsByProtocolVersion.pc[String(protocol)] ?? [];
    const filtered = byProtocol.filter((entry) => entry.usesNetty && isRelease(entry));
    if (filtered.length === 0) return null;

    const stablePatch = filtered.find((entry) => isPatchVersion(entry.minecraftVersion));
    return stablePatch ?? filtered[0] ?? null;
}

function resolveVersionInput(input?: ProtocolVersionInput): MinecraftVersionEntry {
    if (input === undefined) {
        const latest = findPreferredEntryForProtocol(DEFAULT_PROTOCOL_VERSION);
        if (!latest) throw new Error(`Default protocol ${DEFAULT_PROTOCOL_VERSION} could not be resolved`);
        return latest;
    }

    if (typeof input === 'number') {
        const resolved = findPreferredEntryForProtocol(input);
        if (!resolved) throw new Error(`Unsupported protocol version: ${input}`);
        return resolved;
    }

    const normalized = input.trim();
    const maybeProtocol = parseMaybeProtocolNumber(normalized);
    if (maybeProtocol !== null) {
        const resolved = findPreferredEntryForProtocol(maybeProtocol);
        if (!resolved) throw new Error(`Unsupported protocol version: ${normalized}`);
        return resolved;
    }

    const exact = minecraftData.versionsByMinecraftVersion.pc[normalized];
    if (exact && exact.usesNetty && isRelease(exact)) {
        return exact;
    }

    const prefix = normalized.endsWith('.x') ? normalized.slice(0, -2) : normalized;
    const releases = minecraftData.versions.pc.filter((entry) =>
        entry.usesNetty &&
        isRelease(entry) &&
        entry.version >= MIN_SUPPORTED_PROTOCOL_VERSION &&
        entry.version <= MAX_SUPPORTED_PROTOCOL_VERSION
    );

    const candidates = releases.filter((entry) =>
        entry.minecraftVersion === prefix ||
        entry.minecraftVersion.startsWith(`${prefix}.`) ||
        entry.majorVersion === prefix
    );

    if (candidates.length === 0) {
        throw new Error(`Unsupported Minecraft version: ${input}`);
    }

    candidates.sort((a, b) => {
        if (a.version !== b.version) return b.version - a.version;
        return b.dataVersion - a.dataVersion;
    });

    const stablePatch = candidates.find((entry) => isPatchVersion(entry.minecraftVersion));
    return stablePatch ?? candidates[0]!;
}

function extractStateMappings(stateDef: any): PacketStateMappings {
    const empty: PacketStateMappings = { toClient: {}, toServer: {} };
    if (!stateDef) return empty;

    const extract = (packetDef: PacketDefinition | undefined): Record<string, number> => {
        const mapperNode = (packetDef as any)?.[1]?.[0] as PacketTypeMapperContainer | undefined;
        const mappings = mapperNode?.type?.[1]?.mappings;
        if (!mappings) return {};

        const out: Record<string, number> = {};
        for (const [hex, name] of Object.entries(mappings)) {
            if (typeof name !== 'string') continue;
            const parsed = Number.parseInt(hex, 16);
            if (!Number.isNaN(parsed)) out[name] = parsed;
        }
        return out;
    };

    return {
        toClient: extract(stateDef?.toClient?.types?.packet),
        toServer: extract(stateDef?.toServer?.types?.packet),
    };
}

export function resolvePacketId(packetMap: Record<string, number>, candidates: string[]): number | undefined {
    for (const name of candidates) {
        const found = packetMap[name];
        if (found !== undefined) return found;
    }
    return undefined;
}

export function resolveProtocolInfo(input?: ProtocolVersionInput): ResolvedProtocolInfo {
    const entry = resolveVersionInput(input);

    if (
        entry.version < MIN_SUPPORTED_PROTOCOL_VERSION ||
        entry.version > MAX_SUPPORTED_PROTOCOL_VERSION
    ) {
        throw new Error(
            `Protocol ${entry.version} (${entry.minecraftVersion}) is out of supported range ` +
            `${MIN_SUPPORTED_PROTOCOL_VERSION}-${MAX_SUPPORTED_PROTOCOL_VERSION}`
        );
    }

    const data: MinecraftData = minecraftData(entry.version);
    const login = extractStateMappings(data.protocol?.login);
    const play = extractStateMappings(data.protocol?.play);
    const configuration = data.protocol?.configuration
        ? extractStateMappings(data.protocol.configuration)
        : undefined;

    return {
        protocolVersion: entry.version,
        minecraftVersion: entry.minecraftVersion,
        majorVersion: entry.majorVersion,
        packetMappings: { login, play, configuration },
        supportsConfigurationState: configuration !== undefined,
    };
}
