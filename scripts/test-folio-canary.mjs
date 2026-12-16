// node --experimental-strip-types scripts/test-folio-canary.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lastVerified, usesFolioCanary } from "../src/lib/folio-canary.ts";
const routing = JSON.parse(readFileSync("src/data/corpus-runtime-routing.generated.json", "utf8"));
const groups = new Set(Object.keys(routing.slugToBucket)
  .filter(slug => usesFolioCanary(slug, routing)).map(slug => routing.slugToBucket[slug]));
assert.deepEqual([...groups].sort(), ["cb111","cb57","cb76","cb86","cb90","dg25","dg42","sc01"]);
assert.equal(usesFolioCanary("unknown", routing), false);
assert.equal(usesFolioCanary("split", {slugToBucket:{split:"cb57"},slugJuanBuckets:{split:[]}}), false);
const reuse = lastVerified();
let calls = 0;
const read = async () => ++calls;
assert.equal(await reuse("r1:a", read), 1);
assert.equal(await reuse("r1:a", read), 1);
await assert.rejects(reuse("r1:b", async () => { throw Error("digest mismatch"); }));
assert.equal(await reuse("r1:b", async () => null), null);
assert.equal(await reuse("r1:b", read), 2);
assert.equal(await reuse("r2:b", read), 3);
assert.equal(await reuse("r1:a", read), 4);
console.log("PASS: cohort, controls, failure retry, digest, version, eviction");
