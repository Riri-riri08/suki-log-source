import type { ExtractedEvent } from "./schedule-text";
import type { TextLLMResult } from "./schedule-text-llm";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-haiku-4-5-20251001";
// サイトの本文はメニューやフッター込みで数万文字になることもある。
// 予定表そのものはそんなに長くないので、上限を切って1回あたりの費用を抑える
const MAX_INPUT_CHARS = 6000;

/**
 * 公式サイトを正規表現で読めなかった時の予備手段。
 * サイトは投稿と違ってページ全体（カレンダー・表・文章・メニュー）で、
 * レイアウトの種類が多すぎて正規表現では網羅できない。
 * タイムゾーンの変換もAI側に任せる（無料の処理は決まった表記しか認識できないため）。
 * 予算・billed の扱いは他のAI呼び出しと共通。
 */
export async function extractScheduleFromWebsiteLLM(text: string): Promise<TextLLMResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || !text.trim()) return { events: [], billed: false };

  const trimmed = text.slice(0, MAX_INPUT_CHARS);
  const today = new Date().toISOString().slice(0, 10);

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
        max_tokens: 800,
        messages: [
          {
            role: "user",
            content: `以下は、アイドル・VTuber・アニメ/漫画・俳優・ゲーム・スポーツチームなど様々な対象の「公式サイトのスケジュール/ニュースページ」から抽出したテキストです。ナビゲーションメニューやフッターなど無関係な文字列が混ざっている場合があります。今日の日付は${today}です。

このページに含まれる、今後の予定（ライブ・配信・コラボ・募集・チケット・発売・イベント・舞台挨拶・劇場版・最終回・単行本発売など、ジャンルを問わず日付が関わるもの）をすべて抽出してください。今日より前の日付の、すでに終わった予定は対象外です。無関係なナビゲーション文字列やメニュー項目は無視してください。

ページ上の日付が日本時間でないことが明記されている場合（例："(UTC-8)"のような表記がある場合）は、日本時間に変換した日付を返し、名前にその旨を一言添えてください。

該当する予定がなければ空配列を返してください。

ページテキスト:
"""
${trimmed}
"""

以下のJSON形式のみで回答してください。他の文章は一切含めないでください：
{"events":[{"name":"予定の名前","date":"YYYY-MM-DD","endDate":"YYYY-MM-DD（期間の場合のみ、省略可）","time":"HH:MM（時刻がわかれば、省略可）"}]}`,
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
        .map((e: { name?: unknown; date?: unknown; endDate?: unknown; time?: unknown }) => ({
          name: String(e.name ?? "").trim(),
          date: String(e.date ?? ""),
          ...(typeof e.endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.endDate)
            ? { endDate: e.endDate }
            : {}),
          ...(typeof e.time === "string" && /^\d{1,2}:\d{2}$/.test(e.time) ? { time: e.time } : {}),
        }))
        .filter((e: ExtractedEvent) => e.name && /^\d{4}-\d{2}-\d{2}$/.test(e.date)),
    };
  } catch {
    // 通信自体が失敗した場合も課金されていない
    return { events: [], billed: false };
  }
}
