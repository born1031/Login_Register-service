export interface OAuthProfile {
  id: string;
  email?: string;
  displayName?: string;
  avatarUrl?: string;
  raw: Record<string, unknown>;
}

export interface OAuthCallbackUserInfo {
  oauthProfile: OAuthProfile;
  accessToken?: string;
  refreshToken?: string;
  provider: string;
}
