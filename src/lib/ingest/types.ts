export interface FetchedPost {
  externalId: string;
  authorName: string | null;
  contentText: string | null;
  mediaUrl: string | null;
  permalink: string | null;
  postedAt: string; // ISO 8601
}

export type IngestStatus = "ok" | "unsupported" | "budget_exhausted" | "error";

export interface IngestResult {
  status: IngestStatus;
  posts: FetchedPost[];
  /** ハンドル名からIDを解決できた場合に入る（次回以降その値を使う） */
  resolvedExternalRef?: string;
  displayName?: string;
  avatarUrl?: string;
  /** 課金された読み取り回数（今のところXのみ） */
  readsConsumed?: number;
  error?: string;
}

export interface OfficialAccountInput {
  externalRef: string;
}
