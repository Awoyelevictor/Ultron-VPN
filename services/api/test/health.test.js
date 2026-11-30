import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

test("real health endpoint reports no gateway when backend credentials are absent", async (t) => {
  const port = 18000 + (process.pid % 10000);
  const child = spawn(process.execPath, ["src/server.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      SUPABASE_URL: "",
      SUPABASE_ANON_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
    stdio: "ignore",
  });

  t.after(() => child.kill("SIGTERM"));

  let response;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error("API process exited before becoming healthy.");
    }
    try {
      response = await fetch(`http://127.0.0.1:${port}/health`);
      break;
    } catch {
      await wait(100);
    }
  }

  assert.ok(response, "health endpoint should become reachable");
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.service, "ultron-vpn-control-plane");
  assert.equal(payload.status, "ok");
  assert.equal(payload.gatewayConfigured, false);
});
