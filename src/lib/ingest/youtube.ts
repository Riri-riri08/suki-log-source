import { XMLParser } from "fast-xml-parser";
import type { FetchedPost, IngestResult, OfficialAccountInput } from "./types";

const FEED_URL = "https://www.youtube.com/feeds/videos.xml";
const DATA_API_URL = "https://www.googleapis.com/youtube/v3/channels";
const PLAYLIST_ITEMS_URL = "https://www.googleapis.com/youtube/v3/playlistItems";
const SEARCH_URL = "https://www.googleapis.com/youtube/v3/search";
const VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos";
// 念のための上限。YouTube APIは無料枠が1日1万で1ページ1消費なので費用の心配は無く、
// 投稿数が極端に多いチャンネルでループが終わらないのを防ぐだけ
const BACKFILL_MAX_VIDEOS = 500;

// チャンネルIDは必ず "UC" + 22文字。それ以外は @ が無くてもハンドル名とみなす。
// （以前は @ で始まるかだけ見ていたので、"SomeHandle" と入力されるとIDとして扱われ、
//   エラーも出ないまま永久に何も取得しないアカウントができていた）
const CHANNEL_ID_PATTERN = /^UC[\w-]{22}$/;

/** ハンドル名をチャンネルIDに変換する。1アカウントにつき1回だけ実行され、
 * 結果は保存されるので次回以降は無料のRSSに直行する */
async function resolveChannelId(externalRef: string): Promise<string | null> {
  if (CHANNEL_ID_PATTERN.test(externalRef)) {
    return externalRef;
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    throw new Error("YOUTUBE_API_KEY is not configured");
  }

  const handle = externalRef.startsWith("@") ? externalRef : `@${externalRef}`;
  const url = new URL(DATA_API_URL);
  url.searchParams.set("part", "id");
  url.searchParams.set("forHandle", handle);
  url.searchParams.set("key", apiKey);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`YouTube channel lookup failed: ${res.status}`);
  }
  const data = await res.json();
  return data.items?.[0]?.id ?? null;
}

/** チャンネルのアイコン画像。推しの丸に出す。1回1消費なので、まだ無いアカウントだけ呼ぶ */
export async function fetchYoutubeChannelAvatar(channelId: string): Promise<string | null> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return null;
  const url = new URL(DATA_API_URL);
  url.searchParams.set("part", "snippet");
  url.searchParams.set("id", channelId);
  url.searchParams.set("key", apiKey);
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const thumbs = data.items?.[0]?.snippet?.thumbnails;
  return thumbs?.medium?.url ?? thumbs?.default?.url ?? null;
}

/** 複数チャンネルのアイコンをまとめて取る（50件まで1回1消費）。推しの候補を見分けるため */
export async function fetchYoutubeChannelAvatars(channelIds: string[]): Promise<Map<string, string>> {
  const avatars = new Map<string, string>();
  const apiKey = process.env.YOUTUBE_API_KEY;
  const ids = [...new Set(channelIds)].filter((id) => CHANNEL_ID_PATTERN.test(id)).slice(0, 50);
  if (!apiKey || ids.length === 0) return avatars;
  try {
    const url = new URL(DATA_API_URL);
    url.searchParams.set("part", "snippet");
    url.searchParams.set("id", ids.join(","));
    url.searchParams.set("key", apiKey);
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return avatars;
    const data = (await res.json()) as {
      items?: { id: string; snippet?: { thumbnails?: Record<string, { url?: string }> } }[];
    };
    for (const item of data.items ?? []) {
      const thumbs = item.snippet?.thumbnails;
      const src = thumbs?.default?.url ?? thumbs?.medium?.url;
      if (src) avatars.set(item.id, src);
    }
  } catch {
    // アイコンが無くても候補は出せる
  }
  return avatars;
}

export async function fetchYoutubePosts(input: OfficialAccountInput): Promise<IngestResult> {
  try {
    const channelId = await resolveChannelId(input.externalRef);
    if (!channelId) {
      return { status: "error", posts: [], error: "channel not found" };
    }

    const feedUrl = new URL(FEED_URL);
    feedUrl.searchParams.set("channel_id", channelId);

    const res = await fetch(feedUrl);
    if (!res.ok) {
      return { status: "error", posts: [], error: `RSS fetch failed: ${res.status}` };
    }

    const xml = await res.text();
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
    const parsed = parser.parse(xml);

    const feed = parsed.feed;
    const rawEntries = feed?.entry ? (Array.isArray(feed.entry) ? feed.entry : [feed.entry]) : [];
    const channelTitle: string | undefined = feed?.author?.name;

    const posts: FetchedPost[] = rawEntries.map((entry: Record<string, unknown>) => {
      const mediaGroup = entry["media:group"] as Record<string, unknown> | undefined;
      const thumbnail = mediaGroup?.["media:thumbnail"] as Record<string, string> | undefined;
      return {
        externalId: String(entry["yt:videoId"]),
        authorName: channelTitle ?? null,
        contentText: String(entry["title"] ?? ""),
        mediaUrl: thumbnail?.["@_url"] ?? null,
        permalink: (entry["link"] as Record<string, string>)?.["@_href"] ?? null,
        postedAt: String(entry["published"]),
      };
    });

    return {
      status: "ok",
      posts,
      resolvedExternalRef: channelId,
      displayName: channelTitle,
    };
  } catch (err) {
    return { status: "error", posts: [], error: err instanceof Error ? err.message : String(err) };
  }
}

