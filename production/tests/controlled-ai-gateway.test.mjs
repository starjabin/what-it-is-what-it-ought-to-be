import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/ai/analyze/route.ts", import.meta.url), "utf8");
const gateway = readFileSync(new URL("../supabase/functions/controlled-ai-transaction/index.ts", import.meta.url), "utf8");

test("controlled AI finalization crosses the authenticated service-role gateway", () => {
  assert.match(route, /await rpc\("finish_controlled_ai"/);
  assert.doesNotMatch(route, /db\.rpc\("finish_controlled_ai"/);
  assert.match(gateway, /case "finish_controlled_ai"/);
  assert.match(gateway, /p_actor:actorId/);
});
