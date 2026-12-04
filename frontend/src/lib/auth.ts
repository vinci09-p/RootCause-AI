export interface AuthUser {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "/api/v1");

// Short-lived access token kept strictly in memory (refresh token lives in HttpOnly cookie)
let inMemoryAccessToken: string | null = null;
let refreshInFlight: Promise<AuthTokenResponse | null> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export function notifyUnauthorized(): void {
  inMemoryAccessToken = null;
  if (onUnauthorizedCallback) {
    onUnauthorizedCallback();
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data === "object" && data !== null && "detail" in data) {
      return String(data.detail);
    }
  } catch {
    // ignore json parse failure
  }
  return `Authentication request failed (${response.status})`;
}

export const authService = {
  async register(
    email: string,
    password: string,
    fullName: string,
    organization?: string,
  ): Promise<AuthTokenResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        full_name: fullName,
        organization,
      }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res));
    }
    const data = (await res.json()) as AuthTokenResponse;
    inMemoryAccessToken = data.access_token;
    return data;
  },

  async login(email: string, password: string): Promise<AuthTokenResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res));
    }
    const data = (await res.json()) as AuthTokenResponse;
    inMemoryAccessToken = data.access_token;
    return data;
  },

  async refresh(): Promise<AuthTokenResponse | null> {
    if (refreshInFlight) {
      return refreshInFlight;
    }
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok) {
          inMemoryAccessToken = null;
          return null;
        }
        const data = (await res.json()) as AuthTokenResponse;
        inMemoryAccessToken = data.access_token;
        return data;
      } catch {
        inMemoryAccessToken = null;
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  },

  async getMe(): Promise<AuthUser | null> {
    if (!inMemoryAccessToken) return null;
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      credentials: "include",
      headers: { Authorization: `Bearer ${inMemoryAccessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user: AuthUser };
    return data.user;
  },

  async logout(): Promise<void> {
    inMemoryAccessToken = null;
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // ignore network error during logout
    }
  },

  async forgotPassword(email: string): Promise<{
    message: string;
    email_configured: boolean;
    dev_reset_token?: string;
    expires_in_minutes?: number;
  }> {
    const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res));
    }
    return res.json();
  },

  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE_URL}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password: newPassword }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res));
    }
    return res.json();
  },
};
