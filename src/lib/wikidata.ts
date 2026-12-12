export interface MilestoneDate {
  /** その日付が何を指すか（"結成日" "生年月日" など） */
  label: string;
  /** "YYYY-MM-DD"。日付まで分かっている場合のみ入る */
  date: string;
}

export interface MilestoneCandidate {
  id: string;
  label: string;
  description: string | null;
  /** 見つかった日付すべて。グループなら結成日とメンバーの誕生日が別々に出ることもある */
  dates: MilestoneDate[];
}

// Wikimediaは自動アクセスに名乗ることを求めている。APIキーは不要
const USER_AGENT = "Suki-log/1.0 (Tech Koshien 2026 student project)";

// どれが入っているかは対象による（人物なら誕生日、グループなら結成日、アニメなら放送開始日）ので
// それぞれ独立に確認する。対象の種類で処理を分けなくても、この4つを見れば足りる
const DATE_PROPERTIES: { property: string; label: string }[] = [
  { property: "P571", label: "結成日" }, // グループ・会社の設立
  { property: "P569", label: "生年月日" }, // 人物
  { property: "P577", label: "公開日" }, // 作品・楽曲・ゲームの発売
  { property: "P580", label: "開始日" }, // 放送・連載の開始
];

interface WikidataSearchResult {
  id: string;
  label: string;
  description?: string;
}

function extractDayPrecisionDate(claim: unknown): string | null {
  const timeValue = (claim as { mainsnak?: { datavalue?: { value?: { time?: string; precision?: number } } } })
    ?.mainsnak?.datavalue?.value;
  // precision 11 は「日付まで確定」の意味。年や月までしか無いものは日を推測できないので使わない
  if (timeValue?.precision !== 11 || typeof timeValue.time !== "string") return null;
  const match = /^\+(\d+)-(\d{2})-(\d{2})T/.exec(timeValue.time);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

export async function searchWikidataMilestoneCandidates(
  query: string,
): Promise<MilestoneCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const searchUrl = new URL("https://www.wikidata.org/w/api.php");
  searchUrl.searchParams.set("action", "wbsearchentities");
  searchUrl.searchParams.set("search", trimmed);
  searchUrl.searchParams.set("language", "ja");
  searchUrl.searchParams.set("format", "json");
  searchUrl.searchParams.set("limit", "5");

  const searchRes = await fetch(searchUrl, { headers: { "User-Agent": USER_AGENT } });
  if (!searchRes.ok) return [];
  const searchData = await searchRes.json();
  const results: WikidataSearchResult[] = searchData.search ?? [];
  if (results.length === 0) return [];

  const entitiesUrl = new URL("https://www.wikidata.org/w/api.php");
  entitiesUrl.searchParams.set("action", "wbgetentities");
  entitiesUrl.searchParams.set("ids", results.map((r) => r.id).join("|"));
  entitiesUrl.searchParams.set("props", "claims");
  entitiesUrl.searchParams.set("format", "json");

  const entitiesRes = await fetch(entitiesUrl, { headers: { "User-Agent": USER_AGENT } });
  const entitiesData = entitiesRes.ok ? await entitiesRes.json() : null;

  return results.map((r) => {
    const claims = entitiesData?.entities?.[r.id]?.claims ?? {};
    const dates: MilestoneDate[] = [];
    for (const { property, label } of DATE_PROPERTIES) {
      const date = extractDayPrecisionDate(claims[property]?.[0]);
      if (date) dates.push({ label, date });
    }
    return {
      id: r.id,
      label: r.label,
      description: r.description ?? null,
      dates,
    };
  });
}

export interface AffiliationCandidate {
  id: string;
  label: string;
  description: string | null;
  youtubeChannelId?: string;
  xUsername?: string;
  website?: string;
}

/**
 * Wikidataは短時間に連続アクセスすると429を返す。1回の検索で2回叩くので、
 * リトライしないと2回目が弾かれた時に「この対象の情報は無い」と誤判定してしまう。
 * （実際、HIKAKIN・加藤純一・スプラトゥーン3が「情報なし」になったが、全部データはあった）
 */
async function fetchWikidata(url: URL, attempts = 3): Promise<unknown | null> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.status === 429) continue;
    if (!res.ok) return null;
    // 制限中は200でもJSONではなくテキストが返ってくることがある
    const body = await res.text();
    try {
      return JSON.parse(body);
    } catch {
      continue;
    }
  }
  return null;
}

