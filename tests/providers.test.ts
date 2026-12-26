import { test } from "node:test";
import assert from "node:assert/strict";
import { callAI } from "../src/ai/client";
import { PROVIDER_DEFAULTS, PROVIDER_HOST_PERMISSIONS } from "../src/ai/providers";
import type { AIProvider } from "../src/common/types";

for (const provider of Object.keys(PROVIDER_DEFAULTS) as AIProvider[]) {
  test(provider + " checks permission and sends only to the selected provider", async (t) => {
    const defaults = PROVIDER_DEFAULTS[provider];
    const config = { provider, apiKey: "placeholder", model: defaults.defaultModel };
    let allowed = false;
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        permissions: {
          contains: async ({ origins }: { origins: string[] }) => {
            assert.deepEqual(origins, [PROVIDER_HOST_PERMISSIONS[provider]]);
            return allowed;
          },
        },
      },
    });
    t.after(() => {
      Reflect.deleteProperty(globalThis, "chrome");
    });
    const request = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      assert.equal(url, defaults.baseUrl);
      assert.equal(init.redirect, "error");
      const body = JSON.parse(String(init.body));
      assert.equal(body.model, config.model);
      assert.doesNotMatch(String(init.body), /placeholder/);
      const headers = new Headers(init.headers);
      if (provider === "anthropic") {
        assert.equal(headers.get("x-api-key"), config.apiKey);
        return Response.json({ content: [{ type: "thinking" }, { type: "text", text: "ok" }] });
      }
      assert.equal(headers.get("authorization"), "Bearer placeholder");
      return Response.json({ choices: [{ message: { content: "ok" } }] });
    });
    await assert.rejects(callAI("system", "message", config), /permission/);
    allowed = true;
    await assert.rejects(
      callAI("system", "message", { ...config, baseUrl: "https://example.test/" }),
      /endpoint/,
    );
    assert.equal(request.mock.callCount(), 0);
    assert.equal(await callAI("system", "message", config), "ok");
    assert.equal(request.mock.callCount(), 1);
  });
}
