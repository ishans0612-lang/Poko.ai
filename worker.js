const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === "/health") {
      return Response.json(
        { status: "POKO backend online" },
        { headers: corsHeaders }
      );
    }

    if (url.pathname !== "/api/chat" || request.method !== "POST") {
      return Response.json(
        { error: "Not found" },
        { status: 404, headers: corsHeaders }
      );
    }

    try {
      if (!env.AI_API_KEY || !env.AI_API_URL || !env.AI_MODEL) {
        throw new Error("AI backend is not configured.");
      }

      const body = await request.json();

      if (!Array.isArray(body.messages) || body.messages.length > 30) {
        return Response.json(
          { error: "Invalid messages" },
          { status: 400, headers: corsHeaders }
        );
      }

      const response = await fetch(env.AI_API_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.AI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: env.AI_MODEL,
          messages: body.messages,
          temperature: 0.7
        })
      });

      const data = await response.json();

      if (!response.ok) {
        return Response.json(
          { error: "AI provider request failed." },
          { status: response.status, headers: corsHeaders }
        );
      }

      return Response.json({
        reply: data.choices?.[0]?.message?.content || "No response received."
      }, { headers: corsHeaders });

    } catch (error) {
      return Response.json(
        { error: error.message || "Server error" },
        { status: 500, headers: corsHeaders }
      );
    }
  }
};
