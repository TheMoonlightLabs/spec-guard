#!/usr/bin/env node
/**
 * SpecGuard External SLA Probe -> Healthchecks.io
 * Verifies /health, /openapi.json, /SKILL.md, and /llms.txt on the live Worker
 * and reports pass (/) or fail (/fail) to Healthchecks.io.
 *
 * Usage:
 *   HC_PING_URL="https://hc-ping.com/<uuid>" node scripts/healthcheck-ping.mjs
 */

const BASE_URL = process.env.SPECGUARD_URL || "https://an-kai-specguard.moonlightlabs.workers.dev";
const HC_PING_URL = process.env.HC_PING_URL || "";

async function checkEndpoint(path, validate) {
  const url = `${BASE_URL}${path}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
  const text = await res.text();
  if (!text || text.trim().length < 10) throw new Error(`${path} returned empty body`);
  if (validate) validate(text);
  return { path, status: res.status, bytes: text.length };
}

async function run() {
  const results = [];
  try {
    results.push(await checkEndpoint("/health", (t) => {
      const j = JSON.parse(t);
      if (j.status !== "ok") throw new Error("/health status !== ok");
    }));
    results.push(await checkEndpoint("/openapi.json", (t) => {
      const j = JSON.parse(t);
      if (!j.openapi || !j.paths) throw new Error("/openapi.json missing openapi/paths");
    }));
    results.push(await checkEndpoint("/SKILL.md"));
    results.push(await checkEndpoint("/llms.txt"));

    console.log(JSON.stringify({ ok: true, target: BASE_URL, checks: results }));

    if (HC_PING_URL) {
      const pingRes = await fetch(HC_PING_URL, {
        method: "POST",
        body: JSON.stringify({ ok: true, target: BASE_URL, checks: results }),
        signal: AbortSignal.timeout(8000),
      });
      if (!pingRes.ok) throw new Error(`Healthchecks ping failed: HTTP ${pingRes.status}`);
      console.log("Healthchecks.io ping: OK");
    }
  } catch (err) {
    console.error(JSON.stringify({ ok: false, target: BASE_URL, error: err.message }));
    if (HC_PING_URL) {
      try {
        await fetch(`${HC_PING_URL.replace(/\/$/, "")}/fail`, {
          method: "POST",
          body: err.message,
          signal: AbortSignal.timeout(8000),
        });
      } catch (_) {}
    }
    process.exit(1);
  }
}

run();
