import type { ExtractedEvent } from "./schedule-text";
import type { TextLLMResult } from "./schedule-text-llm";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-haiku-4-5-20251001";

/**
 * schedule-text-llm.ts のファン投稿版。
 * ファンが現地から実際の情報を伝えていることもあり、公式が投稿しない情報が拾えることがある。
 * ただし公式と違って自動的に信用はできないので、「憶測・噂・願望は除外」という
 * 信憑性の判断をプロンプト自体に組み込んでいる（別途スコアを付ける方式は以前やめた）。
 *
 * 無料の正規表現で取れなかった時だけ呼ぶ。billed の意味は schedule-text-llm.ts 参照。
 */
export async function extractScheduleFromFanTextLLM(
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
            content: `以下は、SNS上の一般ユーザー（公式アカウントではない）の投稿です（投稿日: ${postedAt}）。対象はアイドル・VTuber・アニメ/漫画・俳優・ゲーム・スポーツチームなど様々です。ライブ・配信・コラボ・募集・チケット・発売・イベント・舞台挨拶・劇場版・最終回など、ジャンルを問わず日付が関わる**今後の予定**が含まれているか判断してください。

重要な条件（すべて満たす場合のみ抽出）：
1. 投稿者が実際に見聞きした・参加した・現地から報告している・公式から聞いた情報を伝えている、と読み取れる信憑性の高い内容であること。単なる憶測・願望・噂・冗談・「〜だといいな」のような期待は対象外。
2. 投稿日（${postedAt}）より**後**に起きる予定であること。「〜だった」「〜に参加してきた」のような、すでに終わったことの報告・感想は対象外（過去の日付が本文にあっても、それは実施済みイベントの振り返りであり抽出しない）。
3. 投稿者自身の個人的な事情（チケットの譲渡・交換・売買、連番/単番などの同行者探し、個人の参加予定や行動計画）ではなく、対象（アーティスト・作品・チームなど）についての客観的な情報であること。個人のプライバシーに関わる内容は、たとえ日付が含まれていても対象外。

少しでも不確か、またはいずれかの条件を満たさない場合は空配列を返してください。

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
    return { events: [], billed: false };
  }
}
