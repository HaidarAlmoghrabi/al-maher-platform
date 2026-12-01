import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "messages");

test("Arabic and English dashboard message catalogs have matching non-empty keys", async () => {
  const [arabic, english] = await Promise.all(
    ["ar", "en"].map(async (locale) =>
      JSON.parse(await readFile(resolve(root, `${locale}.json`), "utf8")),
    ),
  );
  assert.deepEqual(Object.keys(arabic).sort(), Object.keys(english).sort());
  for (const [key, value] of Object.entries(arabic)) {
    assert.equal(typeof value, "string", `${key} should be translated to Arabic`);
    assert.ok(value.trim(), `${key} should not be empty`);
  }
  for (const [key, value] of Object.entries(english)) {
    assert.equal(typeof value, "string", `${key} should be translated to English`);
    assert.ok(value.trim(), `${key} should not be empty`);
  }
});