export interface TopicSources {
  entityId: string;
  label: string;
  description: string | null;
  youtubeChannelId?: string;
  xUsername?: string;
  website?: string;
}

/** 公式サイトが複数ある時に日本語版を選ぶための言語ID。
 * （ポケモンは最初に出てくるのがフランス語版サイトだった） */
const JAPANESE_LANGUAGE_ITEM = "Q5287";

/** 公式サイトのURLを選ぶ。日本語版の指定があればそれを優先する */
function preferJapaneseUrl(claims: unknown[] | undefined): string | null {
  if (!claims?.length) return null;
  for (const claim of claims) {
    const qualifiers = (claim as { qualifiers?: Record<string, unknown[]> }).qualifiers;
    const langs = qualifiers?.P407 ?? [];
    const isJa = langs.some(
      (q) =>
        (q as { datavalue?: { value?: { id?: string } } })?.datavalue?.value?.id ===
        JAPANESE_LANGUAGE_ITEM,
    );
    if (isJa) {
      const value = stringClaimValue(claim);
      if (value) return value;
    }
  }
  return stringClaimValue(claims[0]);
}

export interface TopicCandidate extends TopicSources {
  /** 自動で登録できる無料の情報源（YouTube・公式サイト）があるか */
  addable: boolean;
}

type EntityMap = Record<
  string,
  {
    claims?: Record<string, unknown[]>;
    labels?: { ja?: { value?: string } };
    descriptions?: { ja?: { value?: string } };
  }
>;

async function fetchTopicEntities(ids: string[]): Promise<TopicSources[]> {
  if (ids.length === 0) return [];
  const entityUrl = new URL("https://www.wikidata.org/w/api.php");
  entityUrl.searchParams.set("action", "wbgetentities");
  entityUrl.searchParams.set("ids", ids.join("|"));
  entityUrl.searchParams.set("props", "claims|labels|descriptions");
  entityUrl.searchParams.set("languages", "ja");
  entityUrl.searchParams.set("format", "json");
  const data = (await fetchWikidata(entityUrl)) as { entities?: EntityMap } | null;
  return ids.flatMap((id) => {
    const entity = data?.entities?.[id];
    if (!entity) return [];
    const claims = entity.claims ?? {};
    return [
      {
        entityId: id,
        label: entity.labels?.ja?.value ?? id,
        description: entity.descriptions?.ja?.value ?? null,
        youtubeChannelId: stringClaimValue(claims.P2397?.[0]) ?? undefined,
        xUsername: stringClaimValue(claims.P2002?.[0]) ?? undefined,
        website: preferJapaneseUrl(claims.P856) ?? undefined,
      },
    ];
  });
}

/**
 * 推しの追加の候補。名前の近いものを数件、見つかった公式アカウント（YouTube・X・公式サイト）と一緒に返す。
 *
 * 漫画・アニメ・ゲーム・VTuber・YouTuber・実況者で試したところ、
 * 全てで無料の情報源（YouTubeか公式サイト）が1つ以上見つかった。
 * 漫画やアニメはチャンネルが無くてもサイトに放送予定があり、VTuberや配信者はその逆なので、
 * この2つで大体のジャンルをカバーできる（Xは読み取りが有料なので自動では登録しない）
 */
export async function searchWikidataTopicCandidates(query: string, limit = 5): Promise<TopicCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const searchUrl = new URL("https://www.wikidata.org/w/api.php");
    searchUrl.searchParams.set("action", "wbsearchentities");
    searchUrl.searchParams.set("search", trimmed);
    searchUrl.searchParams.set("language", "ja");
    searchUrl.searchParams.set("uselang", "ja");
    searchUrl.searchParams.set("format", "json");
    searchUrl.searchParams.set("limit", String(limit));
    const searchData = (await fetchWikidata(searchUrl)) as { search?: { id?: string }[] } | null;
    const ids = (searchData?.search ?? []).map((r) => r.id).filter((id): id is string => Boolean(id));
    const entities = await fetchTopicEntities(ids);
    return entities.map((e) => ({ ...e, addable: Boolean(e.youtubeChannelId || e.website) }));
  } catch {
    return [];
  }
}

/** 候補から選ばれた1件の公式アカウント */
export async function getWikidataTopicSources(entityId: string): Promise<TopicSources | null> {
  try {
    return (await fetchTopicEntities([entityId]))[0] ?? null;
  } catch {
    return null;
  }
}

