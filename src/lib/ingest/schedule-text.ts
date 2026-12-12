export interface ExtractedEvent {
  name: string;
  date: string; // "YYYY-MM-DD"
  /** 期間（募集期間など）の終了日。date から endDate までの全日がカレンダーに出る */
  endDate?: string;
  /** "HH:MM"。日付のすぐ隣に時刻があった場合だけ入る */
  time?: string;
  /** どのリリースの一部か。同じ名前の予定をまとめて1つのタイムラインとして表示するのに使う */
  releaseName?: string;
}

const SCHEDULE_KEYWORDS = [
  "ライブ",
  "配信",
  "出演",
  "発売",
  "公演",
  "イベント",
  "放送",
  "テレビ",
  "LIVE",
  "リリース",
  "開催",
  "上映",
  "公開",
  "生放送",
  "登壇",
  "お披露目",
  "デビュー",
  "DEBUT",
  "RELEASE",
  "SHOWCASE",
  // コラボ・応募・チケット・会場まわり。実際の告知で同じくらい使われる語
  "コラボ",
  "COLLAB",
  "募集",
  "先行",
  "抽選",
  "受付",
  "締切",
  "締め切り",
  "発表",
  "販売",
  "チケット",
  "特典",
  "会場",
  "開場",
  "開演",
  "対談",
  // アイドル以外のジャンル用（VTuber・アニメ・漫画・俳優・ゲーム・スポーツ）。
  // このアプリは推しの種類を限定しないので、各ジャンルの告知の言い回しが要る
  "舞台挨拶",
  "劇場版",
  "単行本",
  "最終回",
  "放映", // 放送とは別の言い方
  // 学校の行事予定のページ用
  "始業式",
  "終業式",
  "入学式",
  "卒業式",
  "修了式",
  "運動会",
  "体育祭",
  "文化祭",
];

// 学校や役所のページは「令和8年度」の表になっていて、4月〜翌3月が1年分。
// 年のない日付は、この年度の中のどこかとして読む。
// 本文のどこかに「2027年度」とあるだけのページ（球団のチケット案内など）で年を取り違えないよう、題名（最初の行）だけを見る
const FISCAL_YEAR = /令和\s*(\d{1,2})\s*年度|(20\d{2})\s*年度/u;

function fiscalYearStart(text: string): number | null {
  const title = text.trimStart().split("\n", 1)[0];
  const m = FISCAL_YEAR.exec(title);
  if (!m) return null;
  return m[1] ? 2018 + Number(m[1]) : Number(m[2]);
}

// 文章から日付を探す3パターン。上から順に試す
// 終わりの月は省かれることがある（8/10〜14）。「19:00〜21:00」の21や、次の行の「2Days」の2を日と取り違えないよう、
// 終わりの日は同じ行にあって、後ろに : や 時・部・英字が続かないものだけにする
const RANGE = String.raw`(?<m1>\d{1,2})[月/](?<d1>\d{1,2})日?(?:[(（][^)）]{0,4}[)）])?\s*(?:\d{1,2}:\d{2})?\s*[〜～~-][^\S\n]*(?:(?<m2>\d{1,2})[月/])?(?<d2>\d{1,2})(?![\d:：時分部A-Za-z])日?(?:[(（][^)）]{0,4}[)）])?\s*(?:\d{1,2}:\d{2})?`;            // 8/10(月)12:00〜8/14(金)18:00 / 8/10〜14
const WITH_YEAR = String.raw`(?<y>\d{4})[年/.\-](?<fm>\d{1,2})[月/.\-](?<fd>\d{1,2})日?`;         // 2026年8月15日 / 2026/8/15（"." が使えるのはここだけ）
const WITHOUT_YEAR = String.raw`(?<sm>\d{1,2})[月/](?<sd>\d{1,2})日?`;      // 8月15日 / 8/15
const COMBINED = new RegExp(`${RANGE}|${WITH_YEAR}|${WITHOUT_YEAR}`, "gu");

