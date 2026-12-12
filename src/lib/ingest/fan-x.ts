import { xStartTime } from "./x";

const API_BASE = "https://api.x.com/2";

export interface FanCandidate {
  externalId: string;
  authorName: string;
  authorHandle: string;
  text: string;
  mediaUrl: string | null;
  likeCount: number;
  retweetCount: number;
  postedAt: string;
  permalink: string;
  matchedKeyword: string;
  /** 認証の種類（blue / business / government など）。未認証は null */
  verifiedType: string | null;
}

export interface XBudgetContext {
  readsUsedThisMonth: number;
  monthlyReadBudget: number;
}

export interface FanSearchResult {
  candidates: FanCandidate[];
  readsConsumed: number;
  status: "ok" | "budget_exhausted" | "error";
  error?: string;
}

interface XUser {
  id: string;
  name: string;
  username: string;
  verified?: boolean;
  verified_type?: string;
}

interface XTweet {
  id: string;
  text: string;
  created_at: string;
  author_id: string;
  attachments?: { media_keys?: string[] };
  public_metrics?: { like_count?: number; retweet_count?: number };
}

interface XMedia {
  media_key: string;
  type: string;
  url?: string;
  preview_image_url?: string;
}

// 名前だけで検索すると転売・雑談だらけになるので、これらの語との組み合わせで検索する
// （"KO1KEYZ ライブ" のように、ファンが自分で検索する時と同じ感覚）。
// schedule-text.ts のキーワードより意図的に狭い。先行/チケット/受付 などは転売投稿の頻出語でもあるため。
const SCHEDULE_INTENT_TERMS = [
  "ライブ",
  "予定",
  "イベント",
  "配信",
  "デビュー",
  "リリース",
  "発表",
  "開催",
  "コラボ",
];

/**
 * Xからファン投稿を検索する。後からフィルタするのではなく、検索クエリの時点で絞る：
 *   - 上の予定関連語との組み合わせ必須
 *   - is:verified（認証マーク付きアカウントのみ）
 *
 * ただし認証マークは2023年以降は課金すれば誰でも取れるので「公式である保証」ではない。
 * ノイズの量を減らす効果はあるが、fan-notable.ts の内容チェックは今まで通り必要。
 * X APIの検索条件では認証の種類（青/金/灰）まで絞れないので、種類は取得だけしておく。
 *
 * 課金の読み取り枠は公式投稿の取得（x.ts）と共通。
 */
