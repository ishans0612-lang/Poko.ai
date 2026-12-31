// worker.js — POKO AI Backend

const corsHeaders = {
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "*")
      .split(",").map(x => x.trim());

    const permitted = allowed.includes("*") || allowed.includes(origin);
    const corsOrigin = allowed.includes("*") ? "*" : origin;

    if (!permitted) return json({ error: "Origin not allowed" }, 403);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { ...corsHeaders, "Access-Control-Allow-Origin": corsOrigin },
      });
    }

    const url = new URL(request.url);

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        status: "online",
        service: "POKO AI",
        aiConfigured: Boolean(env.AI_API_KEY && env.AI_API_URL && env.AI_MODEL),
      }, 200, corsOrigin);
    }

    if (url.pathname !== "/api/chat" || request.method !== "POST") {
      return json({ error: "Endpoint not found" }, 404, corsOrigin);
    }

    if (!env.AI_API_KEY || !env.AI_API_URL || !env.AI_MODEL) {
      return json({
        error: "AI is not configured yet. Add the server secrets first.",
        code: "AI_NOT_CONFIGURED",
      }, 503, corsOrigin);
    }

    try {
      const body = await request.json();
      const messages = body.messages;

      if (!Array.isArray(messages) || messages.length === 0) {
        return json({ error: "Messages are required." }, 400, corsOrigin);
      }

      if (messages.length > 30) {
        return json({ error: "Conversation is too long." }, 400, corsOrigin);
      }

      const safeMessages = messages
        .filter(m =>
          m &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string"
        )
        .map(m => ({
          role: m.role,
          content: m.content.slice(0, 12000),
        }));

      if (!safeMessages.length) {
        return json({ error: "No valid messages found." }, 400, corsOrigin);
      }

      const response = await fetch(env.AI_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${env.AI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.AI_MODEL,
          messages: [
            {
              role: "system",
              content: "You are POKO, a helpful, clear and thoughtful AI assistant. Give useful answers and format code in Markdown code blocks.",
            },
            ...safeMessages,
          ],
          temperature: 0.7,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        return json({
          error: "The AI provider returned an error.",
          providerStatus: response.status,
        }, 502, corsOrigin);
      }

      const reply = result.choices?.[0]?.message?.content;

      if (!reply) {
        return json({ error: "The AI provider returned an empty response." }, 502, corsOrigin);
      }

      return json({ reply }, 200, corsOrigin);

    } catch (error) {
      return json({ error: "Request failed. Please try again." }, 500, corsOrigin);
    }
  },
};
