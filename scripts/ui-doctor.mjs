#!/usr/bin/env node

// Load the same local operator credentials used by the portal.
if (!process.env.WATCHTOWER_PASSWORD) {
  try { process.loadEnvFile(".env.local"); } catch (error) { if (error.code !== "ENOENT") throw error; }
}
const baseUrl = "http://127.0.0.1:3000";
const headers = { Authorization: "Basic " + Buffer.from("watchtower:" + (process.env.WATCHTOWER_PASSWORD ?? "")).toString("base64") };
const routes = ["/", "/watchtower", "/reports", "/integrations", "/submission"];
let reachable = false;
let failed = false;

for (const route of routes) {
  const url = `${baseUrl}${route}`;
  try {
    const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(5_000) });
    reachable = true;
    const passed = response.status === 200;
    failed ||= !passed;
    console.log(`${passed ? "PASS" : "FAIL"} ${url} (${response.status})`);
  } catch {
    failed = true;
    console.log(`FAIL ${url} (unreachable)`);
  }
}

console.log(`\nOpen: ${baseUrl}/watchtower`);
if (!reachable) console.log("Run npm run dev:clean first.");
if (failed) process.exitCode = 1;
