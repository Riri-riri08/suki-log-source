import type { ExtractedEvent } from "./schedule-text";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-haiku-4-5-20251001";

export interface TextLLMResult {
  events: ExtractedEvent[];
  /** 実際に課金された時だけ true。残高切れやキー不正で拒否された分は課金されていないので、
   * 予算を消費したことにしてはいけない。
   * （実際にやらかした：残高0の状態で呼び出し続けた結果、何もしていないのに月の上限に達した） */
  billed: boolean;
}

/**
 * 無料の正規表現で何も取れなかった時の予備手段。
 * 決まったキーワードだけでは全ての言い回しには対応できないので、AIにキーワード無しで本文を読ませる。
 * 正規表現で取れた投稿には使わないので、お金を使うのは本当に必要な場面だけ。
 * エラー時は何も返さない（billed も false）。
 */
export async function extractScheduleFromTextLLM(
  text: string | null,
  postedAt: string,
): Promise<TextLLMResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || !text?.trim()) return { events: [], billed: false };

  try {
    const res = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 500,
        messages: [
          {
            role: "user",
            content: `以下はSNSに投稿されたテキストです（投稿日: ${postedAt}）。対象はアイドル・VTuber・アニメ/漫画・俳優・ゲーム・スポーツチームなど様々です。ライブ・配信・コラボ・募集・チケット・発売・イベント・舞台挨拶・劇場版・最終回・単行本発売など、ジャンルを問わず日付が関わる**今後の予定**の告知が含まれていれば全て抽出してください。決まったキーワードに縛られず、文脈から予定だと判断できるものは拾ってください。年が書かれていなければ投稿日を基準に妥当な年を推測してください。

重要：投稿日（${postedAt}）より**後**に起きる予定のみ対象です。「〜開催しました」「〜ありがとうございました」のような、すでに終わったイベントの報告・お礼は対象外です（本文に過去の日付があっても、それは実施済みイベントの振り返りであり抽出しないでください）。

今後の予定の告知が含まれていなければ空配列を返してください。

投稿テキスト:
"""
${text}
"""

以下のJSON形式のみで回答してください。他の文章は一切含めないでください：
{"events":[{"name":"予定の名前","date":"YYYY-MM-DD","endDate":"YYYY-MM-DD（期間の場合のみ、省略可）","time":"HH:MM（時刻がわかれば、省略可）","release":"リリース名（分かれば、省略可）"}]}`,
          },
        ],
      }),
    });

    // 残高切れ・キー不正などで拒否された場合は課金されていないので、予算を消費しない
    if (!res.ok) return { events: [], billed: false };

    const data = await res.json();
    const responseText = data.content?.[0]?.text;
    if (typeof responseText !== "string") return { events: [], billed: true };

    const match = responseText.match(/\{[\s\S]*\}/);
    if (!match) return { events: [], billed: true };

    const parsed = JSON.parse(match[0]);
    const events = Array.isArray(parsed.events) ? parsed.events : [];

    return {
      billed: true,
      events: events
        .map(
          (e: {
            name?: unknown;
            date?: unknown;
            endDate?: unknown;
            time?: unknown;
            release?: unknown;
          }) => ({
            name: String(e.name ?? "").trim(),
            date: String(e.date ?? ""),
            ...(typeof e.endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.endDate)
              ? { endDate: e.endDate }
              : {}),
            ...(typeof e.time === "string" && /^\d{1,2}:\d{2}$/.test(e.time)
              ? { time: e.time }
              : {}),
            ...(typeof e.release === "string" && e.release.trim()
              ? { releaseName: e.release.trim() }
              : {}),
          }),
        )
        .filter((e: ExtractedEvent) => e.name && /^\d{4}-\d{2}-\d{2}$/.test(e.date)),
    };
  } catch {
    // 通信自体が失敗した場合も課金されていない
    return { events: [], billed: false };
  }
}
