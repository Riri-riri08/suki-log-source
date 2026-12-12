import { parseDayKey } from "@/lib/calendar";
import { findDateSpans } from "@/lib/ingest/schedule-text";
import { PLATFORM_SHORT_NAME } from "@/lib/platforms";
import type { OshiEvent, OshiPost } from "@/lib/oshi";

const WEEKDAY = ["日", "月", "火", "水", "木", "金", "土"];

/** 見逃すと取り返しがつかない予定。DBに印が無いので名前から判定する */
const DEADLINE_WORDS = /締切|〆切|締め切り|応募|抽選|受付|期限|申込|申し込み/u;

export function isDeadline(name: string): boolean {
  return DEADLINE_WORDS.test(name);
}

/** 「配信」「締切」など、予定の種類。長い予定名を読む前に何の予定か分かるようにする。
 * 上から順に見るので、締切やチケットのように見落とすと困るものを先に置いている */
const KIND_WORDS: [RegExp, string][] = [
  [DEADLINE_WORDS, "締切"],
  [/当落|結果発表|発表/u, "発表"],
  [/チケット|一般発売|先行販売/u, "チケット"],
  [/配信|生放送|放送|枠/u, "配信"],
  [/ライブ|LIVE|公演|ツアー|コンサート|フェス/iu, "ライブ"],
  [/試合|vs|対戦/iu, "試合"],
  [/発売|リリース|RELEASE/iu, "発売"],
  [/公開|MV|PV|予告/iu, "公開"],
  [/誕生日|生誕|記念/u, "記念日"],
  [/イベント|EVENT|握手|お渡し|MEETING/iu, "イベント"],
];

export function eventKind(name: string): string | null {
  for (const [pattern, label] of KIND_WORDS) {
    if (pattern.test(name)) return label;
  }
  return null;
}

/** 日付と時刻をひとつのDateにする。時刻が無い予定はその日の0時扱い */
export function eventAt(eventDate: string, eventTime: string | null): Date {
  const date = parseDayKey(eventDate);
  if (!eventTime) return date;
  const [hour, minute] = eventTime.split(":").map(Number);
  date.setHours(hour, minute ?? 0, 0, 0);
  return date;
}

/** "09:00" → "9:00"、時刻が無ければ "終日" */
export function timeLabel(eventTime: string | null): string {
  if (!eventTime) return "終日";
  return eventTime.slice(0, 5).replace(/^0(\d)/, "$1");
}

/** "10月31日(土)" */
export function dayLabel(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日(${WEEKDAY[date.getDay()]})`;
}

/** "11/2(月)" */
export function shortDate(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}(${WEEKDAY[date.getDay()]})`;
}

export function weekdayLabel(date: Date): string {
  return WEEKDAY[date.getDay()];
}

/** 今日からの距離を言葉にする。3日以上先は日付をそのまま見せた方が分かりやすい */
export function relativeDay(date: Date, today: Date): string | null {
  const days = Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86_400_000,
  );
  if (days === 0) return "今日";
  if (days === 1) return "明日";
  if (days === 2) return "あさって";
  if (days === -1) return "昨日";
  return null;
}

/** カウントダウンを「2時間 46分」「3日 5時間」の2つに割る */
export function countdown(at: Date, now: Date): { value: string; unit: string }[] {
  const minutes = Math.floor((at.getTime() - now.getTime()) / 60_000);
  if (minutes < 60 * 24) {
    return [
      { value: String(Math.floor(minutes / 60)), unit: "時間" },
      { value: String(minutes % 60).padStart(2, "0"), unit: "分" },
    ];
  }
  return [
    { value: String(Math.floor(minutes / 1440)), unit: "日" },
    { value: String(Math.floor((minutes % 1440) / 60)), unit: "時間" },
  ];
}

/** 一覧の行に出す短い残り時間 */
export function shortCountdown(at: Date, now: Date): string {
  const minutes = Math.floor((at.getTime() - now.getTime()) / 60_000);
  if (minutes < 0) return "終了";
  if (minutes < 60 * 24) return `あと${Math.floor(minutes / 60)}時間`;
  return `あと${Math.floor(minutes / 1440)}日`;
}

/** 推しの丸に入れる1文字。英字は大文字、日本語はそのまま先頭1文字 */
export function initial(name: string): string {
  const first = [...name.trim()][0] ?? "?";
  return /[a-z]/i.test(first) ? first.toUpperCase() : first;
}

/** 投稿本文を「日付の部分」と「それ以外」に切り分ける。日付にマーカーを引くために使う */
export function splitByDates(text: string): { text: string; isDate: boolean }[] {
  const spans = findDateSpans(text);
  if (spans.length === 0) return [{ text, isDate: false }];

  const parts: { text: string; isDate: boolean }[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue; // 範囲が重なったものは後ろを捨てる
    if (span.start > cursor) parts.push({ text: text.slice(cursor, span.start), isDate: false });
    parts.push({ text: text.slice(span.start, span.end), isDate: true });
    cursor = span.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), isDate: false });
  return parts;
}

/** "5時間前"。投稿の新しさは絶対時刻より距離の方が分かりやすい */
export function timeAgo(at: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return "たった今";
  if (minutes < 60) return `${minutes}分前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}時間前`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "昨日";
  return `${days}日前`;
}

/** 予定がどこから来たかの一言。ファンの投稿は中身を出さない約束なので、
 * プラットフォーム名ではなく「ファンの投稿」とだけ書く */
export function sourceLabel(event: OshiEvent, post: OshiPost | undefined): string {
  if (event.source === "manual") return "自分で追加";
  if (event.source === "fan_post") return "ファンの投稿から自動で追加";
  if (post) return `${PLATFORM_SHORT_NAME[post.platform]}から自動で追加`;
  if (event.source === "official_post") return "公式の投稿から自動で追加";
  return "投稿から自動で追加";
}
