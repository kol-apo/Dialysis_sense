import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Copy, Sparkles, Wrench } from "lucide-react";
import { Machine, booking, DAYS, TIMES, todayIndex } from "@/lib/data";
import { FAULTS, FaultId, META, band, contributions, risk } from "@/lib/model";
import { Ticket, aiAvailable, ticketText } from "@/lib/ticket";
import { Btn, Panel, cn } from "./ui";

export function WhyFlagged({ m, fault }: { m: Machine; fault: FaultId | null }) {
  const c = contributions(m.x);
  const max = Math.max(0.5, ...c.map((x) => x.value));
  const b = band(risk(m.x));
  return (
    <Panel title="Why it was flagged">
      <div className="space-y-2.5">
        {c.slice(0, 3).map((x, i) => (
          <div key={x.key} className="grid grid-cols-[minmax(0,150px)_1fr_44px] items-center gap-3 text-[13px] sm:grid-cols-[170px_1fr_48px]">
            <span className="truncate text-muted">{META[x.key].label}</span>
            <div className="h-2 overflow-hidden rounded-full bg-raised">
              <motion.div className={cn("h-full rounded-full", i === 0 && b !== "low" ? (b === "high" ? "bg-high" : "bg-watch") : "bg-dim/70")}
                animate={{ width: `${Math.max(0, (x.value / max) * 100)}%` }} transition={{ type: "spring", stiffness: 140, damping: 24 }} />
            </div>
            <span className="num text-right text-[12px] text-muted">{x.value.toFixed(2)}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-xl bg-raised p-4 text-[13px] leading-relaxed">
        {fault ? (
          <><span className="font-medium">Likely cause: {FAULTS[fault].name}.</span>{" "}
            <span className="text-muted">Based on {FAULTS[fault].keys.map((k) => META[k].label.toLowerCase()).join(", ")}{fault === "pump" && m.data.flowActual < m.data.flowSet * 0.97 ? `, and blood flow ${Math.round((1 - m.data.flowActual / m.data.flowSet) * 100)}% under its setting` : ""}. An engineer should confirm.</span></>
        ) : <span className="text-muted">No reading stands out. Keep the routine service schedule.</span>}
      </div>
    </Panel>
  );
}

export function TicketPanel({ ticket, source, onAI, loading, error, lang, setLang, onRepair, canRepair }: {
  ticket: Ticket; source: "template" | "ai"; onAI: () => void; loading: boolean; error: string | null;
  lang: string; setLang: (l: string) => void; onRepair: () => void; canRepair: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(ticketText(ticket)); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} };
  const pr = ticket.priority === "High" ? "high" : ticket.priority === "Medium" ? "watch" : "low";
  return (
    <Panel title="Alert and repair ticket" right={
      <div className="flex items-center gap-2">
        <div className="flex rounded-xl border border-line p-0.5 text-[12px]">
          {["English", "Kinyarwanda", "Français"].map((l) => (
            <button key={l} onClick={() => setLang(l)} className={cn("relative rounded-[10px] px-2.5 py-1.5 transition-colors", lang === l ? "text-bg" : "text-muted hover:text-ink")}>
              {lang === l && <motion.span layoutId="lang" className="absolute inset-0 rounded-[10px] bg-ink" transition={{ type: "spring", stiffness: 450, damping: 34 }} />}
              <span className="relative">{l}</span>
            </button>
          ))}
        </div>
      </div>}>
      <AnimatePresence mode="wait">
        <motion.div key={ticket.alert + source} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
          <p className={cn("border-l-[3px] pl-4 text-[15px] leading-relaxed", pr === "high" ? "border-high" : pr === "watch" ? "border-watch" : "border-dim")}>
            {ticket.alert}
          </p>
          <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-[14px] font-medium">{ticket.title}</div>
            <span className="text-[13px] text-muted">Book for <span className="font-medium text-ink">{ticket.slot}</span></span>
          </div>
          <ol className="mt-3 space-y-1.5 text-[14px]">
            {ticket.checks.map((c, i) => (
              <li key={i} className="flex gap-3"><span className="num w-4 shrink-0 text-dim">{i + 1}</span><span>{c}</span></li>
            ))}
          </ol>
          <details className="mt-3 text-[13px] text-muted">
            <summary className="cursor-pointer select-none text-dim hover:text-ink">Parts and safety</summary>
            <div className="mt-2 space-y-1"><div>Parts: {ticket.parts.join("; ")}</div><div>Safety: {ticket.notes}</div></div>
          </details>
        </motion.div>
      </AnimatePresence>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Btn variant="solid" onClick={onAI} disabled={loading}>
          <Sparkles size={15} className={loading ? "animate-pulse" : ""} />{loading ? "Writing…" : "Write with AI"}
        </Btn>
        <Btn onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy ticket"}</Btn>
        <Btn variant="primary" onClick={onRepair} disabled={!canRepair}><Wrench size={15} />Mark repaired</Btn>
      </div>
      {(error || source === "ai") && (
        <p className="mt-3 text-[12px] text-dim">{error ? error : "Written by AI from the model's output. Check before acting."}</p>
      )}
    </Panel>
  );
}

export function RepairSlots({ m, rec, deadline }: { m: Machine; rec: { day: number; slot: number; label: string }; deadline: string }) {
  const today = todayIndex();
  return (
    <Panel title="Repair slot that protects patient sessions">
      <p className="mb-4 text-[13px] text-muted">
        Recommended: <span className="font-medium text-ink">{rec.label}</span> ({deadline}). No patient is booked on Machine {m.id} then, so no session is cancelled.
      </p>
      <div className="grid grid-cols-[52px_repeat(6,minmax(0,1fr))] gap-1.5 text-[12px]">
        <span />
        {DAYS.map((d, i) => (
          <span key={d} className={cn("pb-1 text-center", i === today ? "font-medium text-ink" : "text-dim")}>{d}{i === today && <span className="ml-1 text-accent">·</span>}</span>
        ))}
        {TIMES.map((t, s) => (
          <div key={t} className="contents">
            <span className="num flex items-center text-[11px] text-dim">{t}</span>
            {DAYS.map((_, d) => {
              const b = booking(m.id, d, s); const isRec = rec.day === d && rec.slot === s;
              return (
                <motion.div key={d} layout title={b ? `Patient ${b}` : "Free"} className={cn("flex h-9 items-center justify-center rounded-lg text-[12px] transition-colors duration-300",
                  isRec ? "bg-accent font-medium text-accent-ink" : b ? "bg-line" : "")}>
                  {isRec ? "Repair" : ""}
                </motion.div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-2 text-[12px] text-dim"><span className="h-2.5 w-2.5 rounded bg-line" />Patient booked (sample data)</p>
    </Panel>
  );
}
