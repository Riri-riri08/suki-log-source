import { test } from "node:test";
import assert from "node:assert/strict";
import { xStartTime } from "@/lib/ingest/x";

test("start_time はミリ秒を外す（付いていると X が400を返す）", () => {
  const since = new Date(Date.now() - 3_600_000);
  assert.match(xStartTime(since)!, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
});

test("7日より前と、まだ取得していないときは start_time を付けない", () => {
  assert.equal(xStartTime(new Date(Date.now() - 8 * 86_400_000)), null);
  assert.equal(xStartTime(null), null);
});
