import { isPlatformBrowser } from "@angular/common";
import { HttpClient } from "@angular/common/http";
import { computed, inject, PLATFORM_ID, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { environment } from "../../../environments/environment";
import type {
  AuthResponse,
  MessageResponse,
  ResendVerificationRequest,
  SignInRequest,
  SignOutRequest,
  SignUpRequest,
  SignUpResponse,
  StoredSession,
  User,
  VerifyAccountRequest,
} from "../models/auth.models";

const SESSION_STORAGE_KEY = "kora.session";

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<StoredSession | null>(this.restore());
  private refreshInFlight: Promise<AuthResponse | null> | null = null;

  readonly session = this.state.asReadonly();
  readonly user = computed(() => this.state()?.user ?? null);
  readonly roles = computed(() => this.state()?.user.roles ?? []);
  readonly accessToken = computed(() => this.state()?.accessToken ?? null);
  readonly tokenType = computed(() => this.state()?.tokenType ?? "Bearer");
  readonly expiresAt = computed(() => this.state()?.expiresAt ?? null);
  readonly isAuthenticated = computed(() => {
    const session = this.state();
    return session !== null && session.expiresAt > Date.now();
  });
  readonly hasSession = computed(() => this.state() !== null);

  /** Signs in with email + password and persists the rotating session. */
  async signIn(credentials: SignInRequest): Promise<AuthResponse> {
    const response = await firstValueFrom(
      this.http.post<AuthResponse>(this.url("/api/auth/sign-in"), credentials),
    );
    this.persist(response);
    return response;
  }

  /** Creates an unverified account and requests a verification email. */
  async signUp(payload: SignUpRequest): Promise<SignUpResponse> {
    return firstValueFrom(
      this.http.post<SignUpResponse>(this.url("/api/auth/sign-up"), payload),
    );
  }

  /** Verifies an email address with the numeric code from the email. */
  async verifyAccount(payload: VerifyAccountRequest): Promise<MessageResponse> {
    return firstValueFrom(
      this.http.post<MessageResponse>(this.url("/api/auth/verify"), payload),
    );
  }

  /** Verifies an email address via the GET link parameters. */
  async verifyAccountByLink(
    identifier: string,
    code: string,
  ): Promise<MessageResponse> {
    return firstValueFrom(
      this.http.get<MessageResponse>(this.url("/api/auth/verify"), {
        params: { identifier, code },
      }),
    );
  }

  /** Requests a fresh email verification code for an unverified account. */
  async resendVerification(email: string): Promise<MessageResponse> {
    const body: ResendVerificationRequest = { email };
    return firstValueFrom(
      this.http.post<MessageResponse>(
        this.url("/api/auth/resend-verification"),
        body,
      ),
    );
  }

  /** Fetches the authenticated user's latest profile from /api/auth/me. */
  async loadCurrentUser(): Promise<User | null> {
    const current = this.state();
    if (!current) {
      return null;
    }

    const user = await firstValueFrom(
      this.http.get<User>(this.url("/api/auth/me")),
    );
    const updated: StoredSession = { ...current, user };
    this.state.set(updated);
    this.writeStorage(updated);
    return user;
  }

  /** Rotates the refresh token and stores the refreshed session (single-flight). */
  async refreshSession(): Promise<AuthResponse | null> {
    const current = this.state();
    if (!current) {
      return null;
    }

    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = firstValueFrom(
      this.http.post<AuthResponse>(this.url("/api/auth/refresh"), {
        refreshToken: current.refreshToken,
      }),
    )
      .then((response) => {
        this.persist(response);
        return response;
      })
      .finally(() => {
        this.refreshInFlight = null;
      });

    return this.refreshInFlight;
  }

  /**
   * Revokes the server-side session. Local state is always cleared, even when
   * the access token has already expired and the API rejects the call.
   */
  async signOut(): Promise<void> {
    const current = this.state();

    try {
      if (current) {
        const body: SignOutRequest = { refreshToken: current.refreshToken };
        await firstValueFrom(
          this.http.post<MessageResponse>(this.url("/api/auth/sign-out"), body),
        );
      }
    } catch {
      // Signing out locally is the source of truth for this device.
    } finally {
      this.clearSession();
    }
  }

  /** Removes the local session without contacting the API. */
  clearSession(): void {
    this.state.set(null);

    if (this.isBrowser) {
      try {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // Storage can be unavailable in private contexts; nothing else to do.
      }
    }
  }

  private persist(response: AuthResponse): void {
    const session: StoredSession = {
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
      tokenType: response.tokenType || "Bearer",
      expiresAt: Date.now() + response.expiresIn * 1000,
      user: response.user,
    };

    this.state.set(session);
    this.writeStorage(session);
  }

  private writeStorage(session: StoredSession): void {
    if (!this.isBrowser) {
      return;
    }

    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // The in-memory session still works for the current tab.
    }
  }

  private restore(): StoredSession | null {
    if (!this.isBrowser) {
      return null;
    }

    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) {
        return null;
      }

      const parsed: unknown = JSON.parse(raw);
      if (!this.isStoredSession(parsed) || parsed.expiresAt <= Date.now()) {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
      }

      return parsed;
    } catch {
      return null;
    }
  }

  private isStoredSession(value: unknown): value is StoredSession {
    if (typeof value !== "object" || value === null) {
      return false;
    }

    const candidate = value as Partial<StoredSession>;
    return (
      typeof candidate.accessToken === "string" &&
      typeof candidate.refreshToken === "string" &&
      typeof candidate.tokenType === "string" &&
      typeof candidate.expiresAt === "number" &&
      typeof candidate.user === "object" &&
      candidate.user !== null &&
      typeof candidate.user.id === "string" &&
      typeof candidate.user.email === "string" &&
      typeof candidate.user.name === "string"
    );
  }

  private url(path: string): string {
    return `${environment.apiBaseUrl}${path}`;
  }
}
