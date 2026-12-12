import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { extractScheduleFromText, findDateSpans, utcInstantToJst } from "@/lib/ingest/schedule-text";

const AUG = "2026-08-01T12:00:00+09:00";

function read(text: string | null, postedAt = AUG, pageMode = false) {
  return extractScheduleFromText(text, postedAt, { pageMode });
}

describe("日付の読み取り", () => {
  test("年のない日付は投稿した年として読む", () => {
    assert.deepEqual(read("8月15日 ワンマンライブ"), [{ name: "8月15日 ワンマンライブ", date: "2026-08-15" }]);
  });

  test("年つきの日付", () => {
    assert.equal(read("2026年9月1日 1stシングル発売")[0].date, "2026-09-01");
    assert.equal(read("2026/9/1 発売")[0].date, "2026-09-01");
  });

  test("全角数字も読む", () => {
    const [e] = read("８月１５日 ２１時 生配信");
    assert.equal(e.date, "2026-08-15");
    assert.equal(e.time, "21:00");
  });

  test("予定の言葉がない文章は読まない（ただの数字を日付と取り違えない）", () => {
    assert.deepEqual(read("今日は8/10です"), []);
    assert.deepEqual(read(null), []);
  });

  test("同じ日付が2回出ても1件", () => {
    assert.equal(read("8/10 ライブ！\n詳細は8/10に").length, 1);
  });
});

describe("期間", () => {
  test("始まりと終わりの両方に月がある", () => {
    const [e] = read("ポップアップストア開催\n8/10(月)12:00〜8/14(金)18:00");
    assert.equal(e.date, "2026-08-10");
    assert.equal(e.endDate, "2026-08-14");
  });

  test("全角かっこの曜日つき（8/10（月）〜8/14（金））", () => {
    const [e] = read("ポップアップストア開催 8/10（月）〜8/14（金）");
    assert.equal(e.endDate, "2026-08-14");
  });

  test("終わりの月を省いた書き方（8/10〜14）", () => {
    const [e] = read("ポップアップストア開催 8/10〜14");
    assert.equal(e.date, "2026-08-10");
    assert.equal(e.endDate, "2026-08-14");
  });

  test("終わりの日のあとに「の」が続く（8/21～23のみ有効）", () => {
    const [e] = read("CD予約抽選会\n※決済用QRコードは8/21～23のみ有効");
    assert.equal(e.endDate, "2026-08-23");
  });

  test("月を省いて日が戻るなら翌月（8/30〜2）", () => {
    const [e] = read("ポップアップストア開催 8/30〜2");
    assert.equal(e.endDate, "2026-09-02");
  });

  test("年をまたぐ期間（12/30〜1/3）", () => {
    const [e] = read("年末年始ライブ 12/30〜1/3", "2026-12-01T12:00:00+09:00");
    assert.equal(e.date, "2026-12-30");
    assert.equal(e.endDate, "2027-01-03");
  });

  test("時刻の範囲（19:00〜21:00）を日付の期間と取り違えない", () => {
    const [e] = read("8/10 19:00〜21:00 配信します");
    assert.equal(e.date, "2026-08-10");
    assert.equal(e.endDate, undefined);
    assert.equal(e.time, "19:00");
  });

  test("次の行の「2Days」の2を終わりの日と取り違えない", () => {
    const [, e] = read("#星街すいせい\n11/20(Fri)19:10~\n\n#MidnightGrandOrchestra\n11/21(Sat)12:30~\n\n2Days出演", "2026-11-01T12:00:00+09:00");
    assert.equal(e.date, "2026-11-21");
    assert.equal(e.endDate, undefined);
    assert.equal(e.time, "12:30");
  });

  test("「〜14時」の14を日と取り違えない", () => {
    const [e] = read("8/10 12時〜14時 配信");
    assert.equal(e.endDate, undefined);
  });
});

describe("時刻", () => {
  test("「21時から」", () => {
    assert.equal(read("8/10の21時から配信")[0].time, "21:00");
  });

  test("「20:00〜」", () => {
    assert.equal(read("3Dお披露目配信 11/19 20:00〜", "2026-11-10T12:00:00+09:00")[0].time, "20:00");
  });

  test("曜日のかっこを挟んだ時刻（11/19（木）20:00〜）", () => {
    const [e] = read("【告知】3Dお披露目配信 決定！11/19（木）20:00〜", "2026-11-10T12:00:00+09:00");
    assert.equal(e.date, "2026-11-19");
    assert.equal(e.time, "20:00");
    assert.equal(read("ライブ 8/10(土)18時開演")[0].time, "18:00");
  });
});

