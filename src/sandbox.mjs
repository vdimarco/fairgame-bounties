// Docker sandbox for solver attempts. The repo's code only ever runs in here.
// Install step: a container with network, so dependencies can download. No keys or tokens are
// passed in: docker run does not inherit the host environment, and only the fixed names in
// SAFE_ENV are set. The installed container is saved as an image.
// Test step: a new container from that image with --network none, all capabilities dropped,
// no new privileges, and a hard time limit. The repo is copied in with docker cp, so nothing in
// the container can write to this computer's files.

import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const SAFE_ENV = { CI: "true", HOME: "/root", COREPACK_ENABLE_DOWNLOAD_PROMPT: "0", PIP_DISABLE_PIP_VERSION_CHECK: "1", NO_COLOR: "1", TERM: "dumb" };
const KEYISH = /(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH)/i;

// Runs a command (no shell on this computer) and collects its output. Kills it at timeoutMs.
export function run(cmd, args, { timeoutMs = 0, input = null } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(cmd, args, { stdio: [input ? "pipe" : "ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, HOME: process.env.HOME, DOCKER_HOST: process.env.DOCKER_HOST || "" } });
    let out = "";
    const add = (b) => { out += b.toString(); if (out.length > 2_000_000) out = out.slice(-1_000_000); };
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    let timedOut = false;
    const timer = timeoutMs > 0 ? setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs) : null;
    if (input) child.stdin.end(input);
    child.on("close", (code) => { if (timer) clearTimeout(timer); resolve({ code, out, timedOut, ms: Date.now() - started }); });
    child.on("error", (e) => { if (timer) clearTimeout(timer); resolve({ code: -1, out: String(e.message), timedOut: false, ms: Date.now() - started }); });
  });
}

export async function dockerReady() {
  const r = await run("docker", ["info", "--format", "{{.ServerVersion}}"], { timeoutMs: 20_000 });
  return r.code === 0 ? r.out.trim() : null;
}

const readJson = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };

// Picks an image, an install command and a test command from the files in the repo.
export function detectStack(dir) {
  const has = (f) => existsSync(join(dir, f));
  // A package.json with no test script is common in repos whose real tests live in another
  // language, so the node stack is only returned when it has a runner or nothing else fits.
  let node = null;
  if (has("package.json")) {
    const pkg = readJson(join(dir, "package.json")) || {};
    const hasTest = Boolean(pkg.scripts?.test) && !/no test specified/.test(pkg.scripts.test);
    // Some repos pin the package manager in engines without a lockfile; Expensify refuses
    // npm outright that way, so the pin decides the image before any lockfile does.
    if (pkg.engines?.bun) node = { name: "bun", image: "oven/bun:1", install: "bun install", test: hasTest ? "bun run test" : "bun test" };
    else if (has("bun.lockb") || has("bun.lock")) node = { name: "bun", image: "oven/bun:1", install: "bun install", test: hasTest ? "bun run test" : "bun test" };
    else if (has("pnpm-lock.yaml")) node = { name: "node-pnpm", image: "node:22-bookworm", install: "corepack enable && (pnpm install --frozen-lockfile || pnpm install)", test: hasTest ? "pnpm test" : null };
    else if (has("yarn.lock")) node = { name: "node-yarn", image: "node:22-bookworm", install: "corepack enable && (yarn install --frozen-lockfile || yarn install)", test: hasTest ? "yarn test" : null };
    else node = { name: "node-npm", image: "node:22-bookworm", install: has("package-lock.json") ? "npm ci || npm install" : "npm install", test: hasTest ? "npm test" : null };
    if (node.test) return node;
  }
  if (has("Cargo.toml")) return { name: "rust", image: "rust:1-bookworm", install: "cargo fetch && (cargo build --tests || true)", test: "cargo test --offline" };
  if (has("go.mod")) return { name: "go", image: "golang:1-bookworm", install: "go mod download && (go build ./... || true)", test: "go test ./..." };
  if (has("pyproject.toml") || has("setup.py") || has("requirements.txt")) {
    const reqs = ["requirements.txt", "requirements-dev.txt", "requirements-test.txt", "dev-requirements.txt"].filter(has).map((f) => `pip install -r ${f}`).join(" && ");
    const pkgInstall = has("pyproject.toml") || has("setup.py") ? "(pip install -e '.[test]' || pip install -e '.[dev]' || pip install -e . || true)" : "true";
    return { name: "python", image: "python:3.12-bookworm", install: [pkgInstall, reqs || "true", "pip install pytest"].join(" && "), test: "python -m pytest -q" };
  }
  return node;
}

// A repo can hold two stacks: a Rust workspace with an npm wrapper, or a Go service beside a
// JS tool. detectStack picks one, but the model's test command names the stack the task lives in.
// When the command is another language the repo also carries, return that stack so the attempt
// installs and runs in the right image instead of failing with "cargo: not found".
export function stackForCommand(dir, cmd) {
  const has = (f) => existsSync(join(dir, f));
  if (/^cargo test\b/.test(cmd) && has("Cargo.toml")) return { name: "rust", image: "rust:1-bookworm", install: "cargo fetch && (cargo build --tests || true)", test: "cargo test --offline" };
  if (/^go test\b/.test(cmd) && has("go.mod")) return { name: "go", image: "golang:1-bookworm", install: "go mod download && (go build ./... || true)", test: "go test ./..." };
  return null;
}

