// Only the synthetic ambiguity exercise can use remote guidance.
async function advise({
  key = process.env.OPENAI_API_KEY,
  request = fetch,
} = {}) {
  const local = {
    source: "local",
    message:
      "Ask whether amount represents the full item price in INR. If confirmed, publish the approved unitPrice alias with x-resilix-from set to price and x-unit set to INR.",
  };
  if (!key) return local;
  try {
    const response = await request("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: AbortSignal.timeout(12000),
      headers: {
        authorization: "Bearer " + key,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.RESILIX_AI_MODEL || "gpt-4.1-mini",
        store: false,
        instructions:
          "Suggest a potential review pair for the catalog. Reply only amount:price or unknown. This is a hypothesis for human review.",
        input:
          "Removed price (number, INR). Added amount (number, INR). No rename declaration.",
      }),
    });
    if (!response.ok) return local;
    const result = await response.json();
    const token = result.output
      ?.flatMap((i) => i.content || [])
      .find((i) => i.type === "output_text")
      ?.text?.trim();
    if (token === "amount:price")
      return {
        source: "ai",
        message: "AI suggests reviewing amount → price. " + local.message,
      };
    if (token === "unknown")
      return {
        source: "ai",
        message:
          "AI could not identify a mapping. Confirm the meaning with the provider.",
      };
  } catch {
    return local;
  }
  return local;
}
module.exports = { advise };
