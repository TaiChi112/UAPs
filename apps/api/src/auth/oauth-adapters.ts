export const OAUTH_FETCH_TIMEOUT_MS = 20_000;

export type SupportedOAuthProvider = "github" | "google" | "discord" | "line";

export type OAuthTokenData = {
  accessToken: string;
};

export type OAuthUserProfile = {
  id: string;
  login?: string;
  name: string;
  email: string;
  avatarUrl?: string;
  profileUrl?: string;
};

export interface OAuthProviderAdapter {
  isConfigured(): boolean;
  getAuthorizationUrl(state: string): string;
  exchangeCode(code: string): Promise<OAuthTokenData>;
  fetchProfile(tokenData: OAuthTokenData): Promise<OAuthUserProfile>;
}

const getApiBaseUrl = () =>
  process.env.API_BASE_URL ?? "http://localhost:4000";

const getGithubRedirectUri = () =>
  process.env.GITHUB_REDIRECT_URI ??
  `${getApiBaseUrl()}/v1/auth/github/callback`;

const getGoogleRedirectUri = () =>
  process.env.GOOGLE_REDIRECT_URI ??
  `${getApiBaseUrl()}/v1/auth/google/callback`;

const getDiscordRedirectUri = () =>
  process.env.DISCORD_REDIRECT_URI ??
  `${getApiBaseUrl()}/v1/auth/discord/callback`;

const getLineRedirectUri = () =>
  process.env.LINE_CALLBACK_URL ?? `${getApiBaseUrl()}/v1/auth/line/callback`;

const requireEnvValue = (value: string | undefined, providerName: string) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`OAuth provider '${providerName}' is not configured`);
  }
  return trimmed;
};

const githubAdapter: OAuthProviderAdapter = {
  isConfigured: () =>
    Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() &&
        process.env.GITHUB_CLIENT_SECRET?.trim(),
    ),
  getAuthorizationUrl: (state) => {
    const clientId = requireEnvValue(process.env.GITHUB_CLIENT_ID, "github");
    const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
    authorizeUrl.searchParams.set("client_id", clientId);
    authorizeUrl.searchParams.set("redirect_uri", getGithubRedirectUri());
    authorizeUrl.searchParams.set("scope", "read:user user:email");
    authorizeUrl.searchParams.set("state", state);
    return authorizeUrl.toString();
  },
  exchangeCode: async (code) => {
    const clientId = requireEnvValue(process.env.GITHUB_CLIENT_ID, "github");
    const clientSecret = requireEnvValue(
      process.env.GITHUB_CLIENT_SECRET,
      "github",
    );
    const tokenRequestBody = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: getGithubRedirectUri(),
    });

    const tokenResponse = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: tokenRequestBody.toString(),
        signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
      },
    );

    if (!tokenResponse.ok) {
      throw new Error("Failed to exchange OAuth code with GitHub");
    }

    const tokenBody = (await tokenResponse.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenBody.access_token) {
      throw new Error(
        tokenBody.error_description ?? "GitHub did not return an access token",
      );
    }

    return { accessToken: tokenBody.access_token };
  },
  fetchProfile: async ({ accessToken }) => {
    const [githubUserRes, githubEmailsRes] = await Promise.all([
      fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "uaps-api",
        },
        signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
      }),
      fetch("https://api.github.com/user/emails", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "uaps-api",
        },
        signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
      }),
    ]);

    if (!githubUserRes.ok || !githubEmailsRes.ok) {
      throw new Error("Unable to fetch profile data from GitHub");
    }

    const githubUser = (await githubUserRes.json()) as {
      id: number;
      login: string;
      name?: string;
      email?: string;
      avatar_url?: string;
    };

    const githubEmailsRaw = (await githubEmailsRes.json()) as Array<{
      email: string;
      primary: boolean;
      verified: boolean;
    }>;
    const githubEmails = Array.isArray(githubEmailsRaw) ? githubEmailsRaw : [];

    const primaryEmail =
      githubEmails.find((item) => item.primary && item.verified)?.email ??
      githubEmails.find((item) => item.verified)?.email ??
      githubUser.email;

    if (!primaryEmail) {
      throw new Error("Verified email is required from GitHub account");
    }

    return {
      id: String(githubUser.id),
      login: githubUser.login,
      name: githubUser.name ?? githubUser.login,
      email: primaryEmail,
      avatarUrl: githubUser.avatar_url,
      profileUrl: `https://github.com/${githubUser.login}`,
    };
  },
};

