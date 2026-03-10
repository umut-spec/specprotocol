/**
 * Microsoft Authentication for Minecraft Java Edition.
 * 
 * Auth chain: Microsoft OAuth2 → Xbox Live → XSTS → Minecraft Services
 * 
 * This implements the Device Code Flow (user opens a browser to authenticate).
 */

export interface MicrosoftAuthResult {
    accessToken: string;
    username: string;
    uuid: string;
}

interface DeviceCodeResponse {
    device_code: string;
    user_code: string;
    verification_uri: string;
    expires_in: number;
    interval: number;
}

interface TokenResponse {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
}

interface XboxAuthResponse {
    Token: string;
    DisplayClaims: {
        xui: Array<{ uhs: string }>;
    };
}

interface MinecraftAuthResponse {
    access_token: string;
    username: string;
    token_type: string;
    expires_in: number;
}

interface MinecraftProfile {
    id: string;
    name: string;
}

// Microsoft Azure App Client ID for Minecraft
const CLIENT_ID = '00000000402b5328';
const AUTHORITY = 'https://login.live.com';

/**
 * Authenticate using Microsoft Device Code Flow.
 * Returns a callback with the device code info, and a promise that resolves to the auth result.
 */
export async function authenticateMicrosoft(
    onDeviceCode: (userCode: string, verificationUri: string) => void
): Promise<MicrosoftAuthResult> {
    // Step 1: Get Device Code
    const deviceCode = await requestDeviceCode();
    onDeviceCode(deviceCode.user_code, deviceCode.verification_uri);

    // Step 2: Poll for Microsoft Token
    const msToken = await pollForToken(deviceCode);

    // Step 3: Xbox Live Auth
    const xboxToken = await authenticateXboxLive(msToken.access_token);

    // Step 4: XSTS Token
    const xstsToken = await authenticateXSTS(xboxToken.Token);

    // Step 5: Minecraft Auth
    const uhs = xstsToken.DisplayClaims.xui[0]!.uhs;
    const mcAuth = await authenticateMinecraft(uhs, xstsToken.Token);

    // Step 6: Get Minecraft Profile
    const profile = await getMinecraftProfile(mcAuth.access_token);

    return {
        accessToken: mcAuth.access_token,
        username: profile.name,
        uuid: formatUUID(profile.id),
    };
}

async function requestDeviceCode(): Promise<DeviceCodeResponse> {
    const response = await fetch(`${AUTHORITY}/oauth20_connect.srf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: CLIENT_ID,
            scope: 'XboxLive.signin offline_access',
            response_type: 'device_code',
        }),
    });

    if (!response.ok) throw new Error(`Device code request failed: ${response.status}`);
    return response.json() as Promise<DeviceCodeResponse>;
}

async function pollForToken(deviceCode: DeviceCodeResponse): Promise<TokenResponse> {
    const intervalMs = (deviceCode.interval || 5) * 1000;
    const expiresAt = Date.now() + deviceCode.expires_in * 1000;

    while (Date.now() < expiresAt) {
        await sleep(intervalMs);

        const response = await fetch(`${AUTHORITY}/oauth20_token.srf`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: CLIENT_ID,
                grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
                device_code: deviceCode.device_code,
            }),
        });

        const data = await response.json() as any;

        if (data.error === 'authorization_pending') {
            continue;
        }

        if (data.error) {
            throw new Error(`Token polling error: ${data.error} — ${data.error_description}`);
        }

        return data as TokenResponse;
    }

    throw new Error('Device code expired');
}

async function authenticateXboxLive(msAccessToken: string): Promise<XboxAuthResponse> {
    const response = await fetch('https://user.auth.xboxlive.com/user/authenticate', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        body: JSON.stringify({
            Properties: {
                AuthMethod: 'RPS',
                SiteName: 'user.auth.xboxlive.com',
                RpsTicket: `d=${msAccessToken}`,
            },
            RelyingParty: 'http://auth.xboxlive.com',
            TokenType: 'JWT',
        }),
    });

    if (!response.ok) throw new Error(`Xbox Live auth failed: ${response.status}`);
    return response.json() as Promise<XboxAuthResponse>;
}

async function authenticateXSTS(xboxToken: string): Promise<XboxAuthResponse> {
    const response = await fetch('https://xsts.auth.xboxlive.com/xsts/authorize', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        body: JSON.stringify({
            Properties: {
                SandboxId: 'RETAIL',
                UserTokens: [xboxToken],
            },
            RelyingParty: 'rp://api.minecraftservices.com/',
            TokenType: 'JWT',
        }),
    });

    if (!response.ok) throw new Error(`XSTS auth failed: ${response.status}`);
    return response.json() as Promise<XboxAuthResponse>;
}

async function authenticateMinecraft(uhs: string, xstsToken: string): Promise<MinecraftAuthResponse> {
    const response = await fetch('https://api.minecraftservices.com/authentication/login_with_xbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            identityToken: `XBL3.0 x=${uhs};${xstsToken}`,
        }),
    });

    if (!response.ok) throw new Error(`Minecraft auth failed: ${response.status}`);
    return response.json() as Promise<MinecraftAuthResponse>;
}

async function getMinecraftProfile(accessToken: string): Promise<MinecraftProfile> {
    const response = await fetch('https://api.minecraftservices.com/minecraft/profile', {
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (!response.ok) throw new Error(`Failed to get Minecraft profile: ${response.status}`);
    return response.json() as Promise<MinecraftProfile>;
}

function formatUUID(hex: string): string {
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Join a server (session server authentication).
 * Called after encrypting the shared secret, before sending Encryption Response.
 */
export async function joinServer(
    accessToken: string,
    selectedProfile: string,
    serverHash: string
): Promise<void> {
    const response = await fetch('https://sessionserver.mojang.com/session/minecraft/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            accessToken,
            selectedProfile: selectedProfile.replace(/-/g, ''),
            serverId: serverHash,
        }),
    });

    if (response.status !== 204 && !response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to join server session: ${response.status} — ${errorText}`);
    }
}
