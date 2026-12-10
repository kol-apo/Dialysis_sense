import { motion } from "framer-motion";
import { Radio } from "lucide-react";
import { Machine } from "@/lib/data";
import { band, BAND_LABEL, FEATURES, HEALTHY, Key, META, fmt, risk } from "@/lib/model";
import { AnimatedNumber, Badge, Panel, bandBg, bandText, cn } from "./ui";
import LiveWave from "./LiveWave";

function Slider({ k, value, onChange, disabled, live }: { k: Key; value: number; onChange: (v: number) => void; disabled?: boolean; live?: boolean }) {
  const m = META[k];
  const pct = ((value - m.min) / (m.max - m.min)) * 100;
  const off = Math.abs(value - HEALTHY[k]) > (m.max - m.min) * 0.15;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label className="flex items-center gap-2 text-[13px] text-muted">
          {m.label}
          {live && <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-accent"><Radio size={10} />LIVE</span>}
        </label>
        <span className={cn("num text-[14px] transition-colors", off ? "text-ink" : "text-muted")}>{fmt(k, value)}<span className="ml-1 text-[12px] text-dim">{k === "vib_trend" ? "%" : m.unit}</span></span>
      </div>
      <input type="range" className="dg" min={m.min} max={m.max} step={m.step} value={value} disabled={disabled}
        aria-label={m.label} style={{ ["--pct" as string]: `${pct}%` }}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
      <div className="text-[12px] text-dim">Healthy <span className="num">{HEALTHY[k]}{k === "vib_trend" ? "%" : m.unit ? " " + m.unit : ""}</span></div>
    </div>
  );
}

type Row = { label: string; value: string; normal: string; state: "ok" | "watch" | "high" };
function dataRows(m: Machine): Row[] {
  const d = m.data, x = m.x;
  const under = Math.abs(1 - d.flowActual / d.flowSet);
  return [
    { label: "Blood pump flow", value: `${d.flowActual} / set ${d.flowSet} mL/min`, normal: "matches setting", state: under > 0.05 ? "watch" : "ok" },
    { label: "Dialysate flow", value: `${d.dialFlow} mL/min`, normal: "~500 as set", state: "ok" },
    { label: "Dialysate temperature", value: `${d.temp.toFixed(1)} °C${x.temp_dev > 0.5 ? ` ±${x.temp_dev.toFixed(1)}` : ""}`, normal: "35.5–37.5 °C", state: x.temp_dev > 0.5 ? "watch" : "ok" },
    { label: "Conductivity", value: `${d.cond.toFixed(1)} mS/cm`, normal: "13.5–14.5", state: "ok" },
    { label: "Arterial pressure", value: `${d.art} mmHg`, normal: "−50 to −250", state: "ok" },
    { label: "Venous pressure", value: `${d.ven} mmHg`, normal: "50 to 250", state: d.ven > 250 || d.ven < 50 ? "watch" : "ok" },
    { label: "Transmembrane pressure", value: d.tmpOk ? "Within limits" : "Rising", normal: "within set limits", state: d.tmpOk ? "ok" : "watch" },
    { label: "Alarms this week", value: String(x.alarms), normal: "rare", state: x.alarms >= 5 ? "high" : x.alarms >= 2 ? "watch" : "ok" },
    { label: "Self-test", value: d.selfTest, normal: "pass first time", state: d.selfTest === "Pass" ? "ok" : "watch" },
  ];
}

export default function MachineDetail({ m, onChange, liveVib, liveHistory }: { m: Machine; onChange: (k: Key, v: number) => void; liveVib: number | null; liveHistory: React.MutableRefObject<number[]> }) {
  const p = risk(m.x); const b = band(p); const live = liveVib !== null;
  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-medium tracking-[-0.015em]">Machine {m.id} · {m.model}</h2>
            <p className="mt-1 text-[13px] text-muted">{m.age} years · {m.src.toLowerCase()} · <span className="num">{m.hours.toLocaleString()}</span> run hours since service</p>
          </div>
          <Badge band={b}>{BAND_LABEL[b]}</Badge>
        </div>
        <div className="mt-6 flex items-end gap-4">
          <AnimatedNumber value={p * 100} decimals={0} suffix="%" className={cn("text-[68px] font-medium leading-[0.9] tracking-[-0.04em] sm:text-[76px]", bandText[b])} />
          <p className="mb-2 max-w-[220px] text-[13px] leading-snug text-muted">Chance this machine fails within the next 7 days</p>
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-raised">
          <motion.div className={cn("h-full rounded-full", bandBg[b])} animate={{ width: `${Math.max(1.5, p * 100)}%` }} transition={{ type: "spring", stiffness: 120, damping: 22 }} />
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-dim"><span>0%</span><span>Watch 8%</span><span>High 30%</span><span>100%</span></div>
      </Panel>

      <Panel title="Readings this week" right={<span className="text-[12px] text-dim">Drag to try what-ifs</span>}>
        {live && (
          <div className="mb-5 rounded-xl border border-accent/30 bg-accent/[0.06] p-3">
            <div className="mb-2 flex items-center justify-between text-[12px]">
              <span className="flex items-center gap-2 font-medium text-accent"><span className="pulse-dot h-2 w-2 rounded-full bg-accent text-accent" />Live from phone sensor</span>
              <span className="num text-ink">{liveVib!.toFixed(1)} mm/s</span>
            </div>
            <LiveWave history={liveHistory} height={56} />
          </div>
        )}
        <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
          {FEATURES.map((k) => (
            <Slider key={k} k={k} value={m.x[k]} onChange={(v) => onChange(k, v)} disabled={live && (k === "vib" || k === "vib_trend")} live={live && k === "vib"} />
          ))}
        </div>
      </Panel>

      <Panel>
        <details>
        <summary className="flex cursor-pointer select-none items-center justify-between gap-3 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
          Machine data
          <span className="text-[13px] font-normal text-muted">
            {(() => { const n = dataRows(m).filter((r) => r.state !== "ok").length; return n ? `${n} of 9 outside normal · Show` : "All normal · Show"; })()}
          </span>
        </summary>
        <div className="mt-3 divide-y divide-line">
          {dataRows(m).map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
              <span className="flex items-center gap-2.5 text-muted">
                <span className={cn("h-1.5 w-1.5 rounded-full", r.state === "ok" ? "bg-accent" : r.state === "watch" ? "bg-watch" : "bg-high")} />
                {r.label}
              </span>
              <span className="text-right">
                <span className={cn("num", r.state === "ok" ? "text-ink" : r.state === "watch" ? "text-watch" : "text-high")}>{r.value}</span>
                <span className="ml-2 hidden text-[11px] text-dim sm:inline">normal {r.normal}</span>
              </span>
            </div>
          ))}
        </div>
        </details>
      </Panel>
    </div>
  );
}
