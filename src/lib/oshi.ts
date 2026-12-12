import type { EventSource, PlatformKind, PostOrigin, TabKind } from "@/lib/supabase/types";

export interface Oshi {
  id: string;
  name: string;
  color: string;
  /** 丸の中に出す1文字 */
  initial: string;
  kind: TabKind;
  fanPostsEnabled: boolean;
  /** 公式アカウントのアイコン画像。無ければ1文字を出す */
  avatarUrl: string | null;
}

export interface OshiEvent {
  id: string;
  oshi: Oshi;
  name: string;
  /** 日付と時刻を合わせたもの。並べ替えとカウントダウンはこれを使う */
  at: Date;
  date: Date;
  dayKey: string;
  time: string | null;
  isDeadline: boolean;
  url: string | null;
  postId: string | null;
  releaseName: string | null;
  source: EventSource;
}

export interface OshiPost {
  id: string;
  oshi: Oshi;
  platform: PlatformKind;
  origin: PostOrigin;
  authorName: string | null;
  text: string | null;
  mediaUrl: string | null;
  permalink: string | null;
  postedAt: Date;
  saved: boolean;
  /** この投稿から読み取った予定。ここが「勝手に集まる」の証拠になる */
  events: OshiEvent[];
}

export interface OshiMilestone {
  id: string;
  oshi: Oshi;
  name: string;
  month: number;
  day: number;
}

export interface OshiView {
  oshi: Oshi[];
  events: OshiEvent[];
  milestones: OshiMilestone[];
  posts: OshiPost[];
  /** 予定の読み取り元だが、フィードの期間からは外れた投稿。
   * 先の予定でも「どこから来たか」をたどれるようにするために別で持つ */
  sourcePosts: OshiPost[];
  /** 公式アカウントが最後に取得された時刻 */
  lastFetchedAt: Date | null;
  /** 今日追加された予定の数 */
  addedToday: number;
  fanPostsGloballyEnabled: boolean;
}

/** カレンダーの先頭は「今週の日曜」。月をまたいでも先の予定が切れないようにする */
export function startOfThisWeek(today: Date): Date {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - start.getDay());
  return start;
}
