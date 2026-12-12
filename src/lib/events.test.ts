import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { eventKind, isDeadline } from "@/lib/events";

describe("締切の見分け方", () => {
  test("申込・抽選・受付は締切", () => {
    assert.equal(isDeadline("ファンミーティング 先行抽選 受付締切"), true);
    assert.equal(isDeadline("チケット申込"), true);
  });

  test("配信は締切ではない", () => {
    assert.equal(isDeadline("3Dお披露目配信"), false);
  });
});

describe("予定の種類", () => {
  test("締切は他の言葉より先に決まる（見落とすと困るため）", () => {
    assert.equal(eventKind("ライブ チケット 先行抽選 受付"), "締切");
  });

  test("名前から種類を決める", () => {
    assert.equal(eventKind("当落発表"), "発表");
    assert.equal(eventKind("3Dお披露目配信"), "配信");
    assert.equal(eventKind("ワンマンLIVE 2026"), "ライブ");
    assert.equal(eventKind("1stシングル発売"), "発売");
    assert.equal(eventKind("新曲MV公開"), "公開");
  });

  test("手がかりがなければ種類なし", () => {
    assert.equal(eventKind("おしらせ"), null);
  });
});
