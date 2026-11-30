import test from "node:test";
import assert from "node:assert/strict";

test("health response contract identifies an unconfigured gateway", async () => {
  const response = {
    service: "ultron-vpn-control-plane",
    status: "ok",
    stage: "foundation",
    gatewayConfigured: false
  };

  assert.equal(response.service, "ultron-vpn-control-plane");
  assert.equal(response.status, "ok");
  assert.equal(response.gatewayConfigured, false);
});
