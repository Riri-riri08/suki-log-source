import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText } from "@/lib/ingest/website";

test("番号で書かれた日本語（&#12373; や &#x3055;）を文字に戻す", () => {
  assert.equal(htmlToText("<p>&#23398;&#26657;&#35500;&#26126;&#20250;</p>"), "学校説明会");
  assert.equal(htmlToText("<p>&#x3055;&#x3044;&#x305F;&#x307E;</p>"), "さいたま");
});

test("&amp;lt; は1回だけ戻す（&lt; のまま残す）", () => {
  assert.equal(htmlToText("<p>A &amp;lt; B</p>"), "A &lt; B");
});

test("script と style の中身は捨てる", () => {
  assert.equal(htmlToText("<script>var a=1</script><style>p{}</style><p>本文</p>"), "本文");
});

test("範囲外の番号はその文字だけ捨てる", () => {
  assert.equal(htmlToText("<p>予定&#99999999;あり</p>"), "予定あり");
});
