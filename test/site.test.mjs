import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const SITE = new URL("../site/index.html", import.meta.url);

test("site page is self-contained, names the four checks and carries the real kept-lead numbers", async () => {
  const html = await readFile(SITE, "utf8");
  assert.ok(!/<script/i.test(html), "no scripts");
  assert.ok(!/\ssrc="/.test(html), "no external src");
  assert.ok(!/<link[^>]+href="(?!fonts\/)/.test(html), "only local font preloads");
  for (const k of ["Real payer", "Still open", "Agent can do it", "Worth it"]) assert.ok(html.includes(k), `names ${k}`);
  assert.match(html, /4 open PRs<\/td><td class="n">11%/, "ergo keeps its real crowd and win chance");
  assert.match(html, /1 trying, 2 open PRs<\/td><td class="n">17%/, "Rustchain keeps its real crowd and win chance");
  assert.ok(!/nobody trying/.test(html), "no uncontested claim");
  assert.match(html, /name="claude:search"/);
  for (const f of ["big-shoulders-display.woff2", "ibm-plex-sans.woff2", "ibm-plex-mono-400.woff2"]) {
    await access(new URL(`../site/fonts/${f}`, import.meta.url));
  }
});