export async function searchFanCandidates(
  keywords: string[],
  excludeHandles: string[],
  budget: XBudgetContext,
  since: Date | null = null,
): Promise<FanSearchResult> {
  if (keywords.length === 0) {
    return { candidates: [], readsConsumed: 0, status: "ok" };
  }
  // X APIは max_results 10未満だと400エラーを返す。残り10未満なら呼べないので諦める
  const remainingBudget = budget.monthlyReadBudget - budget.readsUsedThisMonth;
  if (remainingBudget < 10) {
    return { candidates: [], readsConsumed: 0, status: "budget_exhausted" };
  }

  const bearerToken = process.env.X_BEARER_TOKEN;
  if (!bearerToken) {
    return { candidates: [], readsConsumed: 0, status: "error", error: "X_BEARER_TOKEN is not configured" };
  }

  const excludeClause = excludeHandles.map((h) => `-from:${h.replace(/^@/, "")}`).join(" ");
  const scheduleTermsGroup = `(${SCHEDULE_INTENT_TERMS.join(" OR ")})`;

  // キーワード1つにつき1クエリ。以前あった「名前だけ」検索は転売・雑談の最大の流入源だったので廃止。
  // X APIは1回で最大100件まで返せる（それ以上はページングが必要だがそこまでは要らない）
  const buildQuery = (k: string) =>
    `"${k}" ${scheduleTermsGroup} is:verified -is:retweet ${excludeClause}`.trim();
  const perQueryMax = Math.max(10, Math.min(100, Math.floor(remainingBudget / keywords.length)));

  const candidates: FanCandidate[] = [];
  const seenTweetIds = new Set<string>();
  let readsConsumed = 0;

  for (const keyword of keywords) {
    if (readsConsumed >= remainingBudget) break;

    try {
      const url = new URL(`${API_BASE}/tweets/search/recent`);
      url.searchParams.set("query", buildQuery(keyword));
      url.searchParams.set("max_results", String(perQueryMax));
      const startTime = xStartTime(since);
      if (startTime) url.searchParams.set("start_time", startTime);
      url.searchParams.set("tweet.fields", "created_at,text,author_id,attachments,public_metrics");
      url.searchParams.set("expansions", "author_id,attachments.media_keys");
      url.searchParams.set("user.fields", "name,username,verified,verified_type");
      // ファンの投稿は本文なしの写真だけ、ということが多いので画像も取る
      url.searchParams.set("media.fields", "url,preview_image_url,type");

      const res = await fetch(url, { headers: { Authorization: `Bearer ${bearerToken}` } });
      if (!res.ok) continue;

      const data = await res.json();
      const users = new Map<string, XUser>(
        ((data.includes?.users ?? []) as XUser[]).map((u) => [u.id, u]),
      );
      const mediaByKey = new Map<string, XMedia>(
        ((data.includes?.media ?? []) as XMedia[]).map((m) => [m.media_key, m]),
      );
      const tweets: XTweet[] = data.data ?? [];

      for (const tweet of tweets) {
        readsConsumed++;
        if (seenTweetIds.has(tweet.id)) continue;
        seenTweetIds.add(tweet.id);

        const user = users.get(tweet.author_id);
        const mediaKey = tweet.attachments?.media_keys?.[0];
        const media = mediaKey ? mediaByKey.get(mediaKey) : undefined;
        candidates.push({
          externalId: tweet.id,
          authorName: user?.name ?? "不明なアカウント",
          authorHandle: user?.username ?? "unknown",
          text: tweet.text,
          mediaUrl: media ? (media.url ?? media.preview_image_url ?? null) : null,
          likeCount: tweet.public_metrics?.like_count ?? 0,
          retweetCount: tweet.public_metrics?.retweet_count ?? 0,
          postedAt: tweet.created_at,
          permalink: `https://x.com/${user?.username ?? "i"}/status/${tweet.id}`,
          matchedKeyword: keyword,
          verifiedType: user?.verified ? (user.verified_type ?? "blue") : null,
        });
      }
    } catch {
      // 1つのキーワードが失敗しても他は続ける
      continue;
    }
  }

  return { candidates, readsConsumed, status: "ok" };
}

// 「それ違うよ」と指摘する時に実際に使われる言葉。網羅ではない
const DEBUNK_PATTERN = /嘘|ウソ|デマ|ガセ|誤(り|報|情報)|間違い|事実(と異なる|無根)|フェイク/u;

export interface DebunkCheckResult {
  debunked: boolean;
  readsConsumed: number;
}

/**
 * 引用ツイートを見て「嘘」「デマ」と言われていないか確認する。
 * 誰にも訂正されていない情報の方が信頼できる、という考え方。
 *
 * 1件につきX APIをもう1回叩く（＝追加課金）ので、AI判定でしか通らなかった
 * 一番あやしいケースにだけ使う。
 * エラー時は「否定されていない」扱い。取得失敗で正しい情報を捨てたくないため。
 */
export async function hasDebunkingQuotes(
  tweetId: string,
  budget: XBudgetContext,
): Promise<DebunkCheckResult> {
  if (budget.readsUsedThisMonth >= budget.monthlyReadBudget) {
    return { debunked: false, readsConsumed: 0 };
  }

  const bearerToken = process.env.X_BEARER_TOKEN;
  if (!bearerToken) {
    return { debunked: false, readsConsumed: 0 };
  }

  try {
    const url = new URL(`${API_BASE}/tweets/${tweetId}/quote_tweets`);
    url.searchParams.set("max_results", "10");
    url.searchParams.set("tweet.fields", "text");

    const res = await fetch(url, { headers: { Authorization: `Bearer ${bearerToken}` } });
    if (!res.ok) return { debunked: false, readsConsumed: 0 };

    const data = await res.json();
    const quotes: { text: string }[] = data.data ?? [];
    const debunked = quotes.some((q) => DEBUNK_PATTERN.test(q.text));
    return { debunked, readsConsumed: quotes.length };
  } catch {
    return { debunked: false, readsConsumed: 0 };
  }
}
