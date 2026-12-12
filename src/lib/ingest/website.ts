const USER_AGENT = "Suki-log/1.0 (Tech Koshien 2026 student project)";
const ROBOTS_TOKEN = "suki-log";

type RobotsRule = { allow: boolean; pattern: RegExp; length: number };
// サイトごとに1回だけ読む。サーバーが動いている間は覚えておく
const robotsCache = new Map<string, Promise<RobotsRule[]>>();

function toRule(allow: boolean, path: string): RobotsRule {
  // robots.txt の * は「何文字でも」、末尾の $ は「ここで終わり」
  const escaped = path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const anchored = escaped.endsWith("\\$") ? escaped.slice(0, -2) + "$" : escaped;
  return { allow, pattern: new RegExp("^" + anchored), length: path.length };
}

/** robots.txt から、このアプリ（無ければ全員向け）の決まりを取り出す */
function parseRobots(text: string): RobotsRule[] {
  const groups: { agents: string[]; rules: RobotsRule[] }[] = [];
  let current: { agents: string[]; rules: RobotsRule[] } | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      lastWasAgent = false;
      // 「Disallow:」だけの行は「全部どうぞ」の意味
      if (value) current.rules.push(toRule(key === "allow", value));
    } else {
      lastWasAgent = false;
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && ROBOTS_TOKEN.includes(a)));
  const chosen = mine.length > 0 ? mine : groups.filter((g) => g.agents.includes("*"));
  return chosen.flatMap((g) => g.rules);
}

async function loadRobots(origin: string): Promise<RobotsRule[]> {
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(4000),
    });
    // robots.txt が無いサイトは、制限なしとして扱うのが決まり
    if (!res.ok) return [];
    return parseRobots(await res.text());
  } catch {
    return [];
  }
}

/** robots.txt で読むのを断られているページは読まない。一番長く一致した決まりに従い、同じ長さなら許可を優先する */
export async function isAllowedByRobots(url: string): Promise<boolean> {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  if (!robotsCache.has(target.origin)) robotsCache.set(target.origin, loadRobots(target.origin));
  const rules = await robotsCache.get(target.origin)!;
  const path = target.pathname + target.search;
  let best: RobotsRule | null = null;
  for (const rule of rules) {
    if (!rule.pattern.test(path)) continue;
    if (!best || rule.length > best.length || (rule.length === best.length && rule.allow)) best = rule;
  }
  return best ? best.allow : true;
}

/** HTML からタグを剥がして本文だけにする */
// 壊れた番号（範囲外）で全体が読めなくならないよう、その文字だけ捨てる
function fromCodePoint(n: number): string {
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
}

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "\n")
    // WordPress などは日本語を「&#12373;」「&#x3055;」のように番号で書くので、文字に戻す
    .replace(/&#(\d+);/g, (_, n) => fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

// 登録された公式サイトのHTMLを取って、タグを剥がして本文だけ返す。
// JSで後から描画されるページは取れない（生HTMLに無いため）。無料で済ませるための割り切り。
export async function fetchWebsitePageText(url: string): Promise<string | null> {
  try {
    if (!(await isAllowedByRobots(url))) return null;
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) return null;

    return htmlToText(await res.text());
  } catch {
    return null;
  }
}

// 公式サイトのトップページは「お知らせ一覧＋メニュー」であることが多く、予定表ではない。
// 一方 /schedule/ のような専用ページには会場や時刻まで入った本物の日程が並ぶ
// （実測：ko1keyz.com のトップは0件、/schedule/list/ は6件で内容も正確）。
// よくある置き場所を順に試して、一番多く予定が取れたURLを採用する。
// どれも無料の取得なので費用はかからない。
const SCHEDULE_PATHS = [
  "/schedule/list/",
  "/schedule/",
  "/schedule",
  "/live/",
  "/event/",
  "/news/",
  "",
];

/** 予定が一番多く取れるページを探して、そのURLを返す。見つからなければ元のURLのまま */
export async function resolveScheduleUrl(baseUrl: string): Promise<string> {
  const { extractScheduleFromText } = await import("./schedule-text");
  let best = baseUrl;
  let bestCount = -1;
  const origin = baseUrl.replace(/\/+$/, "");
  for (const path of SCHEDULE_PATHS) {
    const url = path ? `${origin}${path}` : origin;
    const text = await fetchWebsitePageText(url);
    if (!text) continue;
    const count = extractScheduleFromText(text, new Date().toISOString(), { pageMode: true }).length;
    if (count > bestCount) {
      bestCount = count;
      best = url;
    }
    if (bestCount >= 5) break; // 十分取れたらそれ以上探さない
  }
  return best;
}