// 日付のすぐ後ろにくっついている時刻。マーカーを「11月2日(月)23:59」まで伸ばすのに使う
// 曜日のかっこ（「11/19（木）20:00」）を挟むことが多いので、それも飛ばす
const WEEKDAY_PAREN = String.raw`(?:\s*[(（][^)）]{1,4}[)）])?`;
const TRAILING_TIME = new RegExp(String.raw`^${WEEKDAY_PAREN}\s*(?:\d{1,2}:\d{2}|\d{1,2}時(?:\d{1,2}分)?)`, "u");

const FULLWIDTH_DIGITS = /[０-９]/g;

/** 全角数字（"２１時" など）を半角に直す。正規表現の \d は半角しか拾わないため */
function normalizeDigits(text: string): string {
  return text.replace(FULLWIDTH_DIGITS, (c) => String(c.charCodeAt(0) - 0xff10));
}

/** 表示用。文章のどこが日付かを返す。読み取った場所にマーカーを引くのに使う。
 * 全角→半角の変換は1文字ずつなので、位置は元の文章のままで通じる */
export function findDateSpans(text: string): { start: number; end: number }[] {
  const normalized = normalizeDigits(text);
  const spans: { start: number; end: number }[] = [];
  for (const match of normalized.matchAll(COMBINED)) {
    const start = match.index;
    let end = start + match[0].length;
    const time = TRAILING_TIME.exec(normalized.slice(end));
    if (time) end += time[0].length;
    spans.push({ start, end });
  }
  return spans;
}

/** 空行を潰す。HTMLからタグを剥がすと空行だらけになるので、その対策 */
function collapseBlankLines(text: string): string {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
}

