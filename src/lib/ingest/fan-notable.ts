import { hasDebunkingQuotes, type FanCandidate, type XBudgetContext } from "./fan-x";
import { extractScheduleFromText, type ExtractedEvent } from "./schedule-text";
import { extractScheduleFromFanTextLLM } from "./fan-schedule-llm";

// ファンの「個人的な活動」の投稿を弾く。トレカ交換（譲/求）、同行者募集、リクエスト・投票のお願いなど。
// これらは「先行」「チケット」など本物の予定告知と同じ単語を使い、しかも "矢田009" のような
// 日付に見える番号を含むので、キーワードだけでは告知と区別できない。
// 精度の問題だけでなく、一般のファンの個人的な活動をアプリに出すのはプライバシー的にもまずいので、
// 他に何が書いてあっても除外する。抽出処理より前にチェックする。
const PERSONAL_LOGISTICS_PATTERN =
  /【[譲求]】|[譲求][:：)）]|(?:探し|求め)て(?:い?ます|おります|る)|お譲り|チケット譲渡|単番|連番|同行|リクエストして|投票(お願い|してください|よろしく)/u;

export interface NotableFanPost {
  candidate: FanCandidate;
  scheduleEvents: ExtractedEvent[];
}

export interface SelectNotableResult {
  notable: NotableFanPost[];
  /** 実際に課金されたAI呼び出し回数。呼び出し元がまとめて予算カウンタに加算する */
  aiAnalyzed: number;
  /** 引用チェックで使ったX読み取り回数。同じく呼び出し元が加算する */
  xReadsConsumed: number;
}

/**
 * ファン投稿から「予定」だけを拾う。判定は2段階：
 *   1. 無料の正規表現（公式投稿と同じもの）で日付＋予定キーワードが取れるか
 *   2. 取れなければAIに「信頼できる今後の予定の情報か」を判定させる（fan-schedule-llm.ts）
 *
 * 2でしか通らなかったものは、引用ツイートで「嘘」「デマ」と言われていないかも確認する
 * （hasDebunkingQuotes）。1で通ったものは文面に根拠があるので確認しない。
 *
 * ファン投稿はフィードには絶対に出さない（いいね数に関係なく）。カレンダーの材料としてのみ使う。
 */
export async function selectNotableFanPosts(
  candidates: FanCandidate[],
  ai: { enabled: boolean; remaining: number },
  xBudget: XBudgetContext,
): Promise<SelectNotableResult> {
  const notable: NotableFanPost[] = [];
  let aiRemaining = ai.remaining;
  let aiAnalyzed = 0;
  let xReadsConsumed = 0;
  // 1件でも課金されずに失敗したら残りも同じ結果になるので、そこで打ち切る
  let aiWorking = true;

  for (const candidate of candidates) {
    if (PERSONAL_LOGISTICS_PATTERN.test(candidate.text)) continue;

    const freeScheduleEvents = extractScheduleFromText(candidate.text, candidate.postedAt);
    let scheduleEvents = freeScheduleEvents;
    let qualifiedViaAiOnly = false;

    if (scheduleEvents.length === 0 && ai.enabled && aiWorking && aiRemaining > 0) {
      const { events, billed } = await extractScheduleFromFanTextLLM(
        candidate.text,
        candidate.postedAt,
      );
      if (billed) {
        aiRemaining--;
        aiAnalyzed++;
        scheduleEvents = events;
        qualifiedViaAiOnly = events.length > 0;
      } else {
        aiWorking = false;
      }
    }

    if (scheduleEvents.length === 0) continue;

    if (qualifiedViaAiOnly) {
      const { debunked, readsConsumed } = await hasDebunkingQuotes(candidate.externalId, {
        readsUsedThisMonth: xBudget.readsUsedThisMonth + xReadsConsumed,
        monthlyReadBudget: xBudget.monthlyReadBudget,
      });
      xReadsConsumed += readsConsumed;
      if (debunked) continue;
    }

    notable.push({ candidate, scheduleEvents });
  }

  return { notable, aiAnalyzed, xReadsConsumed };
}
