"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { colorName, nextTabColor } from "@/lib/palette";
import { dayKey } from "@/lib/calendar";
import { isDeadline } from "@/lib/events";
import { ingestAccount } from "@/lib/ingest/run";
import { fetchYoutubeChannelAvatars } from "@/lib/ingest/youtube";
import { resolveScheduleUrl } from "@/lib/ingest/website";
import { getWikidataTopicSources, searchWikidataTopicCandidates } from "@/lib/wikidata";
import type { PlatformKind } from "@/lib/supabase/types";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("not authenticated");
  return { supabase, user };
}

function revalidateTabViews() {
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/mypage");
}

export interface OshiCandidate {
  entityId: string;
  name: string;
  /** 「VTuber・YouTube／公式サイトが見つかりました」の行に出す */
  detail: string;
  addable: boolean;
  /** 同じ名前の候補が並んだときに見分けられるよう、公式チャンネルのアイコンを出す */
  avatarUrl: string | null;
}

/** 推しの追加の候補。Wikidata は無料なので、入力が止まるたびに呼んでいい */
export async function searchOshiCandidates(query: string): Promise<OshiCandidate[]> {
  await requireUser();
  const found = await searchWikidataTopicCandidates(query);
  const avatars = await fetchYoutubeChannelAvatars(
    found.map((c) => c.youtubeChannelId).filter((id): id is string => Boolean(id)),
  );
  // 追加できる候補があるなら、追加できないもの（同じ読みの別の言葉など）は並べない。迷う行が減る
  const usable = found.some((c) => c.addable) ? found.filter((c) => c.addable) : found;
  return usable.map((c) => {
    // X は読み取りが有料なので自動では登録しない。見つかった場所としても数えない
    const places = [c.youtubeChannelId && "YouTube", c.website && "公式サイト"].filter(Boolean);
    const kind = c.description ? `${c.description}・` : "";
    return {
      entityId: c.entityId,
      name: c.label,
      detail: c.addable
        ? `${kind}${places.join("／")}が見つかりました`
        : "公式アカウントが見つかりません。URLを貼ると追加できます",
      addable: c.addable,
      avatarUrl: (c.youtubeChannelId && avatars.get(c.youtubeChannelId)) || null,
    };
  });
}

export interface AddedOshi {
  tabId: string;
  name: string;
  color: string;
  colorName: string | null;
  /** このあと1か所ずつ読み取る。進み具合を画面に出すため */
  accountIds: string[];
}

interface AccountRow {
  platform: PlatformKind;
  external_ref: string;
  display_name: string | null;
  status: "active" | "unsupported";
}

/** URL から「どのサービスの、どのアカウントか」を読み取る */
function accountFromUrl(url: URL): AccountRow {
  const host = url.hostname.replace(/^www\.|^m\./, "");
  const first = url.pathname.split("/").filter(Boolean)[0] ?? "";
  if (host === "youtube.com") {
    const channelId = /^\/channel\/(UC[\w-]{22})/.exec(url.pathname)?.[1];
    return { platform: "youtube", external_ref: channelId ?? first, display_name: null, status: "active" };
  }
  if (host === "x.com" || host === "twitter.com") {
    return { platform: "x", external_ref: first.replace(/^@/, ""), display_name: null, status: "active" };
  }
  if (host === "instagram.com" || host === "tiktok.com") {
    return {
      platform: host === "instagram.com" ? "instagram" : "tiktok",
      external_ref: first.replace(/^@/, ""),
      display_name: null,
      status: "unsupported",
    };
  }
  return { platform: "website", external_ref: url.toString(), display_name: null, status: "active" };
}

/** ページのタイトルを推しの名前の仮決めに使う。あとから名前は変えられる */
async function guessNameFromUrl(url: URL, account: AccountRow): Promise<string> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { "Accept-Language": "ja" } });
    const html = await res.text();
    const og = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i.exec(html)?.[1];
    const title = og ?? /<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1];
    const cleaned = title
      ?.replace(/\s*[-|｜/]\s*(YouTube|X|Twitter)\s*$/i, "")
      .replace(/\s*\(@[\w]+\)\s*.*$/, "")
      .trim();
    if (cleaned) return cleaned.slice(0, 40);
  } catch {
    // 読めなければ下の仮の名前にする
  }
  return account.platform === "website" ? url.hostname.replace(/^www\./, "") : account.external_ref.replace(/^@/, "");
}

/** 推しを追加する。候補から選んだときは entityId、URL を貼ったときは url */
export async function addOshi(input: { entityId: string } | { url: string }): Promise<AddedOshi> {
  const { supabase, user } = await requireUser();

  let name: string;
  const accounts: AccountRow[] = [];
  if ("entityId" in input) {
    const sources = await getWikidataTopicSources(input.entityId);
    if (!sources) throw new Error("この推しの情報を読み込めませんでした。もう一度お試しください");
    name = sources.label;
    if (sources.youtubeChannelId) {
      accounts.push({ platform: "youtube", external_ref: sources.youtubeChannelId, display_name: sources.label, status: "active" });
    }
    if (sources.website) {
      // トップページより予定表のページの方が中身が正確なので、あれば差し替える
      const url = await resolveScheduleUrl(sources.website);
      accounts.push({ platform: "website", external_ref: url, display_name: `${sources.label} 公式サイト`, status: "active" });
    }
  } else {
    let url: URL;
    try {
      url = new URL(input.url.trim());
    } catch {
      throw new Error("URLを読み取れませんでした。https:// から始まる形で貼り付けてください");
    }
    const account = accountFromUrl(url);
    accounts.push(account);
    name = await guessNameFromUrl(url, account);
  }

  const { data: existingTabs } = await supabase.from("tabs").select("color");
  const color = nextTabColor((existingTabs ?? []).map((t) => t.color));
  const { data: tab, error } = await supabase
    .from("tabs")
    .insert({ user_id: user.id, name, color })
    .select("id")
    .single();
  if (error || !tab) throw new Error("追加できませんでした。もう一度お試しください");

  let accountIds: string[] = [];
  if (accounts.length > 0) {
    const { data: rows } = await supabase
      .from("official_accounts")
      .insert(accounts.map((a) => ({ ...a, tab_id: tab.id, relation: "self" as const })) as never)
      .select("id, status");
    accountIds = (rows ?? []).filter((r) => r.status === "active").map((r) => r.id);
  }

  revalidateTabViews();
  return { tabId: tab.id, name, color, colorName: colorName(color), accountIds };
}