const googleAdapter: OAuthProviderAdapter = {
  isConfigured: () =>
    Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() &&
        process.env.GOOGLE_CLIENT_SECRET?.trim(),
    ),
  getAuthorizationUrl: (state) => {
    const clientId = requireEnvValue(process.env.GOOGLE_CLIENT_ID, "google");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", getGoogleRedirectUri());
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    return url.toString();
  },
  exchangeCode: async (code) => {
    const clientId = requireEnvValue(process.env.GOOGLE_CLIENT_ID, "google");
    const clientSecret = requireEnvValue(
      process.env.GOOGLE_CLIENT_SECRET,
      "google",
    );
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: getGoogleRedirectUri(),
      }).toString(),
      signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error("Google token exchange failed");
    }

    const body = (await res.json()) as { access_token?: string };
    if (!body.access_token) {
      throw new Error("Google did not return an access token");
    }

    return { accessToken: body.access_token };
  },
  fetchProfile: async ({ accessToken }) => {
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error("Failed to fetch Google userinfo");
    }

    const user = (await res.json()) as {
      sub: string;
      name: string;
      email: string;
      picture?: string;
    };

    return {
      id: user.sub,
      login: user.email.split("@")[0],
      name: user.name,
      email: user.email,
      avatarUrl: user.picture,
    };
  },
};

const discordAdapter: OAuthProviderAdapter = {
  isConfigured: () =>
    Boolean(
      process.env.DISCORD_CLIENT_ID?.trim() &&
        process.env.DISCORD_CLIENT_SECRET?.trim(),
    ),
  getAuthorizationUrl: (state) => {
    const clientId = requireEnvValue(process.env.DISCORD_CLIENT_ID, "discord");
    const url = new URL("https://discord.com/api/oauth2/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", getDiscordRedirectUri());
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "identify email");
    url.searchParams.set("state", state);
    return url.toString();
  },
  exchangeCode: async (code) => {
    const clientId = requireEnvValue(process.env.DISCORD_CLIENT_ID, "discord");
    const clientSecret = requireEnvValue(
      process.env.DISCORD_CLIENT_SECRET,
      "discord",
    );
    const res = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: getDiscordRedirectUri(),
      }).toString(),
      signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error("Discord token exchange failed");
    }

    const body = (await res.json()) as { access_token?: string };
    if (!body.access_token) {
      throw new Error("Discord did not return an access token");
    }

    return { accessToken: body.access_token };
  },
  fetchProfile: async ({ accessToken }) => {
    const res = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error("Failed to fetch Discord user profile");
    }

    const user = (await res.json()) as {
      id: string;
      username: string;
      email?: string;
      avatar?: string;
    };

    return {
      id: user.id,
      login: user.username,
      name: user.username,
      email: user.email || `${user.username}@discord.uaps.local`,
      avatarUrl: user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png`
        : undefined,
    };
  },
};

const lineAdapter: OAuthProviderAdapter = {
  isConfigured: () =>
    Boolean(
      process.env.LINE_CHANNEL_ID?.trim() &&
        process.env.LINE_CHANNEL_SECRET?.trim(),
    ),
  getAuthorizationUrl: (state) => {
    const channelId = requireEnvValue(process.env.LINE_CHANNEL_ID, "line");
    const url = new URL("https://access.line.me/oauth2/v2.1/authorize");
    url.searchParams.set("client_id", channelId);
    url.searchParams.set("redirect_uri", getLineRedirectUri());
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "profile openid");
    url.searchParams.set("state", state);
    return url.toString();
  },
  exchangeCode: async (code) => {
    const channelId = requireEnvValue(process.env.LINE_CHANNEL_ID, "line");
    const channelSecret = requireEnvValue(
      process.env.LINE_CHANNEL_SECRET,
      "line",
    );
    const res = await fetch("https://api.line.me/oauth2/v2.1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: getLineRedirectUri(),
        client_id: channelId,
        client_secret: channelSecret,
      }).toString(),
      signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error("LINE token exchange failed");
    }

    const body = (await res.json()) as { access_token?: string };
    if (!body.access_token) {
      throw new Error("LINE did not return an access token");
    }

    return { accessToken: body.access_token };
  },
  fetchProfile: async ({ accessToken }) => {
    const res = await fetch("https://api.line.me/v2/profile", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error("Failed to fetch LINE user profile");
    }

    const user = (await res.json()) as {
      userId: string;
      displayName: string;
      pictureUrl?: string;
    };

    return {
      id: user.userId,
      login: user.userId,
      name: user.displayName,
      email: `${user.userId}@line.uaps.local`,
      avatarUrl: user.pictureUrl,
    };
  },
};

export const oauthAdapters: Record<
  SupportedOAuthProvider,
  OAuthProviderAdapter
> = {
  github: githubAdapter,
  google: googleAdapter,
  discord: discordAdapter,
  line: lineAdapter,
};

export const getOAuthAdapter = (
  provider: string,
): OAuthProviderAdapter | undefined => {
  const normalized = provider.toLowerCase();
  if (normalized in oauthAdapters) {
    return oauthAdapters[normalized as SupportedOAuthProvider];
  }
  return undefined;
};

export const getGithubOAuthConfigStatus = () => ({
  clientIdConfigured: Boolean(process.env.GITHUB_CLIENT_ID?.trim()),
  clientSecretConfigured: Boolean(process.env.GITHUB_CLIENT_SECRET?.trim()),
  apiBaseUrl: getApiBaseUrl(),
  redirectUri: getGithubRedirectUri(),
});
