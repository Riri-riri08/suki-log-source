import { createAdminClient } from "@/lib/supabase/admin";
import { extractScheduleFromImage } from "./schedule-vision";
import { extractScheduleFromText, type ExtractedEvent } from "./schedule-text";
import { extractScheduleFromTextLLM } from "./schedule-text-llm";
import type { EventSource, PlatformKind } from "@/lib/supabase/types";

const VISION_MONTHLY_BUDGET = Number(process.env.VISION_MONTHLY_BUDGET ?? "0");

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7); // 'YYYY-MM'
}

async function getVisionUsed(admin: ReturnType<typeof createAdminClient>, month: string) {
  const { data } = await admin
    .from("vision_usage")
    .select("analyses_used")
    .eq("month", month)
    .maybeSingle();
  return data?.analyses_used ?? 0;
}

export async function incrementVisionUsed(
  admin: ReturnType<typeof createAdminClient>,
  month: string,
  delta: number,
) {
  if (delta <= 0) return;
  const current = await getVisionUsed(admin, month);
  await admin
    .from("vision_usage")
    .upsert({ month, analyses_used: current + delta }, { onConflict: "month" });
}

/** AI予算は機能ごとに分けず、アプリ全体で1つの上限を共有する（fan-notable.ts からも使う） */
export async function getAiBudget(
  admin: ReturnType<typeof createAdminClient>,
): Promise<{ enabled: boolean; remaining: number; month: string }> {
  const enabled = Boolean(process.env.ANTHROPIC_API_KEY);
  const month = currentMonth();
  const remaining = enabled ? VISION_MONTHLY_BUDGET - (await getVisionUsed(admin, month)) : 0;
  return { enabled, remaining, month };
}

export interface ScheduleCandidatePost {
  id: string;
  tab_id: string;
  platform: PlatformKind;
  content_text: string | null;
  media_url: string | null;
  posted_at: string;
  schedule_checked: boolean;
}

/**
 * 投稿1件につき最大3段階。安い方から順に試して、前段で取れなければ次に進む：
 *   1. 無料の正規表現（本文のキーワード＋日付）
 *   2. 1で取れなければAIに本文を読ませる（キーワードに縛られない）
 *   3. 画像付きのX投稿は、本文と関係なく画像もAIに読ませる（画像だけの告知対策）
 *
 * 2と3は同じ予算枠を共有。ANTHROPIC_API_KEY が無ければ両方スキップ。
 * 処理済みの投稿は schedule_checked を立てて二度と再処理しない（重複登録の防止）。
 * 予算切れでスキップした投稿は後から再試行されない。無料の1は必ず動くので許容する。
 */
const MAX_AI_CALLS_PER_RUN = 10;

export async function extractSchedulesForPosts(
  admin: ReturnType<typeof createAdminClient>,
  posts: ScheduleCandidatePost[],
) {
  const candidates = posts.filter((p) => !p.schedule_checked);
  if (candidates.length === 0) return;

  const { enabled: aiEnabled, remaining: budgetAtStart, month } = await getAiBudget(admin);
  // 1回の取得で使えるAIの回数。月間予算だけだと、新しいタブを1つ作った時に
  // 数百件の投稿へ一気にAIを呼び、月の予算を使い切ったうえ画面が数分固まる
  let aiRemaining = Math.min(budgetAtStart, MAX_AI_CALLS_PER_RUN);
  let aiAnalyzed = 0;
  // 課金されずに失敗＝残高切れやキー不正。残りも同じ結果になるので打ち切る
  let aiWorking = true;

  for (const post of candidates) {
    const events: (ExtractedEvent & { source: EventSource })[] = [];

    events.push(
      ...extractScheduleFromText(post.content_text, post.posted_at).map((e) => ({
        ...e,
        source: "official_post" as const,
      })),
    );

    if (events.length === 0 && post.content_text && aiEnabled && aiWorking && aiRemaining > 0) {
      const { events: llmEvents, billed } = await extractScheduleFromTextLLM(
        post.content_text,
        post.posted_at,
      );
      if (billed) {
        aiRemaining--;
        aiAnalyzed++;
      } else {
        aiWorking = false;
      }
      events.push(...llmEvents.map((e) => ({ ...e, source: "official_post" as const })));
    }

    if (post.platform === "x" && post.media_url && aiEnabled && aiWorking && aiRemaining > 0) {
      const { events: visionEvents, billed } = await extractScheduleFromImage(
        post.media_url,
        post.posted_at,
      );
      if (billed) {
        aiRemaining--;
        aiAnalyzed++;
      } else {
        aiWorking = false;
      }
      events.push(...visionEvents.map((e) => ({ ...e, source: "ai_extracted" as const })));
    }

    await admin.from("posts").update({ schedule_checked: true }).eq("id", post.id);

    if (events.length > 0) {
      await admin.from("tab_events").insert(
        events.map((e) => ({
          tab_id: post.tab_id,
          post_id: post.id,
          name: e.name,
          event_date: e.date,
          event_date_end: e.endDate ?? null,
          event_time: e.time ?? null,
          release_name: e.releaseName ?? null,
          source: e.source,
        })),
      );
    }
  }

  if (aiAnalyzed > 0) await incrementVisionUsed(admin, month, aiAnalyzed);
}