// A test command the model proposes is used only if it starts with a known test runner and has
// no shell control characters, so it can only narrow the repo's own tests, not run anything else.
const RUNNERS = /^(npm|pnpm|yarn|bun|npx vitest|npx jest|npx mocha|node --test|python -m pytest|pytest|go test|cargo test)\b/;
export function safeTestCommand(cmd, fallback) {
  const c = String(cmd || "").trim();
  if (!c || c.length > 300 || !RUNNERS.test(c) || /[;&|`$<>\\\n]|\b(curl|wget|ssh|nc|sudo|rm)\b/.test(c)) return fallback;
  if (/^cargo test\b/.test(c) && !/--offline/.test(c)) return c.replace(/^cargo test/, "cargo test --offline");
  return c;
}

const envArgs = () => Object.entries(SAFE_ENV).flatMap(([k, v]) => ["-e", `${k}=${v}`]);

// Names base images ship for verifying their own downloads. Public values, no credential.
const IMAGE_PUBLIC = new Set(["GPG_KEY", "GPG_KEYS"]);

export function assertNoKeys(env) {
  const bad = (env || []).map((e) => e.split("=")[0]).filter((k) => KEYISH.test(k) && !IMAGE_PUBLIC.has(k));
  if (bad.length) throw new Error(`container environment has key-like names: ${bad.join(", ")}`);
}

async function inspectEnv(name) {
  const r = await run("docker", ["inspect", "--format", "{{json .Config.Env}}", name], { timeoutMs: 20_000 });
  try { return JSON.parse(r.out.trim()); } catch { return []; }
}

// Install step. Returns { ok, image, out, ms, envNames }.
export async function installDeps({ dir, stack, tag, timeoutMs }) {
  const name = `fg-install-${tag}`;
  await run("docker", ["rm", "-f", name], { timeoutMs: 30_000 });
  const created = await run("docker", ["create", "--name", name, "-w", "/work", ...envArgs(), stack.image, "sh", "-c", stack.install], { timeoutMs: 600_000 });
  if (created.code !== 0) return { ok: false, out: created.out, ms: created.ms };
  const env = await inspectEnv(name);
  assertNoKeys(env);
  await run("docker", ["cp", `${dir}/.`, `${name}:/work`], { timeoutMs: 300_000 });
  const started = await run("docker", ["start", "-a", name], { timeoutMs });
  if (started.timedOut) await run("docker", ["kill", name], { timeoutMs: 30_000 });
  const image = `fairgame-attempt:${tag}`;
  const committed = started.timedOut ? { code: 1 } : await run("docker", ["commit", name, image], { timeoutMs: 600_000 });
  await run("docker", ["rm", "-f", name], { timeoutMs: 60_000 });
  // A non-zero install is a failed install. The Expensify attempt proved why: npm refused on
  // an engines mismatch, the container was still committed, and the test step then died with
  // exit 127 on a binary that was never installed.
  return { ok: !started.timedOut && committed.code === 0 && started.code === 0, installExit: started.code, timedOut: started.timedOut, image, out: started.out, ms: started.ms, envNames: env.map((e) => e.split("=")[0]) };
}

// Test step, no network. Returns { exit, timedOut, out, ms, network, envNames }.
export async function runTests({ dir, image, command, tag, timeoutMs }) {
  const name = `fg-test-${tag}`;
  await run("docker", ["rm", "-f", name], { timeoutMs: 30_000 });
  const secs = Math.max(10, Math.floor(timeoutMs / 1000) - 5);
  const created = await run("docker", ["create", "--name", name, "--network", "none", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
    "--pids-limit", "2048", "--memory", "6g", "-w", "/work", ...envArgs(), image, "timeout", "-s", "KILL", String(secs), "sh", "-c", command], { timeoutMs: 120_000 });
  if (created.code !== 0) return { exit: -1, timedOut: false, out: created.out, ms: created.ms, network: "none" };
  const env = await inspectEnv(name);
  assertNoKeys(env);
  const net = await run("docker", ["inspect", "--format", "{{.HostConfig.NetworkMode}}", name], { timeoutMs: 20_000 });
  // docker cp keeps the host uid (1000) on /work, and with --cap-drop ALL the container's root
  // has no DAC_OVERRIDE, so a test that writes a file in the repo (soroban snapshot tests do)
  // gets EACCES. A tar stream with owner 0 makes /work root-owned, which root can write.
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  await run("sh", ["-c", `tar --owner=0 --group=0 --transform='s,^\\.,work,' -C ${q(dir)} -cf - . | docker cp - ${q(name)}:/`], { timeoutMs: 300_000 });
  const r = await run("docker", ["start", "-a", name], { timeoutMs: timeoutMs + 15_000 });
  if (r.timedOut) await run("docker", ["kill", name], { timeoutMs: 30_000 });
  await run("docker", ["rm", "-f", name], { timeoutMs: 60_000 });
  return { exit: r.code, timedOut: r.timedOut || r.code === 137, out: r.out, ms: r.ms, network: net.out.trim(), envNames: env.map((e) => e.split("=")[0]) };
}

export async function removeImage(image) {
  await run("docker", ["rmi", "-f", image], { timeoutMs: 120_000 });
}
