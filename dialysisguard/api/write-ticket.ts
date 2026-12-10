// Vercel serverless function: writes the alert and repair ticket with Claude.
// The dashboard calls POST /api/write-ticket with the machine's readings.
// Requires the ANTHROPIC_API_KEY environment variable (set it in Vercel → Project → Settings → Environment Variables).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

const TicketSchema = z.object({
  alert: z.string().describe("1-2 sentences: start with the machine name, cite the biggest change with its number, give the likely cause and a deadline"),
  ticket: z.object({
    title: z.string().describe("short"),
    priority: z.enum(["High", "Medium", "Low"]),
    likely_cause: z.string().describe("say it is likely, not certain"),
    checks: z.array(z.string()).describe("3 to 5 short ordered checks"),
    parts: z.array(z.string()).describe("1 to 3 parts"),
    slot: z.string().describe("the proposed slot, unchanged"),
    notes: z.string().describe("one safety sentence"),
  }),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function POST(req: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "AI not configured" }, 503);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const language = typeof input.language === "string" && input.language ? input.language : "English";
  const system = `You assist a biomedical engineer in a hospital haemodialysis unit in Rwanda. Many machines are imported, second-hand and of mixed brands, and service manuals are often missing.
Write in ${language}. Keep machine names, numbers and units unchanged. Do not invent readings. Do not give medical advice about patients. Say causes are likely, not certain.
From the machine data you are given, write a short alert and a repair ticket. Give 3 to 5 ordered checks and 1 to 3 parts. Keep the proposed slot unchanged.`;

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(TicketSchema) },
      system,
      messages: [{ role: "user", content: JSON.stringify(input) }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return json({ error: "AI declined" }, 502);
    return json(response.parsed_output);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "AI busy, try again" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "AI key rejected" }, 502);
    if (e instanceof Anthropic.APIError) return json({ error: `AI ${e.status ?? "error"}` }, 502);
    return json({ error: "AI unavailable" }, 502);
  }
}
