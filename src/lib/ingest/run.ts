import { createAdminClient } from "@/lib/supabase/admin";
import {
  fetchYoutubePosts,
  fetchYoutubeBackfill,
  fetchYoutubeUpcomingStreams,
  fetchYoutubeChannelAvatar,
} from "./youtube";
import { fetchXPosts, fetchXUserBackfill } from "./x";
import { fetchUnsupportedPlatform } from "./unsupported";
import { searchFanCandidates } from "./fan-x";
import { selectNotableFanPosts } from "./fan-notable";
import { extractSchedulesForPosts, getAiBudget, incrementVisionUsed } from "./schedule";
import { fetchWebsitePageText } from "./website";
import { extractScheduleFromText, utcInstantToJst } from "./schedule-text";
import { extractScheduleFromWebsiteLLM } from "./schedule-website-llm";
import type { IngestResult } from "./types";
import type { PlatformKind, AccountRelation } from "@/lib/supabase/types";

const X_MONTHLY_READ_BUDGET = Number(process.env.X_MONTHLY_READ_BUDGET ?? "0");

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7); // 'YYYY-MM'
}

async function getXReadsUsed(admin: ReturnType<typeof createAdminClient>, month: string) {
  const { data } = await admin
    .from("api_usage")
    .select("reads_used")
    .eq("platform", "x")
    .eq("month", month)
    .maybeSingle();
  return data?.reads_used ?? 0;
}

async function incrementXReadsUsed(
  admin: ReturnType<typeof createAdminClient>,
  month: string,
  delta: number,
) {
  if (delta <= 0) return;
  const current = await getXReadsUsed(admin, month);
  await admin
    .from("api_usage")
    .upsert({ platform: "x", month, reads_used: current + delta }, { onConflict: "platform,month" });
}

export interface AccountToIngest {
  id: string;
  tab_id: string;
  platform: PlatformKind;
  external_ref: string;
  last_fetched_at: string | null;
  avatar_url: string | null;
  relation: AccountRelation;
  tabName: string;
}

export interface IngestSummary {
  accountId: string;
  platform: PlatformKind;
  result: IngestResult;
}