describe("年の決め方", () => {
  test("投稿より前の日付は来年の予定とみなす（12月の投稿の「1/5」）", () => {
    assert.equal(read("新年ライブ 1/5", "2026-12-20T12:00:00+09:00")[0].date, "2027-01-05");
  });

  test("2日以内の過去はその年のまま（前日のお知らせなど）", () => {
    assert.equal(read("ライブ 7/31", AUG)[0].date, "2026-07-31");
  });
});

describe("海外の時刻", () => {
  test("日本より4時間以上遅い地域は、日本時間で翌日にして注記を付ける", () => {
    const [e] = read("KCON LA 2026（UTC-8） 8/15 公演");
    assert.equal(e.date, "2026-08-16");
    assert.match(e.name, /※日本時間では8\/16$/);
  });

  test("韓国（KST）は日本と同じ日のまま", () => {
    const [e] = read("ソウル公演 8/15 KST");
    assert.equal(e.date, "2026-08-15");
    assert.doesNotMatch(e.name, /日本時間/);
  });
});

describe("意味のない予定名は使わない", () => {
  test("「本日」だけ", () => {
    assert.deepEqual(read("本日\n8/10 配信"), []);
  });

  test("URLだけ", () => {
    assert.deepEqual(read("https://x.com/abc\n8/10 ライブ"), []);
  });

  test("「募集期間」だけなら投稿の1行目とつなげる", () => {
    const [e] = read("2026 1ST FAN MEETING\n募集期間\n8/10〜8/14");
    assert.equal(e.name, "2026 1ST FAN MEETING 募集期間");
  });
});

describe("公式サイトのページを読むとき", () => {
  test("見出しのある未来の予定は読む", () => {
    assert.deepEqual(read("ワンマンライブ\n2099年8月15日", AUG, true), [{ name: "ワンマンライブ", date: "2099-08-15" }]);
  });

  test("過ぎた日付は記事の掲載日なので読まない", () => {
    assert.deepEqual(read("ワンマンライブ\n2000年8月15日", AUG, true), []);
  });

  test("メニューの「Live」のようなカテゴリ名は予定名にしない", () => {
    assert.deepEqual(read("Live\n2099年8月15日 公開", AUG, true), []);
  });
});

describe("元の投稿に線を引く場所", () => {
  test("期間全体を1つの範囲として返す", () => {
    const text = "8/10〜14 配信";
    const spans = findDateSpans(text);
    assert.equal(spans.length, 1);
    assert.equal(text.slice(spans[0].start, spans[0].end).trim(), "8/10〜14");
  });

  test("日付のすぐ後ろの時刻まで含める", () => {
    const text = "締切 11/2(月)23:59";
    const [s] = findDateSpans(text);
    assert.equal(text.slice(s.start, s.end), "11/2(月)23:59");
  });
});

describe("YouTubeの配信予定の時刻", () => {
  test("UTCを日本時間に直す", () => {
    assert.deepEqual(utcInstantToJst("2026-12-12T11:00:00Z"), { date: "2026-12-12", time: "20:00" });
  });

  test("日本時間で日付が変わる", () => {
    assert.deepEqual(utcInstantToJst("2026-12-12T16:30:00Z"), { date: "2026-12-13", time: "01:30" });
  });

  test("読めない時刻はnull", () => {
    assert.equal(utcInstantToJst("not a date"), null);
  });
});

describe("学校・役所の行事予定のページ", () => {
  const DEC = "2026-12-12T12:00:00+09:00";

  test("題名の「令和8年度」から、1〜3月は翌年として読む", () => {
    const page = "入学式等の儀式的行事（令和8年度）\n行事名\n小学校\n3学期　始業式\n1月8日（金曜日）\n卒業式\n3月19日（金曜日）";
    assert.deepEqual(read(page, DEC, true), [
      { name: "3学期　始業式", date: "2027-01-08" },
      { name: "卒業式", date: "2027-03-19" },
    ]);
  });

  test("日付の上の「令和9年」や曜日だけの行は、予定の名前にしない", () => {
    const page = "令和8年度の始業式・終業式一覧\n3学期\n始業式\n令和9年\n1月7日\n（木曜日）";
    assert.deepEqual(read(page, DEC, true), [{ name: "始業式", date: "2027-01-07" }]);
  });

  test("本文に「2027年度」とあるだけのページでは年度を使わない", () => {
    const page = "イベント情報\n2027年度 ファンクラブ会員募集\n12月20日 ファン感謝祭 開催";
    assert.equal(read(page, DEC, true)[0].date, "2026-12-20");
  });
});