// 所属先の辿り方。どれが入っているかは対象によってバラバラなので全部確認する
const AFFILIATION_PROPERTIES = ["P108", "P463", "P361"]; // employer / member of / part of

function stringClaimValue(claim: unknown): string | null {
  const value = (claim as { mainsnak?: { datavalue?: { value?: unknown } } })?.mainsnak?.datavalue
    ?.value;
  return typeof value === "string" ? value : null;
}

function entityClaimIds(claims: Record<string, unknown[]> | undefined, property: string): string[] {
  const list = claims?.[property] ?? [];
  return list
    .map(
      (c) =>
        (c as { mainsnak?: { datavalue?: { value?: { id?: string } } } })?.mainsnak?.datavalue
          ?.value?.id,
    )
    .filter((id): id is string => Boolean(id));
}

/**
 * 所属先（事務所・グループ・レーベル）と、その公式アカウントを探す。
 * 個人のタブから、わざわざグループのタブを作らなくても事務所の情報を拾えるようにするため。
 * 自動では登録せず候補として提示する。デビュー直後などWikidataに載っていない対象も多いので
 */
export async function searchWikidataAffiliationCandidates(
  query: string,
): Promise<AffiliationCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const searchUrl = new URL("https://www.wikidata.org/w/api.php");
  searchUrl.searchParams.set("action", "wbsearchentities");
  searchUrl.searchParams.set("search", trimmed);
  searchUrl.searchParams.set("language", "ja");
  searchUrl.searchParams.set("format", "json");
  searchUrl.searchParams.set("limit", "3");

  const searchRes = await fetch(searchUrl, { headers: { "User-Agent": USER_AGENT } });
  if (!searchRes.ok) return [];
  const searchData = await searchRes.json();
  const results: WikidataSearchResult[] = searchData.search ?? [];
  if (results.length === 0) return [];

  const selfEntitiesUrl = new URL("https://www.wikidata.org/w/api.php");
  selfEntitiesUrl.searchParams.set("action", "wbgetentities");
  selfEntitiesUrl.searchParams.set("ids", results.map((r) => r.id).join("|"));
  selfEntitiesUrl.searchParams.set("props", "claims");
  selfEntitiesUrl.searchParams.set("format", "json");

  const selfEntitiesRes = await fetch(selfEntitiesUrl, { headers: { "User-Agent": USER_AGENT } });
  if (!selfEntitiesRes.ok) return [];
  const selfEntitiesData = await selfEntitiesRes.json();

  const affiliationIds = new Set<string>();
  for (const r of results) {
    const claims = selfEntitiesData?.entities?.[r.id]?.claims;
    for (const property of AFFILIATION_PROPERTIES) {
      for (const id of entityClaimIds(claims, property)) affiliationIds.add(id);
    }
  }
  if (affiliationIds.size === 0) return [];

  const orgEntitiesUrl = new URL("https://www.wikidata.org/w/api.php");
  orgEntitiesUrl.searchParams.set("action", "wbgetentities");
  orgEntitiesUrl.searchParams.set("ids", [...affiliationIds].join("|"));
  orgEntitiesUrl.searchParams.set("props", "claims|labels|descriptions");
  orgEntitiesUrl.searchParams.set("languages", "ja");
  orgEntitiesUrl.searchParams.set("format", "json");

  const orgEntitiesRes = await fetch(orgEntitiesUrl, { headers: { "User-Agent": USER_AGENT } });
  if (!orgEntitiesRes.ok) return [];
  const orgEntitiesData = await orgEntitiesRes.json();

  const candidates: AffiliationCandidate[] = [];
  for (const id of affiliationIds) {
    const entity = orgEntitiesData?.entities?.[id];
    if (!entity) continue;
    const claims = entity.claims ?? {};
    const youtubeChannelId = stringClaimValue(claims.P2397?.[0]) ?? undefined;
    const xUsername = stringClaimValue(claims.P2002?.[0]) ?? undefined;
    const website = stringClaimValue(claims.P856?.[0]) ?? undefined;
    // アカウントが1つも無いなら候補として出さない
    if (!youtubeChannelId && !xUsername && !website) continue;
    candidates.push({
      id,
      label: entity.labels?.ja?.value ?? id,
      description: entity.descriptions?.ja?.value ?? null,
      youtubeChannelId,
      xUsername,
      website,
    });
  }
  return candidates;
}