export async function ingestAccount(
  admin: ReturnType<typeof createAdminClient>,
  account: AccountToIngest,
): Promise<IngestSummary> {
  // サイトは投稿の流れではないので、posts には入れずカレンダーに直接書く。
  // 毎回入れ替える（追加ではなく）ので、サイト側の変更がそのまま反映される
  if (account.platform === "website") {
    const pageText = await fetchWebsitePageText(account.external_ref);
    let events = pageText
      ? extractScheduleFromText(pageText, new Date().toISOString(), { pageMode: true })
      : [];

    // 正規表現で読めないレイアウトのページもあるので、その時だけAIに読ませる
    if (events.length === 0 && pageText) {
      const { enabled, remaining, month } = await getAiBudget(admin);
      if (enabled && remaining > 0) {
        const { events: llmEvents, billed } = await extractScheduleFromWebsiteLLM(pageText);
        if (billed) await incrementVisionUsed(admin, month, 1);
        events = llmEvents;
      }
    }

    await admin.from("tab_events").delete().eq("official_account_id", account.id);
    if (events.length > 0) {
      await admin.from("tab_events").insert(
        events.map((e) => ({
          tab_id: account.tab_id,
          official_account_id: account.id,
          name: e.name,
          event_date: e.date,
          event_date_end: e.endDate ?? null,
          event_time: e.time ?? null,
          release_name: e.releaseName ?? null,
          source: "official_post" as const,
        })),
      );
    }
    await admin.from("official_accounts").update({ last_fetched_at: new Date().toISOString() }).eq("id", account.id);
    return { accountId: account.id, platform: account.platform, result: { status: "ok", posts: [] } };
  }

  let result: IngestResult;
  // まだ1度も取得していないアカウントは、過去分をまとめて取る。
  // 登録した瞬間から先の投稿だけ、では過去の記録が空になってしまうため。2回目以降は通常の取得
  const isFirstFetch = account.last_fetched_at === null;

  if (account.platform === "youtube") {
    result = isFirstFetch
      ? await fetchYoutubeBackfill({ externalRef: account.external_ref })
      : await fetchYoutubePosts({ externalRef: account.external_ref });
    if (result.status === "ok" && !account.avatar_url) {
      const avatarUrl = await fetchYoutubeChannelAvatar(result.resolvedExternalRef ?? account.external_ref);
      if (avatarUrl) result = { ...result, avatarUrl };
    }
  } else if (account.platform === "x") {
    const month = currentMonth();
    const readsUsedThisMonth = await getXReadsUsed(admin, month);
    const budget = { readsUsedThisMonth, monthlyReadBudget: X_MONTHLY_READ_BUDGET };
    result = isFirstFetch
      ? await fetchXUserBackfill({ externalRef: account.external_ref }, budget)
      : await fetchXPosts({ externalRef: account.external_ref }, budget, account.last_fetched_at);
    if (result.readsConsumed) {
      await incrementXReadsUsed(admin, month, result.readsConsumed);
    }
  } else {
    result = await fetchUnsupportedPlatform();
  }

  if (result.status === "ok") {
    // 所属先（事務所やグループ）のアカウントは、本人の名前が入った投稿だけ通す。
    // でないと他メンバーの告知でフィードが埋まる。
    // 保存前に絞るので、この先の処理（予定の抽出など）は所属先かどうかを気にしなくていい
    if (account.relation === "affiliation") {
      const needle = account.tabName.toLowerCase();
      result = {
        ...result,
        posts: result.posts.filter((p) => p.contentText?.toLowerCase().includes(needle)),
      };
    }

    if (result.posts.length > 0) {
      const { data: upsertedPosts } = await admin
        .from("posts")
        .upsert(
          result.posts.map((post) => ({
            official_account_id: account.id,
            tab_id: account.tab_id,
            platform: account.platform,
            external_id: post.externalId,
            author_name: post.authorName,
            content_text: post.contentText,
            media_url: post.mediaUrl,
            permalink: post.permalink,
            posted_at: post.postedAt,
          })),
          { onConflict: "platform,external_id" },
        )
        .select("id, tab_id, content_text, media_url, posted_at, schedule_checked");

      // 無料の本文解析は全プラットフォームで動く（動画タイトルにも予定が書かれるため）
      if (upsertedPosts) {
        await extractSchedulesForPosts(
          admin,
          upsertedPosts.map((p) => ({ ...p, platform: account.platform })),
        );
      }
    }

    // 配信予約。文章を解析する必要がなく、プラットフォームから正確な時刻がそのまま取れる。
    // VTuberの場合、次の予定がここにしか無いことも多い。
    // 予約は変更・中止されるので毎回入れ替える。
    // 削除条件を official_account_id にしているのは、投稿から作った予定はこの列が空だから
    if (account.platform === "youtube") {
      const channelId = result.resolvedExternalRef ?? account.external_ref;
      const allStreams = await fetchYoutubeUpcomingStreams(channelId);
      // 上の投稿フィルタと同じ理由。所属先のチャンネルは全メンバーの配信を予約するので、
      // 本人の名前が入ったものだけ通す。本人のチャンネルなら絞らない
      const streams =
        account.relation === "affiliation"
          ? allStreams.filter((s) =>
              s.title.toLowerCase().includes(account.tabName.toLowerCase()),
            )
          : allStreams;
      await admin.from("tab_events").delete().eq("official_account_id", account.id);
      const rows = streams.flatMap((s) => {
        const jst = utcInstantToJst(s.scheduledStartUtc);
        return jst
          ? [
              {
                tab_id: account.tab_id,
                official_account_id: account.id,
                name: s.title,
                event_date: jst.date,
                event_time: jst.time,
                url: s.permalink,
                source: "official_post" as const,
              },
            ]
          : [];
      });
      if (rows.length > 0) await admin.from("tab_events").insert(rows);
    }

    await admin
      .from("official_accounts")
      .update({
        last_fetched_at: new Date().toISOString(),
        ...(result.resolvedExternalRef ? { external_ref: result.resolvedExternalRef } : {}),
        ...(result.displayName ? { display_name: result.displayName } : {}),
        ...(result.avatarUrl ? { avatar_url: result.avatarUrl } : {}),
      })
      .eq("id", account.id);
  } else if (result.status === "unsupported") {
    await admin.from("official_accounts").update({ status: "unsupported" }).eq("id", account.id);
  }

  return { accountId: account.id, platform: account.platform, result };
}

export interface FanIngestSummary {
  tabId: string;
  status: "ok" | "skipped" | "budget_exhausted" | "error";
  notableFound: number;
  error?: string;
}

