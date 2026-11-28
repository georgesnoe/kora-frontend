/** Public representation of a Kora user. */
export interface User {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly image?: string;
  readonly roles?: readonly string[];
}

/** Token pair and authenticated user returned by sign-in and refresh. */
export interface AuthResponse {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly tokenType: string;
  readonly expiresIn: number;
  readonly user: User;
}

/** Simple human-readable API result. */
export interface MessageResponse {
  readonly message: string;
}

/** Standard error envelope returned by every API error path. */
export interface ErrorResponse {
  readonly timestamp: string;
  readonly status: number;
  readonly code: string;
  readonly error: string;
  readonly message: string;
  readonly path: string;
  readonly fieldErrors?: Readonly<Record<string, string>>;
}

/** Credential sign-in payload. */
export interface SignInRequest {
  readonly email: string;
  readonly password: string;
}

/** Registration payload for a new credential account. */
export interface SignUpRequest {
  readonly name: string;
  readonly email: string;
  readonly password: string;
}

/** Result of account creation; the user still has to verify their email. */
export interface SignUpResponse {
  readonly message: string;
  readonly user: User;
}

/** Email verification payload. */
export interface VerifyAccountRequest {
  readonly identifier: string;
  readonly code: string;
}

/** Resend verification email payload. */
export interface ResendVerificationRequest {
  readonly email: string;
}

/** Refresh token payload. */
export interface RefreshTokenRequest {
  readonly refreshToken: string;
}

/** Optional sign-out payload. */
export interface SignOutRequest {
  readonly refreshToken?: string;
}

/** Client-side session, including its absolute expiry timestamp. */
export interface StoredSession {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly tokenType: string;
  readonly expiresAt: number;
  readonly user: User;
}
