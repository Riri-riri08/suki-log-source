import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/calendar";
import { pickAvatars } from "@/lib/avatar";
import { eventAt, initial, isDeadline } from "@/lib/events";
import type { Oshi, OshiEvent, OshiMilestone, OshiPost, OshiView } from "@/lib/oshi";
import { startOfThisWeek } from "@/lib/oshi";

const POST_WINDOW_DAYS = 7;
const EVENT_WINDOW_DAYS = 70;

const POST_COLUMNS =
  "id, tab_id, platform, origin, author_name, content_text, media_url, permalink, posted_at";

/** 画面3つが同じデータを見るので、読み込みはここ1か所にまとめている */
export async function loadOshiView(today: Date): Promise<OshiView> {
  const supabase = await createClient();

  const weekStart = startOfThisWeek(today);
  const eventEnd = new Date(weekStart);
  eventEnd.setDate(eventEnd.getDate() + EVENT_WINDOW_DAYS);
  const postStart = new Date(today);
  postStart.setDate(postStart.getDate() - POST_WINDOW_DAYS);

  const [
    { data: tabs },
    { data: settings },
    { data: eventRows },
    { data: postRows },
    { data: accounts },
    { data: milestoneRows },
  ] = await Promise.all([
      // ユーザーの絞り込みは書かない。DB側（RLS）が自動でログイン中のユーザーに限定する
      supabase
        .from("tabs")
        .select("id, name, color, kind, parent_id, fan_posts_enabled")
        .order("sort_order", { ascending: true }),
      supabase.from("app_settings").select("fan_posts_enabled").maybeSingle(),
      supabase
        .from("tab_events")
        .select("id, tab_id, name, event_date, event_time, release_name, url, source, post_id, created_at")
        .gte("event_date", dayKey(weekStart))
        .lt("event_date", dayKey(eventEnd)),
      supabase
        .from("posts")
        .select(POST_COLUMNS)
        .eq("feed_visible", true)
        .gte("posted_at", postStart.toISOString())
        .order("posted_at", { ascending: false })
        .limit(80),
      supabase.from("official_accounts").select("tab_id, platform, relation, avatar_url, last_fetched_at"),
      supabase.from("tab_milestones").select("id, tab_id, name, month, day"),
    ]);

  const fanPostsGloballyEnabled = settings?.fan_posts_enabled ?? true;

  // 子タブは推しの丸には出さない。ただし子タブにも投稿が付くことがあるので、
  // 親の分として数える（除外すると、その投稿と予定が画面から消える）
  const avatarByTab = pickAvatars(accounts ?? []);

  const oshiById = new Map<string, Oshi>();
  for (const t of tabs ?? []) {
    if (t.parent_id) continue;
    oshiById.set(t.id, {
      id: t.id,
      name: t.name,
      color: t.color,
      initial: initial(t.name),
      kind: t.kind,
      fanPostsEnabled: t.fan_posts_enabled,
      avatarUrl: avatarByTab.get(t.id) ?? null,
    });
  }
  const oshi = [...oshiById.values()];

  /** どのタブのものかを、表示する推しに読み替える */
  const ownerOf = (tabId: string): Oshi | undefined => {
    const own = oshiById.get(tabId);
    if (own) return own;
    const parentId = (tabs ?? []).find((t) => t.id === tabId)?.parent_id;
    return parentId ? oshiById.get(parentId) : undefined;
  };

  const todayKey = dayKey(today);
  let addedToday = 0;

  const allEvents: OshiEvent[] = [];
  for (const row of eventRows ?? []) {
    const owner = ownerOf(row.tab_id);
    if (!owner) continue;
    if (dayKey(new Date(row.created_at)) === todayKey) addedToday += 1;
    allEvents.push({
      id: row.id,
      oshi: owner,
      name: row.name,
      at: eventAt(row.event_date, row.event_time),
      date: eventAt(row.event_date, null),
      dayKey: row.event_date,
      time: row.event_time,
      isDeadline: isDeadline(row.name),
      url: row.url,
      postId: row.post_id,
      releaseName: row.release_name,
      source: row.source,
    });
  }
  allEvents.sort((a, b) => a.at.getTime() - b.at.getTime());

  // 同じ告知が何度も投稿されると、同じ日・同じ名前の予定がいくつもできる（実データで297件中40件）。
  // 行は消さずに、画面に出すときだけ1件にまとめる。時刻が分かっている方を残す
  const kept = new Map<string, OshiEvent>();
  for (const e of allEvents) {
    const key = `${e.oshi.id}|${e.dayKey}|${e.name.trim()}`;
    const prev = kept.get(key);
    if (!prev || (!prev.time && e.time)) kept.set(key, e);
  }
  const events = [...kept.values()].sort((a, b) => a.at.getTime() - b.at.getTime());

  // 投稿の「予定に追加」の印は、まとめる前の全件から付ける。どの投稿も読み取れていたことに変わりはない
  const eventsByPost = new Map<string, OshiEvent[]>();
  for (const e of allEvents) {
    if (!e.postId) continue;
    const list = eventsByPost.get(e.postId);
    if (list) list.push(e);
    else eventsByPost.set(e.postId, [e]);
  }

  const visiblePosts = (postRows ?? []).filter((p) => {
    const owner = ownerOf(p.tab_id);
    if (!owner) return false;
    if (p.origin === "official") return true;
    return fanPostsGloballyEnabled && owner.fanPostsEnabled;
  });

  // 先の予定ほど、読み取り元の投稿はフィードの7日間より前にある。
  // ファンの投稿はフィードに出さない約束なので、公式の投稿だけ取り直す
  type PostRow = (typeof visiblePosts)[number];
  const loadedIds = new Set((postRows ?? []).map((p) => p.id));
  const missingIds = [...eventsByPost.keys()].filter((id) => !loadedIds.has(id));
  const savedTargets = [...visiblePosts.map((p) => p.id), ...missingIds];

  const [{ data: extraRows }, { data: savedRows }] = await Promise.all([
    missingIds.length > 0
      ? supabase.from("posts").select(POST_COLUMNS).in("id", missingIds).eq("origin", "official")
      : Promise.resolve({ data: [] as PostRow[] }),
    savedTargets.length > 0
      ? supabase.from("saved_posts").select("post_id").in("post_id", savedTargets)
      : Promise.resolve({ data: [] as { post_id: string }[] }),
  ]);
  const savedIds = new Set((savedRows ?? []).map((r) => r.post_id));

  const toPost = (p: PostRow): OshiPost => ({
    id: p.id,
    oshi: ownerOf(p.tab_id)!,
    platform: p.platform,
    origin: p.origin,
    authorName: p.author_name,
    text: p.content_text,
    mediaUrl: p.media_url,
    permalink: p.permalink,
    postedAt: new Date(p.posted_at),
    saved: savedIds.has(p.id),
    events: eventsByPost.get(p.id) ?? [],
  });

  const posts: OshiPost[] = visiblePosts.map(toPost);
  const sourcePosts: OshiPost[] = (extraRows ?? [])
    .filter((p) => ownerOf(p.tab_id))
    .map(toPost);

  const milestones: OshiMilestone[] = [];
  for (const row of milestoneRows ?? []) {
    const owner = ownerOf(row.tab_id);
    if (!owner) continue;
    milestones.push({ id: row.id, oshi: owner, name: row.name, month: row.month, day: row.day });
  }

  const lastFetched = (accounts ?? [])
    .map((a) => a.last_fetched_at)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);

  return {
    oshi,
    events,
    milestones,
    posts,
    sourcePosts,
    lastFetchedAt: lastFetched ? new Date(lastFetched) : null,
    addedToday,
    fanPostsGloballyEnabled,
  };
}
