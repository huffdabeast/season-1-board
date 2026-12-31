const emptyState = () => ({
  days: {},
  fundHolder: "",
  friends: [
    { name: "", contact: "" },
    { name: "", contact: "" },
    { name: "", contact: "" }
  ]
});

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*"
    }
  });
}

function sanitize(body) {
  const src = body && typeof body === "object" ? body : {};
  const days = src.days && typeof src.days === "object" && !Array.isArray(src.days) ? src.days : {};
  const friendsIn = Array.isArray(src.friends) ? src.friends : [];
  const friends = [0, 1, 2].map((i) => {
    const f = friendsIn[i] || {};
    return {
      name: String(f.name || "").slice(0, 80),
      contact: String(f.contact || "").slice(0, 120)
    };
  });
  return {
    days,
    fundHolder: String(src.fundHolder || "").slice(0, 80),
    friends
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/state") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-methods": "GET, PUT, OPTIONS",
            "access-control-allow-headers": "content-type, x-board-key",
            "access-control-max-age": "86400"
          }
        });
      }
      if (request.method === "GET") {
        const raw = await env.BOARD.get("state");
        if (!raw) return json(emptyState());
        try {
          return json(sanitize(JSON.parse(raw)));
        } catch {
          return json(emptyState());
        }
      }
      if (request.method === "PUT") {
        const key = request.headers.get("x-board-key") || "";
        if (!key) return json({ error: "missing key" }, 401);
        const stored = await env.BOARD.get("write-key");
        if (!stored) {
          await env.BOARD.put("write-key", key);
        } else if (stored !== key) {
          return json({ error: "forbidden" }, 403);
        }
        let body;
        try {
          body = await request.json();
        } catch {
          return json({ error: "invalid json" }, 400);
        }
        const state = sanitize(body);
        await env.BOARD.put("state", JSON.stringify(state));
        return json({ ok: true });
      }
      return json({ error: "method not allowed" }, 405);
    }
    return env.ASSETS.fetch(request);
  }
};
