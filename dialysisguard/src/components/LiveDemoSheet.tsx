import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, Smartphone, X, Activity } from "lucide-react";
import { Btn, cn } from "./ui";
import { LinkStatus } from "@/lib/live";

export default function LiveDemoSheet({ open, onClose, url, status, phoneLive, rate, simulating, setSimulating }: {
  open: boolean; onClose: () => void; url: string; status: LinkStatus; phoneLive: boolean; rate: number;
  simulating: boolean; setSimulating: (v: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} };
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.aside role="dialog" aria-label="Live sensor demo"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[92vh] overflow-y-auto rounded-t-3xl border border-line bg-surface p-6 shadow-2xl sm:inset-y-3 sm:left-auto sm:right-3 sm:w-[420px] sm:rounded-3xl"
            initial={{ y: 40, opacity: 0, x: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}>
            <div className="flex items-start justify-between">
              <div>
                <div className="num text-[11px] uppercase tracking-[0.14em] text-dim">Live demo</div>
                <h2 className="mt-1 text-[22px] font-medium tracking-[-0.02em]">Turn a phone into the sensor</h2>
              </div>
              <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-raised hover:text-ink" aria-label="Close"><X size={18} /></button>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              The phone's motion sensor stands in for the clip-on vibration sensor on Machine 3. It sends readings the same way the real kit would, over MQTT.
            </p>

            <div className="mt-6 grid place-items-center rounded-2xl border border-line bg-white p-6">
              <QRCodeSVG value={url} size={196} level="M" bgColor="#ffffff" fgColor="#0f1211" />
            </div>
            <div className="mt-3 flex items-center gap-2">
              <code className="num min-w-0 flex-1 truncate rounded-xl bg-raised px-3 py-2.5 text-[12px] text-muted">{url}</code>
              <Btn onClick={copy} className="h-10 w-10 shrink-0 px-0" title="Copy link">{copied ? <Check size={16} /> : <Copy size={16} />}</Btn>
            </div>

            <ol className="mt-6 space-y-3 text-[14px]">
              {["Scan the code with any phone", "Tap Start sensor and allow motion access", "Shake the phone. Watch Machine 3's risk climb"].map((s, i) => (
                <li key={s} className="flex gap-3"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-raised text-[12px] text-muted">{i + 1}</span>{s}</li>
              ))}
            </ol>

            <div className={cn("mt-6 flex items-center gap-3 rounded-2xl border p-4 transition-colors duration-300", phoneLive ? "border-accent/40 bg-accent/[0.07]" : "border-line")}>
              <span className={cn("grid h-10 w-10 place-items-center rounded-xl", phoneLive ? "bg-accent text-accent-ink" : "bg-raised text-muted")}><Smartphone size={18} /></span>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">{phoneLive ? (simulating ? "Simulated sensor running" : "Phone connected") : "Waiting for a phone…"}</div>
                <div className="text-[12px] text-muted">
                  {phoneLive ? <>Receiving <span className="num">{rate}</span> readings a second</> : status === "online" ? "Link ready" : status === "connecting" ? "Connecting the live link…" : "Live link offline. Check Wi-Fi, or use the simulation below"}
                </div>
              </div>
              <span className={cn("h-2.5 w-2.5 rounded-full", phoneLive ? "pulse-dot bg-accent text-accent" : status === "online" ? "bg-accent/60" : "bg-dim")} />
            </div>

            <button onClick={() => setSimulating(!simulating)}
              className="mt-3 flex w-full items-center justify-between rounded-2xl border border-line px-4 py-3 text-left text-[13px] transition hover:bg-raised">
              <span className="flex items-center gap-2 text-muted"><Activity size={15} />No phone? Simulate the vibration</span>
              <span className={cn("relative h-6 w-10 rounded-full transition-colors", simulating ? "bg-accent" : "bg-line")}>
                <motion.span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" animate={{ left: simulating ? 18 : 2 }} transition={{ type: "spring", stiffness: 500, damping: 32 }} />
              </span>
            </button>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
