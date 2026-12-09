/// <reference path="../pb_data/types.d.ts" />

/**
 * OAuth for the Claude connector (MCP at /api/mcp): WeDo is its own
 * authorization server. Nothing here is readable through the API: the app
 * writes and reads it with the service account, and the delicate steps
 * (using a code once, issuing and rotating tokens) are routes in pb_hooks,
 * in transactions. Codes and tokens are stored only as their sha256. Their
 * expiry is set and checked by PocketBase's own clock (`@now`).
 *
 * - oauth_clients: clients registered with Dynamic Client Registration
 *   (RFC 7591). Clients with a Client ID Metadata Document (an https URL as
 *   client_id) aren't stored: their document is read when they authorize.
 * - oauth_codes: authorization codes (PKCE S256), one use, 5 minutes.
 * - oauth_tokens: one row per connection (grant): the current access token
 *   (1 hour) and refresh token (60 days, rotated on every use).
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const hash = (name, required = true) => ({
      name,
      type: "text",
      required,
      min: required ? 64 : 0,
      max: 64,
      pattern: required ? "^[0-9a-f]{64}$" : "^([0-9a-f]{64})?$",
    });
    const created = { name: "created", type: "autodate", onCreate: true, onUpdate: false };
    const updated = { name: "updated", type: "autodate", onCreate: true, onUpdate: true };

    const clients = new Collection({
      type: "base",
      name: "oauth_clients",
      fields: [
        { name: "client_id", type: "text", required: true, min: 16, max: 64, pattern: "^[A-Za-z0-9_-]+$" },
        { name: "client_name", type: "text", max: 100 },
        // The exact redirect URIs it registered (JSON array of strings).
        { name: "redirect_uris", type: "json", required: true, maxSize: 4000 },
        created,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_oauth_clients_id ON oauth_clients (client_id)"],
    });
    app.save(clients);

    const codes = new Collection({
      type: "base",
      name: "oauth_codes",
      fields: [
        hash("code_hash"),
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        // A DCR id or a CIMD URL.
        { name: "client_id", type: "text", required: true, min: 1, max: 500 },
        { name: "client_name", type: "text", max: 100 },
        { name: "redirect_uri", type: "text", required: true, min: 1, max: 500 },
        // PKCE S256: base64url(sha256(verifier)), 43 characters.
        { name: "code_challenge", type: "text", required: true, min: 43, max: 43, pattern: "^[A-Za-z0-9_-]{43}$" },
        { name: "scope", type: "text", max: 200 },
        { name: "resource", type: "text", max: 500 },
        // Set by pb_hooks on create (now + 5 minutes), whatever is sent.
        { name: "expires_at", type: "date" },
        { name: "used_at", type: "date" },
        created,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_oauth_codes_hash ON oauth_codes (code_hash)"],
    });
    app.save(codes);

    const tokens = new Collection({
      type: "base",
      name: "oauth_tokens",
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "client_id", type: "text", required: true, min: 1, max: 500 },
        // Shown in Ajustes › Conexiones («Claude»).
        { name: "client_name", type: "text", max: 100 },
        { name: "scope", type: "text", max: 200 },
        hash("access_hash"),
        hash("refresh_hash"),
        { name: "access_expires_at", type: "date", required: true },
        { name: "refresh_expires_at", type: "date", required: true },
        { name: "last_used_at", type: "date" },
        { name: "revoked_at", type: "date" },
        created,
        updated,
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_oauth_tokens_access ON oauth_tokens (access_hash)",
        "CREATE UNIQUE INDEX idx_oauth_tokens_refresh ON oauth_tokens (refresh_hash)",
        "CREATE INDEX idx_oauth_tokens_user ON oauth_tokens (user)",
      ],
    });
    app.save(tokens);
  },
  (app) => {
    for (const name of ["oauth_tokens", "oauth_codes", "oauth_clients"]) {
      app.delete(app.findCollectionByNameOrId(name));
    }
  },
);
