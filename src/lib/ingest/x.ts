import type { FetchedPost, IngestResult, OfficialAccountInput } from "./types";

const API_BASE = "https://api.x.com/2";
const MAX_RESULTS = 10;
// X APIの下限。これ未満を指定すると400エラーになる。
// つまり1回の呼び出しで最低これだけ消費するので、残りがこれ未満なら呼べない
const SEARCH_MIN_RESULTS = 10;
const BACKFILL_PAGE_SIZE = 100;

interface XBudgetContext {
  readsUsedThisMonth: number;
  monthlyReadBudget: number;
}

/**
 * X APIは2026年時点で無料枠が無く、1回の読み取りごとに課金される。
 * 1件も読む前に予算を確認して、設定ミスで青天井に請求されるのを防ぐ。
 */
/** 検索APIの start_time。見られるのは直近7日だけで、ミリ秒が付いていると400になる */
export function xStartTime(since: Date | null): string | null {
  if (!since) return null;
  const sevenDaysAgo = Date.now() - 7 * 86_400_000 + 60_000;
  if (since.getTime() < sevenDaysAgo) return null;
  return since.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export async function fetchXPosts(
  input: OfficialAccountInput,
  budget: XBudgetContext,
  lastFetchedAt: string | null = null,
): Promise<IngestResult> {
  const remainingBudget = budget.monthlyReadBudget - budget.readsUsedThisMonth;
  if (remainingBudget < SEARCH_MIN_RESULTS) {
    return { status: "budget_exhausted", posts: [] };
  }

  const bearerToken = process.env.X_BEARER_TOKEN;
  if (!bearerToken) {
    return { status: "error", posts: [], error: "X_BEARER_TOKEN is not configured" };
  }

  const maxResults = Math.min(MAX_RESULTS, remainingBudget);

  try {
    const username = input.externalRef.replace(/^@/, "");
    const url = new URL(`${API_BASE}/tweets/search/recent`);
    // リポストも含める。本人が投稿していなくても、イベント公式の告知をリポストしていれば
    // それが唯一の出演の手がかりになることがある（KCONの件がまさにそれ）。
    // リポストの text は "RT @user: ..." と途中で切れているので、
    // referenced_tweets で元ツイートの全文を取る
    url.searchParams.set("query", `from:${username}`);
    url.searchParams.set("max_results", String(maxResults));
    // 読んだ投稿の数だけ課金されるので、前回の取得より後の投稿だけを読む（遅れて届く分のため15分さかのぼる）
    const startTime = xStartTime(lastFetchedAt ? new Date(new Date(lastFetchedAt).getTime() - 15 * 60_000) : null);
    if (startTime) url.searchParams.set("start_time", startTime);
    url.searchParams.set("tweet.fields", "created_at,text,attachments,referenced_tweets");
    url.searchParams.set("expansions", "author_id,attachments.media_keys,referenced_tweets.id");
    url.searchParams.set("user.fields", "name,profile_image_url");
    // 画像だけで本文が無い投稿も多いので、画像URLも取る
    url.searchParams.set("media.fields", "url,preview_image_url,type");

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });

    if (!res.ok) {
      return { status: "error", posts: [], error: `X search failed: ${res.status}` };
    }

    const data = await res.json();
    const author = data.includes?.users?.[0];
    const mediaByKey = new Map<string, { url?: string; preview_image_url?: string; type: string }>(
      (data.includes?.media ?? []).map(
        (m: { media_key: string; url?: string; preview_image_url?: string; type: string }) => [
          m.media_key,
          m,
        ],
      ),
    );
    type RawTweet = {
      id: string;
      text: string;
      created_at: string;
      attachments?: { media_keys?: string[] };
      referenced_tweets?: { type: string; id: string }[];
    };
    const rawPosts: RawTweet[] = data.data ?? [];
    // リポストの本文・画像は元ツイート側にある
    const includedTweetsById = new Map<string, RawTweet>(
      ((data.includes?.tweets ?? []) as RawTweet[]).map((t) => [t.id, t]),
    );

    const posts: FetchedPost[] = rawPosts.map((tweet) => {
      const retweetedId = tweet.referenced_tweets?.find((r) => r.type === "retweeted")?.id;
      const source = (retweetedId && includedTweetsById.get(retweetedId)) || tweet;

      const mediaKey = source.attachments?.media_keys?.[0];
      const media = mediaKey ? mediaByKey.get(mediaKey) : undefined;
      const mediaUrl = media ? (media.url ?? media.preview_image_url ?? null) : null;

      return {
        externalId: tweet.id,
        authorName: author?.name ?? username,
        contentText: source.text || null,
        mediaUrl,
        permalink: `https://x.com/${username}/status/${tweet.id}`,
        postedAt: tweet.created_at,
      };
    });

    return {
      status: "ok",
      posts,
      displayName: author?.name,
      avatarUrl: author?.profile_image_url,
      // 元ツイートも同じように課金対象なので、読み取り回数に含める
      readsConsumed: posts.length + includedTweetsById.size,
    };
  } catch (err) {
    return { status: "error", posts: [], error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * アカウント登録直後に1回だけ走る、過去分の取得。
 * 上の search/recent は直近7日しか見えないので過去は取れない。
 * ユーザーのタイムラインAPIには制限が無いので、月の予算が許す範囲まで遡る。
 */
export async function fetchXUserBackfill(
  input: OfficialAccountInput,
  budget: XBudgetContext,
): Promise<IngestResult> {
  if (budget.readsUsedThisMonth >= budget.monthlyReadBudget) {
    return { status: "budget_exhausted", posts: [] };
  }

  const bearerToken = process.env.X_BEARER_TOKEN;
  if (!bearerToken) {
    return { status: "error", posts: [], error: "X_BEARER_TOKEN is not configured" };
  }

  const username = input.externalRef.replace(/^@/, "");

  try {
    const userUrl = new URL(`${API_BASE}/users/by/username/${username}`);
    userUrl.searchParams.set("user.fields", "name,profile_image_url");
    const userRes = await fetch(userUrl, { headers: { Authorization: `Bearer ${bearerToken}` } });
    if (!userRes.ok) {
      return { status: "error", posts: [], error: `X user lookup failed: ${userRes.status}` };
    }
    const userData = await userRes.json();
    const userId: string | undefined = userData.data?.id;
    if (!userId) {
      return { status: "error", posts: [], error: "X user not found" };
    }
    const displayName: string | undefined = userData.data?.name;
    const avatarUrl: string | undefined = userData.data?.profile_image_url;

    const posts: FetchedPost[] = [];
    const remainingBudget = budget.monthlyReadBudget - budget.readsUsedThisMonth;
    let readsConsumed = 0;
    let paginationToken: string | undefined;

    do {
      const remaining = remainingBudget - readsConsumed;
      if (remaining <= 0) break;
      const pageSize = Math.max(5, Math.min(BACKFILL_PAGE_SIZE, remaining));

      const url = new URL(`${API_BASE}/users/${userId}/tweets`);
      url.searchParams.set("max_results", String(pageSize));
      // リポストを含める理由は fetchXPosts のコメント参照
      url.searchParams.set("exclude", "replies");
      url.searchParams.set("tweet.fields", "created_at,text,attachments,referenced_tweets");
      url.searchParams.set("expansions", "attachments.media_keys,referenced_tweets.id");
      url.searchParams.set("media.fields", "url,preview_image_url,type");
      if (paginationToken) url.searchParams.set("pagination_token", paginationToken);

      const res = await fetch(url, { headers: { Authorization: `Bearer ${bearerToken}` } });
      if (!res.ok) break; // エラーが出たらそこで終了。取れた分は残す

      const data = await res.json();
      const mediaByKey = new Map<string, { url?: string; preview_image_url?: string; type: string }>(
        (data.includes?.media ?? []).map(
          (m: { media_key: string; url?: string; preview_image_url?: string; type: string }) => [
            m.media_key,
            m,
          ],
        ),
      );
      type RawTweet = {
        id: string;
        text: string;
        created_at: string;
        attachments?: { media_keys?: string[] };
        referenced_tweets?: { type: string; id: string }[];
      };
      const rawPosts: RawTweet[] = data.data ?? [];
      // リポストの本文・画像は元ツイート側にある
      const includedTweetsById = new Map<string, RawTweet>(
        ((data.includes?.tweets ?? []) as RawTweet[]).map((t) => [t.id, t]),
      );

      for (const tweet of rawPosts) {
        const retweetedId = tweet.referenced_tweets?.find((r) => r.type === "retweeted")?.id;
        const source = (retweetedId && includedTweetsById.get(retweetedId)) || tweet;
        const mediaKey = source.attachments?.media_keys?.[0];
        const media = mediaKey ? mediaByKey.get(mediaKey) : undefined;
        posts.push({
          externalId: tweet.id,
          authorName: displayName ?? username,
          contentText: source.text || null,
          mediaUrl: media ? (media.url ?? media.preview_image_url ?? null) : null,
          permalink: `https://x.com/${username}/status/${tweet.id}`,
          postedAt: tweet.created_at,
        });
      }

      // 元ツイートも同じように課金対象なので、読み取り回数に含める
      readsConsumed += rawPosts.length + includedTweetsById.size;
      paginationToken = data.meta?.next_token;
    } while (paginationToken);

    return {
      status: "ok",
      posts,
      displayName,
      avatarUrl,
      readsConsumed,
    };
  } catch (err) {
    return { status: "error", posts: [], error: err instanceof Error ? err.message : String(err) };
  }
}