async function ingestFanPostsForTab(
  admin: ReturnType<typeof createAdminClient>,
  tabId: string,
): Promise<FanIngestSummary> {
  const { data: tab } = await admin
    .from("tabs")
    .select("id, user_id, name, kind, fan_posts_enabled, fan_scope")
    .eq("id", tabId)
    .single();

  if (!tab) return { tabId, status: "error", notableFound: 0, error: "tab not found" };

  // 管理者権限で動いていて全ユーザーが見えるので、設定は user_id で明示的に絞る必要がある
  const { data: appSettings } = await admin
    .from("app_settings")
    .select("fan_posts_enabled")
    .eq("user_id", tab.user_id)
    .maybeSingle();

  if (!(appSettings?.fan_posts_enabled ?? true) || !tab.fan_posts_enabled) {
    return { tabId, status: "skipped", notableFound: 0 };
  }

  const [{ data: children }, { data: xAccounts }] = await Promise.all([
    tab.kind === "collection" && tab.fan_scope === "collection"
      ? admin.from("tabs").select("name").eq("parent_id", tabId)
      : Promise.resolve({ data: [] as { name: string }[] }),
    admin.from("official_accounts").select("external_ref").eq("tab_id", tabId).eq("platform", "x"),
  ]);

  const keywords = [tab.name, ...(children ?? []).map((c) => c.name)];
  const excludeHandles = (xAccounts ?? []).map((a) => a.external_ref);

  const month = currentMonth();
  const readsUsedThisMonth = await getXReadsUsed(admin, month);
  // 3時間ごとに動くので、少し重ねて直近3時間半だけを探す。毎回100件ずつ読み直すと、それだけ課金される
  const searchResult = await searchFanCandidates(
    keywords,
    excludeHandles,
    { readsUsedThisMonth, monthlyReadBudget: X_MONTHLY_READ_BUDGET },
    new Date(Date.now() - 3.5 * 3_600_000),
  );

  if (searchResult.readsConsumed) {
    await incrementXReadsUsed(admin, month, searchResult.readsConsumed);
  }

  if (searchResult.status !== "ok") {
    return { tabId, status: searchResult.status, notableFound: 0, error: searchResult.error };
  }

  const aiBudget = await getAiBudget(admin);
  const { notable: notablePosts, aiAnalyzed, xReadsConsumed } = await selectNotableFanPosts(
    searchResult.candidates,
    { enabled: aiBudget.enabled, remaining: aiBudget.remaining },
    { readsUsedThisMonth: readsUsedThisMonth + searchResult.readsConsumed, monthlyReadBudget: X_MONTHLY_READ_BUDGET },
  );
  if (aiAnalyzed > 0) await incrementVisionUsed(admin, aiBudget.month, aiAnalyzed);
  if (xReadsConsumed > 0) await incrementXReadsUsed(admin, month, xReadsConsumed);

  // ファン投稿はカレンダーの材料にしかしない。どんな条件で拾われたものでも、
  // フィードにも通知にも出さない（feed_visible は常に false）。
  // 個人の投稿そのものを見せるのはこの機能の目的ではないし、
  // 本人が意図していない情報まで晒すことになるため
  for (const { candidate, scheduleEvents } of notablePosts) {
    const { data: post, error: postError } = await admin
      .from("posts")
      .upsert(
        {
          official_account_id: null,
          tab_id: tabId,
          platform: "x",
          external_id: `fan-${candidate.externalId}`,
          origin: "fan",
          author_name: candidate.authorName,
          content_text: candidate.text,
          media_url: candidate.mediaUrl,
          permalink: candidate.permalink,
          posted_at: candidate.postedAt,
          feed_visible: false,
        },
        { onConflict: "platform,external_id" },
      )
      .select("id, schedule_checked")
      .single();

    if (postError || !post) continue;

    // 同じ投稿が次回の取得でも出てくる（検索範囲が重なるため）ので、
    // 処理済みの印を付けないと同じ予定が毎回追加されてしまう
    if (!post.schedule_checked) {
      if (scheduleEvents.length > 0) {
        await admin.from("tab_events").insert(
          scheduleEvents.map((e) => ({
            tab_id: tabId,
            post_id: post.id,
            name: e.name,
            event_date: e.date,
            event_date_end: e.endDate ?? null,
            event_time: e.time ?? null,
            release_name: e.releaseName ?? null,
            source: "fan_post" as const,
          })),
        );
      }
      await admin.from("posts").update({ schedule_checked: true }).eq("id", post.id);
    }
  }

  return { tabId, status: "ok", notableFound: notablePosts.length };
}

export async function ingestFanPosts(tabId?: string): Promise<FanIngestSummary[]> {
  const admin = createAdminClient();

  let query = admin.from("tabs").select("id");
  if (tabId) query = query.eq("id", tabId);

  const { data: tabs, error } = await query;
  if (error || !tabs) throw new Error(error?.message ?? "failed to load tabs");

  const summaries: FanIngestSummary[] = [];
  for (const tab of tabs) {
    summaries.push(await ingestFanPostsForTab(admin, tab.id));
  }
  return summaries;
}

export async function ingestDueAccounts(tabId?: string): Promise<IngestSummary[]> {
  const admin = createAdminClient();

  let query = admin
    .from("official_accounts")
    .select("id, tab_id, platform, external_ref, last_fetched_at, avatar_url, relation")
    .neq("status", "unsupported")
    .eq("enabled", true);

  if (tabId) {
    query = query.eq("tab_id", tabId);
  }

  const { data: accounts, error } = await query;
  if (error || !accounts) {
    throw new Error(error?.message ?? "failed to load official_accounts");
  }

  // 所属先フィルタで使うタブ名。アカウントごとに引かず、まとめて1回で取る
  const tabIds = [...new Set(accounts.map((a) => a.tab_id))];
  const { data: tabRows } = await admin.from("tabs").select("id, name").in("id", tabIds);
  const tabNameById = new Map((tabRows ?? []).map((t) => [t.id, t.name]));

  const summaries: IngestSummary[] = [];
  for (const account of accounts) {
    summaries.push(
      await ingestAccount(admin, { ...account, tabName: tabNameById.get(account.tab_id) ?? "" }),
    );
  }
  return summaries;
}
