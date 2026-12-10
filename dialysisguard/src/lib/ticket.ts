import { Machine } from "./data";
import { FAULTS, FaultId, Readings, contributions, META, fmt, HEALTHY, risk, band } from "./model";

export type Ticket = {
  alert: string;
  title: string; priority: "High" | "Medium" | "Low"; likely_cause: string;
  checks: string[]; parts: string[]; slot: string; notes: string;
};

export function biggestChange(m: Machine, f: FaultId | null): string {
  const x = m.x;
  if (f === "pump" || !f) {
    const under = Math.round((1 - m.data.flowActual / m.data.flowSet) * 100);
    const base = x.vib_trend > 5 ? `pump vibration up ${Math.round(x.vib_trend)}% on its 4-week average` : `pump vibration at ${fmt("vib", x.vib)} mm/s`;
    return under >= 3 ? `${base}, blood flow ${under}% under its setting` : base;
  }
  if (f === "pressure") return `venous pressure drift at ${fmt("press_var", x.press_var)} mmHg (healthy ${HEALTHY.press_var})`;
  return `dialysate temperature swinging ±${fmt("temp_dev", x.temp_dev)} °C`;
}

export function templateTicket(m: Machine, f: FaultId | null, slot: string): Ticket {
  const p = risk(m.x); const b = band(p);
  const fault = FAULTS[f ?? "pump"];
  const when = b === "high" ? "within 48 hours" : "this week";
  return {
    alert: `Machine ${m.id}: ${biggestChange(m, f)}. Likely ${fault.name.toLowerCase()}. Check ${when}; ${Math.round(p * 100)}% chance of failure in 7 days.`,
    title: `${fault.name}, Machine ${m.id} (${m.model})`,
    priority: b === "high" ? "High" : b === "watch" ? "Medium" : "Low",
    likely_cause: `${fault.name} (likely, not certain)`,
    checks: fault.checks, parts: fault.parts, slot,
    notes: "Take the machine out of service and isolate power before opening it.",
  };
}

// The AI ticket is written by the Vercel function in api/write-ticket.ts.
// If it isn't configured (no ANTHROPIC_API_KEY), the call fails and the template ticket stays.
export const aiAvailable = true;

export async function aiTicket(m: Machine, f: FaultId | null, slot: string, language: string): Promise<Ticket> {
  if (!aiAvailable) throw new Error("AI not connected");
  const x: Readings = m.x;
  const payload = {
    language,
    machine: { id: m.id, model: m.model, age: m.age, source: m.src, hours: m.hours },
    readings: Object.fromEntries(Object.entries(x).map(([k, v]) => [META[k as keyof Readings].label, `${v} ${META[k as keyof Readings].unit} (healthy ${HEALTHY[k as keyof Readings]})`])),
    machine_data: { blood_flow: `${m.data.flowActual} vs set ${m.data.flowSet} mL/min`, dialysate_temp: `${m.data.temp} °C`, conductivity: `${m.data.cond} mS/cm`, venous_pressure: `${m.data.ven} mmHg`, self_test: m.data.selfTest },
    risk_percent: Math.round(risk(x) * 100), band: band(risk(x)),
    top_drivers: contributions(x).slice(0, 3).map((c) => `${META[c.key].label} ${c.value.toFixed(2)}`),
    fault: FAULTS[f ?? "pump"].name, slot,
  };
  const res = await fetch("/api/write-ticket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`AI ${res.status}`);
  const j = await res.json();
  const t = j.ticket ?? {};
  if (typeof j.alert !== "string" || !Array.isArray(t.checks)) throw new Error("Bad AI response");
  return {
    alert: String(j.alert), title: String(t.title ?? ""), priority: (["High", "Medium", "Low"].includes(t.priority) ? t.priority : "Medium"),
    likely_cause: String(t.likely_cause ?? ""), checks: t.checks.slice(0, 5).map(String), parts: (t.parts ?? []).slice(0, 3).map(String),
    slot: String(t.slot ?? slot), notes: String(t.notes ?? ""),
  };
}

export const ticketText = (t: Ticket) =>
  `${t.alert}\n\n${t.title}\nPriority: ${t.priority}\nLikely cause: ${t.likely_cause}\nBook for: ${t.slot}\n\nChecks:\n${t.checks.map((c, i) => `${i + 1}. ${c}`).join("\n")}\n\nParts: ${t.parts.join("; ")}\n\nSafety: ${t.notes}`;
