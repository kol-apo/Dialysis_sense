import { LayoutGroup, motion } from "framer-motion";
import { Machine } from "@/lib/data";
import { band, BAND_LABEL, contributions, META, fmt, risk } from "@/lib/model";
import { AnimatedNumber, Badge, Sparkline, bandText, cn } from "./ui";

export function topDriver(m: Machine) {
  const c = contributions(m.x)[0];
  if (c.value < 0.4) return "Readings normal";
  return `${META[c.key].label} ${fmt(c.key, m.x[c.key])}${META[c.key].unit && !META[c.key].unit.startsWith("%") ? " " + META[c.key].unit : c.key === "vib_trend" ? "%" : ""}`;
}

export default function BayStrip({ machines, selected, onSelect, liveId }: { machines: Machine[]; selected: number; onSelect: (id: number) => void; liveId: number | null }) {
  const sorted = [...machines].sort((a, b) => risk(b.x) - risk(a.x));
  return (
    <LayoutGroup>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {sorted.map((m, i) => {
          const p = risk(m.x); const b = band(p); const sel = m.id === selected; const live = liveId === m.id;
          return (
            <motion.button layout key={m.id} onClick={() => onSelect(m.id)}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ layout: { type: "spring", stiffness: 380, damping: 34 }, opacity: { delay: i * 0.04 }, y: { delay: i * 0.04 } }}
              whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }}
              className={cn(
                "group relative flex min-h-[176px] flex-col rounded-2xl border bg-surface p-4 text-left transition-colors duration-300",
                b === "high" ? "border-high/40" : b === "watch" ? "border-watch/35" : "border-line",
                sel && "ring-2 ring-ink/80 ring-offset-2 ring-offset-bg",
              )}>
              {b === "high" && <span className="pointer-events-none absolute inset-0 rounded-2xl bg-high/[0.045]" />}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="whitespace-nowrap text-[14px] font-medium">Machine {m.id}</div>
                  <div className="truncate text-[12px] text-muted" title={m.model}>{m.model}</div>
                </div>
                {live ? (
                  <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-accent/15 px-2 text-[11px] font-medium text-accent ring-1 ring-inset ring-accent/30">
                    <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-accent text-accent" />LIVE
                  </span>
                ) : <Badge band={b}>{BAND_LABEL[b]}</Badge>}
              </div>
              <AnimatedNumber value={Math.round(p * 100)} suffix="%" className={cn("mt-3 text-[34px] font-medium leading-none tracking-[-0.02em]", bandText[b])} />
              <Sparkline values={m.hist} band={b} className="mt-3" />
              <div className="mt-auto pt-2 text-[12px] leading-snug text-muted">{topDriver(m)}</div>
            </motion.button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
