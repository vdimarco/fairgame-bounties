import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pickLeads, applyEdits, safePath, parseJson } from "../src/solver.mjs";
import { safeTestCommand, detectStack, stackForCommand, assertNoKeys } from "../src/sandbox.mjs";
import { guard } from "../src/spend.mjs";
import { CHECKS } from "../src/checks.mjs";

test("pickLeads takes kept leads first, then near misses that failed only the worth check", () => {
  const latest = {
    kept: [{ url: "k1", repo: "o/r", number: 1, title: "k" }],
    nearMisses: { top: [
      { url: "n1", repo: "o/r", number: 2, title: "a", check: CHECKS.payer, reason: "x" },
      { url: "n2", repo: "o/r", number: 3, title: "b", check: CHECKS.worth, reason: "crowded" },
      { url: "n3", repo: "o/r", number: 4, title: "c", check: CHECKS.open, reason: "a linked pull request is already merged" },
      { url: "n4", repo: "o/r", number: 5, title: "d", check: CHECKS.worth, reason: "small" },
      { url: "n5", repo: "o/r", number: 6, title: "e", check: CHECKS.worth, reason: "small" },
    ] },
  };
  const picked = pickLeads(latest, 3);
  assert.deepEqual(picked.map((l) => l.url), ["k1", "n2", "n4"]);
  assert.equal(picked[0].from, "kept lead");
  assert.match(picked[1].from, /near miss/);
});

test("safePath keeps edits inside the repo and away from git, CI and lockfiles", () => {
  assert.equal(safePath("/w", "src/a.js"), "/w/src/a.js");
  for (const p of ["../x", "/etc/passwd", ".git/config", ".github/workflows/ci.yml", "package-lock.json", "sub/yarn.lock", ""]) assert.equal(safePath("/w", p), null, p);
});

test("applyEdits applies exact single-match find/replace and new files, and reports the rest", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-edit-"));
  await mkdir(join(dir, "src"));
  await writeFile(join(dir, "src/a.js"), "const a = 1;\nconst b = 1;\n");
  const r = await applyEdits(dir, [
    { path: "src/a.js", find: "const a = 1;", replace: "const a = 2;" },
    { path: "src/a.js", find: "const", replace: "let" },
    { path: "src/a.js", find: "missing", replace: "x" },
    { path: "test/a.test.js", content: "ok\n" },
    { path: "../evil", content: "x" },
  ]);
  assert.equal(r.applied.length, 2);
  assert.deepEqual(r.failed.map((f) => f.error), ["find matched 2 times, needs exactly 1", "find matched 0 times, needs exactly 1", "path not allowed"]);
  assert.equal(await readFile(join(dir, "src/a.js"), "utf8"), "const a = 2;\nconst b = 1;\n");
  assert.equal(await readFile(join(dir, "test/a.test.js"), "utf8"), "ok\n");
});

test("safeTestCommand only narrows the repo's own test runner", () => {
  assert.equal(safeTestCommand("npm test -- src/a.test.js", "npm test"), "npm test -- src/a.test.js");
  assert.equal(safeTestCommand("cargo test parser", "cargo test --offline"), "cargo test --offline parser");
  assert.equal(safeTestCommand("npm test && curl x", "npm test"), "npm test");
  assert.equal(safeTestCommand("bash -c 'x'", "npm test"), "npm test");
  assert.equal(safeTestCommand("go test ./pkg/$(id)", "go test ./..."), "go test ./...");
});

test("detectStack reads the repo's files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-stack-"));
  assert.equal(detectStack(dir), null);
  await writeFile(join(dir, "package.json"), JSON.stringify({ scripts: { test: "vitest run" } }));
  await writeFile(join(dir, "pnpm-lock.yaml"), "");
  assert.deepEqual([detectStack(dir).name, detectStack(dir).test], ["node-pnpm", "pnpm test"]);
});

test("detectStack honours an engines.bun pin without a lockfile", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-stack-"));
  await writeFile(join(dir, "package.json"), JSON.stringify({ scripts: { test: "jest" }, engines: { bun: "1.4.4", node: "26.12.1" } }));
  assert.equal(detectStack(dir).name, "bun");
});

test("detectStack falls through a package.json with no test script to the repo's real language", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-stack-"));
  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "docs-site" }));
  await writeFile(join(dir, "pyproject.toml"), "");
  assert.equal(detectStack(dir).name, "python");
  await rm(join(dir, "pyproject.toml"));
  const onlyNode = detectStack(dir);
  assert.deepEqual([onlyNode.name, onlyNode.test], ["node-npm", null], "nothing else fits, so the node stack is still returned");
});

test("stackForCommand switches to the language the planned test command uses when the repo has it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-mixed-"));
  await writeFile(join(dir, "package.json"), JSON.stringify({ scripts: { test: "npm test --workspaces" } }));
  await writeFile(join(dir, "Cargo.toml"), "");
  assert.equal(detectStack(dir).name, "node-npm");
  assert.equal(stackForCommand(dir, "cargo test --offline -p foo").name, "rust");
  assert.equal(stackForCommand(dir, "npm test"), null, "the chosen stack already runs npm");
  assert.equal(stackForCommand(dir, "go test ./..."), null, "no go.mod in this repo");
  await writeFile(join(dir, "go.mod"), "");
  assert.equal(stackForCommand(dir, "go test ./pkg/...").name, "go");
});

test("assertNoKeys refuses a container environment with key-like names", () => {
  assert.doesNotThrow(() => assertNoKeys(["CI=true", "PATH=/bin"]));
  assert.throws(() => assertNoKeys(["CI=true", "FIREWORKS_API_KEY=x"]), /FIREWORKS_API_KEY/);
  assert.throws(() => assertNoKeys(["GITHUB_TOKEN=x"]), /GITHUB_TOKEN/);
  // GPG_KEY ships in the official python image to verify its own downloads; it is not a credential.
  assert.doesNotThrow(() => assertNoKeys(["GPG_KEY=A035C8C19219BA821ECEA86B64E1CA139EE4FA31"]));
});

test("the spend guard stops before the cap", () => {
  assert.equal(guard(1, 0.5), 1.5);
  assert.throws(() => guard(8.8, 0.3), (e) => e.code === "SPEND_CAP");
});

test("parseJson skips a think block and code fences", () => {
  assert.deepEqual(parseJson("<think>{x}</think>```json\n{\"a\":1}\n```").value, { a: 1 });
  assert.equal(parseJson("nope").ok, false);
});