/** 1か所ぶんの投稿を読み取る。画面はこれを1つずつ呼んで進み具合を出す */
export async function ingestOshiAccount(accountId: string): Promise<void> {
  const { supabase } = await requireUser();
  // 本人のアカウントかどうかは RLS が確かめる。他人のものは見つからない
  const { data: account } = await supabase
    .from("official_accounts")
    .select("id, tab_id, platform, external_ref, last_fetched_at, avatar_url, relation")
    .eq("id", accountId)
    .maybeSingle();
  if (!account) return;
  const { data: tab } = await supabase.from("tabs").select("name").eq("id", account.tab_id).maybeSingle();
  await ingestAccount(createAdminClient(), { ...account, tabName: tab?.name ?? "" });
  revalidateTabViews();
}

export interface FoundEvent {
  name: string;
  date: string;
  time: string | null;
  isDeadline: boolean;
}

/** 追加した推しの、これから60日の予定 */
export async function upcomingForOshi(tabId: string): Promise<FoundEvent[]> {
  const { supabase } = await requireUser();
  const from = new Date();
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 60);
  const { data } = await supabase
    .from("tab_events")
    .select("name, event_date, event_time")
    .eq("tab_id", tabId)
    .gte("event_date", dayKey(from))
    .lt("event_date", dayKey(to))
    .order("event_date", { ascending: true })
    .limit(20);
  return (data ?? []).map((e) => ({ name: e.name, date: e.event_date, time: e.event_time, isDeadline: isDeadline(e.name) }));
}

/** 追加の直後の「取り消す」。集めかけた予定もいっしょに消える */
export async function undoAddOshi(tabId: string): Promise<void> {
  const { supabase } = await requireUser();
  await supabase.from("tabs").delete().eq("id", tabId);
  revalidateTabViews();
}

/** 推しの設定の「場所を追加」。追加したものはこのあと1つずつ読み取る */
export async function addOshiSources(tabId: string, input: { entityId: string } | { url: string }): Promise<string[]> {
  const { supabase } = await requireUser();

  const accounts: AccountRow[] = [];
  if ("entityId" in input) {
    const sources = await getWikidataTopicSources(input.entityId);
    if (!sources) throw new Error("情報を読み込めませんでした。もう一度お試しください");
    if (sources.youtubeChannelId) {
      accounts.push({ platform: "youtube", external_ref: sources.youtubeChannelId, display_name: sources.label, status: "active" });
    }
    if (sources.website) {
      const url = await resolveScheduleUrl(sources.website);
      accounts.push({ platform: "website", external_ref: url, display_name: `${sources.label} 公式サイト`, status: "active" });
    }
  } else {
    let url: URL;
    try {
      url = new URL(input.url.trim());
    } catch {
      throw new Error("URLを読み取れませんでした。https:// から始まる形で貼り付けてください");
    }
    accounts.push(accountFromUrl(url));
  }

  // 同じ場所を2回登録すると、同じ予定が2つずつ並んでしまう
  const { data: existing } = await supabase.from("official_accounts").select("platform, external_ref").eq("tab_id", tabId);
  const known = new Set((existing ?? []).map((a) => `${a.platform}:${a.external_ref}`));
  const fresh = accounts.filter((a) => !known.has(`${a.platform}:${a.external_ref}`));
  if (fresh.length === 0) throw new Error("その場所はもう追加してあります");

  const { data: rows, error } = await supabase
    .from("official_accounts")
    .insert(fresh.map((a) => ({ ...a, tab_id: tabId, relation: "self" as const })) as never)
    .select("id, status");
  if (error) throw new Error("追加できませんでした。もう一度お試しください");

  revalidateTabViews();
  return (rows ?? []).filter((r) => r.status === "active").map((r) => r.id);
}

/** 集める場所のオン・オフ。オフでも登録は残す */
export async function setOshiSourceEnabled(accountId: string, enabled: boolean): Promise<void> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("official_accounts").update({ enabled }).eq("id", accountId);
  if (error) throw new Error("切り替えられませんでした。もう一度お試しください");
  revalidateTabViews();
}

/** 推しごとの「ファンの投稿も使う」。全体の設定は画面から外したので、オンにするときは全体もオンに戻す */
export async function setOshiFanPosts(tabId: string, enabled: boolean): Promise<void> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("tabs").update({ fan_posts_enabled: enabled }).eq("id", tabId);
  if (error) throw new Error("切り替えられませんでした。もう一度お試しください");
  if (enabled) {
    await supabase.from("app_settings").upsert({ user_id: user.id, fan_posts_enabled: true }, { onConflict: "user_id" });
  }
  revalidateTabViews();
}
