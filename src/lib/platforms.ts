import type { PlatformKind } from "@/lib/supabase/types";

export const PLATFORM_LABELS: Record<PlatformKind, string> = {
  youtube: "YouTube",
  x: "X (Twitter)",
  instagram: "Instagram",
  tiktok: "TikTok",
  website: "公式サイト",
};

// ロゴではなく文字で表示する。色ではなくラベルで見分ける設計のため
export const PLATFORM_CODE: Record<PlatformKind, string> = {
  youtube: "YT",
  x: "X",
  instagram: "IG",
  tiktok: "TT",
  website: "WEB",
};

export const PLATFORM_BADGE_BG: Record<PlatformKind, string> = {
  youtube: "color-mix(in srgb, #E5533D 16%, var(--card))",
  x: "var(--surface-alt)",
  instagram: "color-mix(in srgb, #D6449B 14%, var(--card))",
  tiktok: "color-mix(in srgb, #2BA3C2 14%, var(--card))",
  website: "color-mix(in srgb, #5FA046 14%, var(--card))",
};

export const PLATFORM_SUPPORTED: Record<PlatformKind, boolean> = {
  youtube: true,
  x: true,
  instagram: false,
  tiktok: false,
  website: true,
};

export const PLATFORM_UNSUPPORTED_REASON: Partial<Record<PlatformKind, string>> = {
  instagram: "Instagram の公式APIは他人が管理するアカウントの投稿取得に審査が必要なため、現バージョンでは非対応です。",
  tiktok: "TikTok には第三者アカウントを取得できる実用的な公開APIが無いため、現バージョンでは非対応です。",
};

export const PLATFORM_HANDLE_HINT: Record<PlatformKind, string> = {
  youtube: "チャンネルID (UCxxxx) か @ハンドル",
  x: "@ユーザー名",
  instagram: "@ユーザー名",
  tiktok: "@ユーザー名",
  website: "https://example.com/schedule",
};

// 「YouTubeで開く」のように文章に混ぜる用の短い名前
export const PLATFORM_SHORT_NAME: Record<PlatformKind, string> = {
  youtube: "YouTube",
  x: "X",
  instagram: "Instagram",
  tiktok: "TikTok",
  website: "公式サイト",
};