export interface UpcomingStream {
  videoId: string;
  title: string;
  /** 配信予定時刻（UTC）。日本時間への変換は呼び出し側で行う */
  scheduledStartUtc: string;
  permalink: string;
}

/**
 * まだ始まっていない配信予約を取る。VTuberや配信者の「次の予定」はほぼこれ。
 * RSSにも投稿一覧にも確実には出てこない（実際に試したら3件中1件しか入っていなかった）ので、
 * 全部を列挙できる search?eventType=upcoming を使う。
 *
 * search は1回100消費（他は1）で、このアプリで一番高いAPI呼び出し。それでも無料枠1日1万なので問題ない。
 * search は開始時刻を返さないため、続けて videos API（1消費）で正確な時刻を取る。
 *
 * 失敗しても空配列を返す。予定が取れないせいで投稿の取得まで止めないため。
 */
export async function fetchYoutubeUpcomingStreams(channelId: string): Promise<UpcomingStream[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || !CHANNEL_ID_PATTERN.test(channelId)) return [];

  try {
    const searchUrl = new URL(SEARCH_URL);
    searchUrl.searchParams.set("part", "id");
    searchUrl.searchParams.set("channelId", channelId);
    searchUrl.searchParams.set("eventType", "upcoming");
    searchUrl.searchParams.set("type", "video");
    searchUrl.searchParams.set("maxResults", "25");
    searchUrl.searchParams.set("key", apiKey);

    const searchRes = await fetch(searchUrl);
    if (!searchRes.ok) return [];
    const searchData = await searchRes.json();
    const ids: string[] = (searchData.items ?? [])
      .map((i: { id?: { videoId?: string } }) => i.id?.videoId)
      .filter(Boolean);
    if (ids.length === 0) return [];

    const videosUrl = new URL(VIDEOS_URL);
    videosUrl.searchParams.set("part", "snippet,liveStreamingDetails");
    videosUrl.searchParams.set("id", ids.join(","));
    videosUrl.searchParams.set("key", apiKey);

    const videosRes = await fetch(videosUrl);
    if (!videosRes.ok) return [];
    const videosData = await videosRes.json();

    const now = Date.now();
    const streams: UpcomingStream[] = [];
    for (const item of videosData.items ?? []) {
      const scheduled: string | undefined = item.liveStreamingDetails?.scheduledStartTime;
      // actualEndTime があれば配信済み。search の結果は少し古いことがあるので念のため再確認
      if (!scheduled || item.liveStreamingDetails?.actualEndTime) continue;
      if (new Date(scheduled).getTime() <= now) continue;
      streams.push({
        videoId: item.id,
        title: String(item.snippet?.title ?? "").trim(),
        scheduledStartUtc: scheduled,
        permalink: `https://www.youtube.com/watch?v=${item.id}`,
      });
    }
    return streams;
  } catch {
    return [];
  }
}

/** アカウント登録直後に1回だけ走る、過去分の取得。
 * RSSは最新15件しか返さないので、代わりに投稿一覧APIを遡る（1ページ50件で1消費） */
export async function fetchYoutubeBackfill(input: OfficialAccountInput): Promise<IngestResult> {
  try {
    const channelId = await resolveChannelId(input.externalRef);
    if (!channelId) {
      return { status: "error", posts: [], error: "channel not found" };
    }

    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      throw new Error("YOUTUBE_API_KEY is not configured");
    }

    // 投稿一覧のIDは、チャンネルIDの先頭 UC を UU に変えたもの
    const uploadsPlaylistId = `UU${channelId.slice(2)}`;

    const posts: FetchedPost[] = [];
    let channelTitle: string | undefined;
    let pageToken: string | undefined;

    do {
      const url = new URL(PLAYLIST_ITEMS_URL);
      url.searchParams.set("part", "snippet");
      url.searchParams.set("playlistId", uploadsPlaylistId);
      url.searchParams.set("maxResults", "50");
      url.searchParams.set("key", apiKey);
      if (pageToken) url.searchParams.set("pageToken", pageToken);

      const res = await fetch(url);
      if (!res.ok) break; // エラーが出たらそこで終了。取れた分は残す
      const data = await res.json();

      for (const item of data.items ?? []) {
        const snippet = item.snippet;
        const videoId = snippet?.resourceId?.videoId;
        if (!videoId || snippet.title === "Private video" || snippet.title === "Deleted video") continue;
        channelTitle ??= snippet.channelTitle;
        posts.push({
          externalId: videoId,
          authorName: snippet.channelTitle ?? null,
          contentText: snippet.title ?? "",
          mediaUrl: snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? null,
          permalink: `https://www.youtube.com/watch?v=${videoId}`,
          postedAt: snippet.publishedAt,
        });
      }

      pageToken = data.nextPageToken;
    } while (pageToken && posts.length < BACKFILL_MAX_VIDEOS);

    return {
      status: "ok",
      posts,
      resolvedExternalRef: channelId,
      displayName: channelTitle,
    };
  } catch (err) {
    return { status: "error", posts: [], error: err instanceof Error ? err.message : String(err) };
  }
}
