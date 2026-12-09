import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  isAllowedRedirectUri,
  isCimdClientId,
  newSecret,
  parseCimdDocument,
  parseRegistration,
  pkceMatches,
  redirectMatches,
  sha256Hex,
} from "./core";

const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const CLAUDE_CIMD = "https://claude.ai/oauth/mcp-oauth-client-metadata";

describe("secrets", () => {
  it("are prefixed, long and random; stored as sha256", () => {
    const a = newSecret("wdat_");
    expect(a).toMatch(/^wdat_[A-Za-z0-9_-]{43}$/);
    expect(newSecret("wdat_")).not.toBe(a);
    expect(sha256Hex("x")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("PKCE S256", () => {
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  it("matches the verifier's hash", () => {
    expect(challenge).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(pkceMatches(verifier, challenge)).toBe(true);
  });

  it("rejects another verifier, a short one or a plain challenge", () => {
    expect(pkceMatches(`${verifier.slice(0, -1)}x`, challenge)).toBe(false);
    expect(pkceMatches("short", challenge)).toBe(false);
    expect(pkceMatches(verifier, verifier)).toBe(false);
  });
});

describe("redirect URIs", () => {
  it("https, or http on the loopback; never fragments or credentials", () => {
    for (const ok of [CLAUDE_CALLBACK, "http://localhost:3118/callback", "http://127.0.0.1/callback"]) {
      expect(isAllowedRedirectUri(ok), ok).toBe(true);
    }
    for (const bad of [
      "http://evil.com/cb",
      "https://claude.ai/cb#frag",
      "https://user:pass@claude.ai/cb",
      "javascript:alert(1)",
      "claude://callback",
      "not a url",
      42,
    ]) {
      expect(isAllowedRedirectUri(bad), String(bad)).toBe(false);
    }
  });

  it("exact match, except the loopback port", () => {
    expect(redirectMatches([CLAUDE_CALLBACK], CLAUDE_CALLBACK)).toBe(true);
    expect(redirectMatches([CLAUDE_CALLBACK], `${CLAUDE_CALLBACK}/x`)).toBe(false);
    expect(redirectMatches([CLAUDE_CALLBACK], "https://claude.ai/api/mcp/auth_callback?x=1")).toBe(false);
    expect(redirectMatches(["http://localhost/callback"], "http://localhost:51234/callback")).toBe(true);
    expect(redirectMatches(["http://localhost/callback"], "http://localhost:51234/other")).toBe(false);
    expect(redirectMatches(["http://localhost/callback"], "http://127.0.0.1:51234/callback")).toBe(false);
    expect(redirectMatches(["https://a.example/cb"], "https://a.example:8443/cb")).toBe(false);
  });
});

describe("Client ID Metadata Documents", () => {
  it("only Claude's own, over https", () => {
    expect(isCimdClientId(CLAUDE_CIMD)).toBe(true);
    expect(isCimdClientId("https://www.anthropic.com/client.json")).toBe(true);
    for (const bad of ["http://claude.ai/x", "https://claude.ai.evil.com/x", "https://evil.com/claude.ai", "https://claude.ai:444/x", "dcr_abc"]) {
      expect(isCimdClientId(bad), bad).toBe(false);
    }
  });

  it("the document names itself and has the redirect URIs", () => {
    const doc = { client_id: CLAUDE_CIMD, client_name: "Claude", redirect_uris: [CLAUDE_CALLBACK, "http://evil.com/x"] };
    expect(parseCimdDocument(CLAUDE_CIMD, JSON.stringify(doc))).toEqual({
      clientId: CLAUDE_CIMD,
      name: "Claude",
      redirectUris: [CLAUDE_CALLBACK],
    });
  });

  it("rejects another client_id, no redirect URIs, bad JSON or too big", () => {
    expect(parseCimdDocument(CLAUDE_CIMD, JSON.stringify({ client_id: "https://claude.ai/other", redirect_uris: [CLAUDE_CALLBACK] }))).toBeNull();
    expect(parseCimdDocument(CLAUDE_CIMD, JSON.stringify({ client_id: CLAUDE_CIMD, redirect_uris: [] }))).toBeNull();
    expect(parseCimdDocument(CLAUDE_CIMD, "{nope")).toBeNull();
    expect(parseCimdDocument(CLAUDE_CIMD, JSON.stringify({ client_id: CLAUDE_CIMD, redirect_uris: [CLAUDE_CALLBACK], pad: "x".repeat(20_000) }))).toBeNull();
  });
});

describe("Dynamic Client Registration", () => {
  it("public clients with good redirect URIs", () => {
    expect(parseRegistration({ client_name: "Claude", redirect_uris: [CLAUDE_CALLBACK, CLAUDE_CALLBACK] })).toEqual({
      name: "Claude",
      redirectUris: [CLAUDE_CALLBACK],
    });
    expect(parseRegistration({ redirect_uris: ["http://localhost/callback"], token_endpoint_auth_method: "none" })).toMatchObject({
      name: "Cliente MCP",
    });
  });

  it("rejects bad or missing redirect URIs and confidential clients", () => {
    for (const bad of [
      null,
      {},
      { redirect_uris: [] },
      { redirect_uris: ["http://evil.com/cb"] },
      { redirect_uris: Array.from({ length: 6 }, (_, i) => `https://a.example/${i}`) },
      { redirect_uris: [CLAUDE_CALLBACK], token_endpoint_auth_method: "client_secret_basic" },
    ]) {
      expect(parseRegistration(bad), JSON.stringify(bad)).toHaveProperty("error");
    }
  });
});