// 公式サイトによくあるカレンダー表示の形（"14 / Fri / LIVE/EVENT / KCON LA 2026" のような並び）。
// この形専用で、HTMLカレンダー全般に対応しているわけではない
const MONTH_YEAR_HEADER = /(\d{1,2})\n(\d{4})\n\s*PREV MONTH/i;
const CALENDAR_DAY_ENTRY =
  /(\d{1,2})\n(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\n(?:([A-Z][A-Z /]{1,20})\n)?([^\n]{2,80})/g;

// 日付の直後にある時刻を拾う（"8/10の21時から" "8/15 19:00〜" など）
const TIME_NEAR = new RegExp(
  String.raw`^${WEEKDAY_PAREN}[のは、\s]{0,3}(\d{1,2})時(?:(\d{1,2})分)?|^${WEEKDAY_PAREN}\s{0,3}(\d{1,2}):(\d{2})`,
  "u",
);

// 曲名・作品名は「」『』で囲まれることが多い。AIを使わずにリリース名を拾える手がかり
const RELEASE_TITLE = /[「『]([^」』]{1,40})[」』]/u;

// 公式サイトに実際に出てくるタイムゾーン表記（"KCON LA 2026（UTC-8）" など）だけ対応。
// CST や IST は複数の地域を指すので、推測せず未対応のままにしている
const JST_OFFSET_HOURS = 9;
const NAMED_ZONE_OFFSETS: Record<string, number> = { KST: 9, JST: 9, PST: -8, PDT: -7, EST: -5, EDT: -4 };
const TIMEZONE_ANNOTATION = /[(（](?:UTC|GMT)\s*([+-]\d{1,2})[)）]|\b(KST|JST|PST|PDT|EST|EDT)\b/u;

function timezoneOffsetHours(text: string): number | null {
  const m = TIMEZONE_ANNOTATION.exec(text);
  if (!m) return null;
  return m[1] ? Number(m[1]) : (NAMED_ZONE_OFFSETS[m[2]] ?? null);
}

/**
 * 現地の日付を日本時間の日付に直す。
 * 時刻が書かれていない（サイトには日付しか無い）ので厳密には計算できないが、
 * 日本より4時間以上遅い地域なら、現地の何時であっても日本では翌日になる。だから1日ずらす。
 * 差が3時間以内（韓国など）は方向が決まらないのでそのまま。
 */
function jstShiftedDate(iso: string, offsetHours: number): string {
  if (offsetHours > JST_OFFSET_HOURS - 4) return iso;
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** タイムゾーン表記があれば日本時間に直す。直した時は「※日本時間では8/15」を付けて、
 * 元の現地表記を黙って上書きしたように見えないようにする */
function toJstCalendarDate(iso: string, context: string): { date: string; suffix: string } {
  const offsetHours = timezoneOffsetHours(context);
  if (offsetHours === null) return { date: iso, suffix: "" };
  const jstIso = jstShiftedDate(iso, offsetHours);
  if (jstIso === iso) return { date: iso, suffix: "" };
  const [, m, d] = jstIso.split("-");
  return { date: jstIso, suffix: ` ※日本時間では${Number(m)}/${Number(d)}` };
}

/** YouTubeの配信予定時刻のような「正確な時刻」を日本時間の日付＋時刻に直す。
 * 上の jstShiftedDate と違い、時刻まで分かっているので正確に計算できる */
export function utcInstantToJst(iso: string): { date: string; time: string } | null {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  const shifted = new Date(t.getTime() + JST_OFFSET_HOURS * 3_600_000).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function rollYearIfPast(iso: string, postedDate: Date, year: number, month: number, day: number): string {
  if (new Date(iso).getTime() < postedDate.getTime() - 2 * 86_400_000) {
    return toIsoDate(year + 1, month, day) ?? iso;
  }
  return iso;
}

// サイトのヘッダーやカテゴリ絞り込みメニューの文字列。予定名として意味を持たない。
// 実例：befirst.tokyo のトップは記事一覧＋絞り込みメニューで、"Live" "Music" といった
// カテゴリ名と記事の掲載日を拾って「8/8 Live」のような中身の無い予定が量産されていた
const BOILERPLATE_LABEL = /Official Website|LANG\s*[:：]|Japanese\s+English|Privacy|Copyright|All Rights/iu;
const CATEGORY_ONLY_LABEL =
  /^(All|News|Media|Live|Music|Movie|Video|TV|Radio|Buy|Goods|Merchandise|Schedule|Streaming(\s*\/\s*Download)?|Download|Discography|DVD(\s*\/\s*Blu-?ray)?|Blu-?ray|Contact|More|Menu|Top|Home)$/iu;

// 「五百城茉央が」のように助詞で終わるものは文の途中を切り取っただけで、予定名にならない
const DANGLING_PARTICLE = /(が|は|を|に|へ|と|で|の|も|や)$/u;

// 投稿から拾った名前にも最低限の線引きが要る。実データで「本日」「期間」だけの予定や、
// 短縮URLがそのまま名前になった予定がカレンダーに並び、何の予定か分からなくなっていた
const MEANINGLESS_NAME = /^(本日|今日|明日|期間|開催|予定|お知らせ|詳細|こちら)$/u;
const URL_ONLY = /^https?:\/\/\S*$/u;

/** どの経路から拾った名前でも、これに引っかかるものは予定として出さない */
function isUsableName(name: string): boolean {
  const n = name.trim();
  if (n.length < 2) return false;
  if (URL_ONLY.test(n)) return false;
  if (MEANINGLESS_NAME.test(n)) return false;
  return true;
}

/** ページから拾った予定名として使えるか。使えないものは「予定」として出さない方がマシ */
function isUsablePageLabel(name: string): boolean {
  const n = name.trim();
  if (n.length < 3) return false;
  if (BOILERPLATE_LABEL.test(n)) return false;
  if (CATEGORY_ONLY_LABEL.test(n)) return false;
  if (DANGLING_PARTICLE.test(n)) return false;
  // 「26/08/18」「4月14日(火)～16日(木」のように日付そのものが名前になっているものは中身が無い
  if (/^[\d\s./\-年月日曜()（）〜～~・,、月火水木金土日祝]+$/u.test(n)) return false;
  return true;
}

// 予定名として使えない行を弾く。
// 「募集期間」だけだと"何の"募集か分からないし、「可能なら、」のような文の途中も名前にならない
const GENERIC_LABEL_ONLY =
  /^(募集期間|受付期間|開催期間|応募期間|締切|締め切り|開催日|実施期間|受付|募集)$/u;
const TRAILING_FRAGMENT = /[、,]$/u;
const NOT_A_LABEL_LINE = /^(?:(?:令和|平成)\s*\d{1,2}\s*年|20\d{2}\s*年|[(（][^)）]{1,4}[)）])$/u;

/** 日付の直前の行を予定名として使う（"DEBUT SINGLE" など）。
 * ただし「募集期間」のような単体では意味をなさない語だった場合は、
 * 投稿の1行目（＝だいたい見出し）と繋げて「2026 KO1KEYZ 1ST FAN MEETING 募集期間」にする */
function precedingLineLabel(text: string, index: number, firstLine: string): string | null {
  const before = text.slice(0, index);
  const lines = before.split("\n").map((l) => l.trim()).filter(Boolean);
  // 表では日付のマスの上に「令和9年」や「（木曜日）」だけの行が入るので、それは飛ばして見出しを探す
  while (lines.length > 1 && NOT_A_LABEL_LINE.test(lines[lines.length - 1])) lines.pop();
  const last = lines[lines.length - 1];
  if (!last || last.length < 2 || last.length > 40) return null;
  if (TRAILING_FRAGMENT.test(last)) return null;
  const cleaned = last
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[^\p{L}\p{N}]+$/u, "")
    .trim();
  if (!cleaned) return null;
  if (GENERIC_LABEL_ONLY.test(cleaned)) {
    return firstLine.length >= 2 && firstLine !== cleaned ? `${firstLine} ${cleaned}` : null;
  }
  return cleaned;
}

/**
 * 投稿やサイトの本文から予定を取り出す。AIを使わない無料の処理。
 * 予定キーワードが1つも無い文章は対象外（ただの数字を日付と誤認しないため）。
 * 日付は1つずつ独立に見るので、告知がたくさん並んだページからは複数の予定が取れる。
 *
 * 予定名の付け方は当て推量なので、変わった書き方のページだと雑な名前になることがある。
 * AI無しではここが限界。
 */
export interface ExtractOptions {
  /** 公式サイトのページ全体を読む時に立てる。投稿と違い、ページ上の過去の日付は
   * 記事の掲載日であって「予定」ではないので落とす。名前も厳しく検査する */
  pageMode?: boolean;
}

export function extractScheduleFromText(
  rawText: string | null,
  postedAt: string,
  options: ExtractOptions = {},
): ExtractedEvent[] {
  const { pageMode = false } = options;
  if (!rawText || !SCHEDULE_KEYWORDS.some((k) => rawText.includes(k))) return [];

  // 以降の位置計算は全部この text に対して行うので、ここで正規化を済ませておく
  const text = collapseBlankLines(normalizeDigits(rawText));

  // 改行はスペースに置き換える。UIは1行表示なので、改行が入ると途中で切れて見える
  const fallbackName = text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s*\n\s*/g, " ")
    .trim()
    .slice(0, 60);
  if (!fallbackName) return [];

  const todayKey = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10); // 日本時間の今日
  const postedDate = new Date(postedAt);
  const postedYear = postedDate.getFullYear();
  const fiscalStart = pageMode ? fiscalYearStart(text) : null;
  const yearOf = (month: number) => (fiscalStart === null ? postedYear : month >= 4 ? fiscalStart : fiscalStart + 1);
  const events: ExtractedEvent[] = [];
  const seen = new Set<string>(); // dedupe identical date(+range) hits within the same text
  // ページ全体では使わない。長いページのどこかにある「」1つで、無関係な予定まで
  // 同じリリースの一部として束ねられてしまうため（1年前の記事まで並ぶ原因だった）
  const releaseName = pageMode ? undefined : RELEASE_TITLE.exec(text)?.[1]?.trim() || undefined;
  const firstLine = text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";

  for (const m of text.matchAll(COMBINED)) {
    const g = m.groups!;
    // ページでは fallbackName（本文の先頭60文字）を使わない。長いページでそれをやると
    // 必ずナビゲーションメニューが名前になる（「乃木坂46公式サイト ニュース …」）。
    // 見出しが取れないなら、その予定は出さない方がマシ
    const label = precedingLineLabel(text, m.index, firstLine);
    if (pageMode && !label) continue;
    const name = label ?? fallbackName;
    let entry: ExtractedEvent | null = null;

    if (g.m1) {
      // 期間。年が書かれていないので投稿年とみなす
      const startMonth = Number(g.m1);
      // 月を省いて日が戻るのは翌月（8/30〜2）。終わりの月が小さいのは年をまたいでいる（12/30〜1/3）
      let endMonth = g.m2 ? Number(g.m2) : startMonth;
      if (!g.m2 && Number(g.d2) < Number(g.d1)) endMonth = startMonth === 12 ? 1 : startMonth + 1;
      const startYear = yearOf(startMonth);
      const endYear = fiscalStart !== null ? yearOf(endMonth) : endMonth < startMonth ? postedYear + 1 : postedYear;
      const startIso = toIsoDate(startYear, startMonth, Number(g.d1));
      const endIso = toIsoDate(endYear, endMonth, Number(g.d2));
      if (startIso && endIso) entry = { name, date: startIso, endDate: endIso };
    } else if (g.y) {
      const iso = toIsoDate(Number(g.y), Number(g.fm), Number(g.fd));
      if (iso) entry = { name, date: iso };
    } else if (g.sm) {
      const month = Number(g.sm);
      const iso = toIsoDate(yearOf(month), month, Number(g.sd));
      if (iso) {
        entry = { name, date: fiscalStart === null ? rollYearIfPast(iso, postedDate, postedYear, month, Number(g.sd)) : iso };
      }
    }

    if (!entry) continue;

    // 時刻を付けるのは単日の予定だけ。期間の "12:00〜18:00" は期間側で扱っている
    if (!entry.endDate) {
      const rest = text.slice(m.index + m[0].length, m.index + m[0].length + 15);
      const timeMatch = TIME_NEAR.exec(rest);
      if (timeMatch) {
        const hour = timeMatch[1] ?? timeMatch[3];
        const minute = timeMatch[2] ?? timeMatch[4] ?? "00";
        entry.time = `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
      }
    }

    // タイムゾーン表記は日付の前後どちらにも来るので、日付の周辺だけを見る
    const zoneContext = text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 60);
    const startShift = toJstCalendarDate(entry.date, zoneContext);
    entry.date = startShift.date;
    if (entry.endDate) entry.endDate = toJstCalendarDate(entry.endDate, zoneContext).date;
    if (startShift.suffix) entry.name = `${entry.name}${startShift.suffix}`;

    if (releaseName) entry.releaseName = releaseName;

    if (!isUsableName(entry.name)) continue;

    if (pageMode) {
      const last = entry.endDate ?? entry.date;
      if (last < todayKey) continue;
      if (!isUsablePageLabel(entry.name)) continue;
    }

    const key = `${entry.date}|${entry.endDate ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    events.push(entry);
  }

  // カレンダー表示のページ用。何年何月のカレンダーか分かって初めて日付を確定できる
  const monthYear = MONTH_YEAR_HEADER.exec(text);
  if (monthYear) {
    const month = Number(monthYear[1]);
    const year = Number(monthYear[2]);
    for (const m of text.matchAll(CALENDAR_DAY_ENTRY)) {
      const [, day, , category, title] = m;
      const localIso = toIsoDate(year, month, Number(day));
      if (!localIso) continue;
      const shift = toJstCalendarDate(localIso, title);
      const key = `${shift.date}|`;
      if (seen.has(key)) continue;
      seen.add(key);
      const name = `${title.trim()}${shift.suffix}`;
      events.push({ name: category ? `${category.trim()} ${name}` : name, date: shift.date });
    }
  }

  return events;
}
