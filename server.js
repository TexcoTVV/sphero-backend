/*
  Sphero Backend Proxy
  ---------------------
  Tiny Express server that sits between Roblox (HttpService) and the Anthropic API.
  Roblox sends { model, max_tokens, system, messages } -> this forwards to Anthropic
  using the real API key (kept in an environment variable, never in code) -> returns
  Anthropic's response back to Roblox untouched.

  This also includes a basic shared-secret check so randoms can't hit your endpoint
  and burn your API credits - Roblox sends a header that must match SHARED_SECRET.
*/

const express = require("express");
const app = express();

app.use(express.json({ limit: "1mb" }));

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const SHARED_SECRET = process.env.SHARED_SECRET; // set this to something random, share only with your Roblox script
const PORT = process.env.PORT || 3000;

if (!ANTHROPIC_API_KEY) {
  console.error("FATAL: ANTHROPIC_API_KEY environment variable is not set.");
  process.exit(1);
}

app.get("/", (req, res) => {
  res.send("Sphero backend is running.");
});

app.post("/sphero/chat", async (req, res) => {
  try {
    // Basic auth check - reject anything without the correct shared secret
    if (SHARED_SECRET && req.headers["x-sphero-secret"] !== SHARED_SECRET) {
      return res.status(401).json({ error: "unauthorized" });
    }

    const { model, max_tokens, system, messages } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "messages array is required" });
    }

    const anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: model || "claude-sonnet-4-6",
        max_tokens: max_tokens || 300,
        system: system,
        messages: messages,
      }),
    });

    const data = await anthropicResponse.json();

    if (!anthropicResponse.ok) {
      console.error("Anthropic API error:", data);
      return res.status(anthropicResponse.status).json(data);
    }

    return res.status(200).json(data);
  } catch (err) {
    console.error("Backend error:", err);
    return res.status(500).json({ error: "internal_server_error" });
  }
});

app.listen(PORT, () => {
  console.log(`Sphero backend listening on port ${PORT}`);
});
