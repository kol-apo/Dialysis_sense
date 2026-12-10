// Lovable Cloud edge function: writes the alert and repair ticket with Lovable AI.
// The dashboard calls POST {VITE_SUPABASE_URL}/functions/v1/write-ticket with the machine's readings.
// Requires the LOVABLE_API_KEY secret (set automatically when Lovable AI is enabled).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const input = await req.json();
    const system = `You assist a biomedical engineer in a hospital haemodialysis unit in Rwanda. Many machines are imported, second-hand and of mixed brands, and service manuals are often missing.
Write in ${input.language || "English"}. Keep machine names, numbers and units unchanged. Do not invent readings. Do not give medical advice about patients. Say causes are likely, not certain.
Return ONLY a JSON object: {"alert": "1-2 sentences: start with the machine name, cite the biggest change with its number, give the likely cause and a deadline", "ticket": {"title": "short", "priority": "High|Medium|Low", "likely_cause": "say it is likely, not certain", "checks": ["3 to 5 short ordered checks"], "parts": ["1 to 3 parts"], "slot": "the proposed slot, unchanged", "notes": "one safety sentence"}}`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: system },
          { role: "user", content: JSON.stringify(input) },
        ],
      }),
    });
    if (!res.ok) return new Response(JSON.stringify({ error: `AI ${res.status}` }), { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
    const data = await res.json();
    let text: string = data.choices?.[0]?.message?.content ?? "";
    text = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return new Response(JSON.stringify(parsed), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
