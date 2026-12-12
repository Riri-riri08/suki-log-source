const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-haiku-4-5-20251001";

export interface ExtractedEvent {
  name: string;
  date: string; // "YYYY-MM-DD"
  /** 画像がリリース準備の日程表だった場合の、そのリリース名 */
  releaseName?: string;
}

export interface VisionResult {
  events: ExtractedEvent[];
  /** 実際に課金された時だけ true。理由は schedule-text-llm.ts 参照 */
  billed: boolean;
}

/**
 * 投稿の画像から予定を読み取る。本文なしで日程表の画像だけ、という告知への対策。
 * エラー時は何も返さない。画像が読めなくても投稿自体の取り込みは止めない。
 */
export async function extractScheduleFromImage(
  imageUrl: string,
  postedAt: string,
): Promise<VisionResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { events: [], billed: false };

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
            content: [
              { type: "image", source: { type: "url", url: imageUrl } },
              {
                type: "text",
                text: `この画像はSNSに投稿された画像です（投稿日: ${postedAt}）。画像がライブ・配信・発売日などのスケジュール告知（予定表・カレンダー形式の画像を含む）であれば、含まれる予定を全て抽出してください。年が画像に書かれていなければ投稿日を基準に妥当な年を推測してください。

もし画像が1つのリリース（シングル・アルバムなど）に向けた複数ステップの発売準備スケジュール（コンセプトフォト、トラックリスト、MVティザー、発売日など）を示している場合は、それら全てのイベントに共通する release フィールドにリリース名を入れてください（分からなければ省略可）。

スケジュール告知でない場合（通常の写真、コンサート写真、グッズ写真など）は空配列を返してください。

以下のJSON形式のみで回答してください。他の文章は一切含めないでください：
{"events":[{"name":"予定の名前","date":"YYYY-MM-DD","release":"リリース名（分かれば、省略可）"}]}`,
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) return { events: [], billed: false };

    const data = await res.json();
    const text = data.content?.[0]?.text;
    if (typeof text !== "string") return { events: [], billed: true };

    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return { events: [], billed: true };

    const parsed = JSON.parse(match[0]);
    const events = Array.isArray(parsed.events) ? parsed.events : [];

    return {
      billed: true,
      events: events
        .map((e: { name?: unknown; date?: unknown; release?: unknown }) => {
          const releaseName = typeof e.release === "string" ? e.release.trim() : "";
          return {
            name: String(e.name ?? "").trim(),
            date: String(e.date ?? ""),
            ...(releaseName ? { releaseName } : {}),
          };
        })
        .filter((e: ExtractedEvent) => e.name && /^\d{4}-\d{2}-\d{2}$/.test(e.date)),
    };
  } catch {
    return { events: [], billed: false };
  }
}
