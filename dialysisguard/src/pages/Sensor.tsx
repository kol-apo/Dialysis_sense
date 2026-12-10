import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Play, Square, Vibrate, AlertTriangle } from "lucide-react";
import { LinkStatus, LiveLink, rmsToVib } from "@/lib/live";
import { SEED } from "@/lib/data";
import LiveWave from "@/components/LiveWave";
import { AnimatedNumber, cn } from "@/components/ui";

type Phase = "idle" | "running" | "denied" | "unsupported";

export default function Sensor() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const room = params.get("room");
  const machineId = Number(params.get("machine") || 3);
  const machine = SEED.find((m) => m.id === machineId) ?? SEED[2];

  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState<LinkStatus>("connecting");
  const [vib, setVib] = useState(1.4);
  const [sent, setSent] = useState(0);
  const link = useRef<LiveLink | null>(null);
  const samples = useRef<{ t: number; v: number }[]>([]);
  const history = useRef<number[]>([]);
  const smooth = useRef(1.4);
  const seq = useRef(0);
  const wake = useRef<any>(null);

  useEffect(() => { document.documentElement.classList.add("dark"); }, []);

  useEffect(() => {
    if (!room) return;
    const l = new LiveLink(room, false); l.onStatus = setStatus; l.start(); link.current = l;
    return () => l.stop();
  }, [room]);

  useEffect(() => {
    if (phase !== "running") return;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration;
      let dyn: number;
      if (a && a.x !== null && a.y !== null && a.z !== null) dyn = Math.hypot(a.x!, a.y!, a.z!);
      else { const g = e.accelerationIncludingGravity; if (!g || g.x === null) return; dyn = Math.abs(Math.hypot(g.x!, g.y!, g.z!) - 9.81); }
      const now = performance.now();
      samples.current.push({ t: now, v: dyn });
      while (samples.current.length && now - samples.current[0].t > 1000) samples.current.shift();
    };
    window.addEventListener("devicemotion", onMotion);
    const iv = setInterval(() => {
      const s = samples.current;
      const rms = s.length ? Math.sqrt(s.reduce((acc, x) => acc + x.v * x.v, 0) / s.length) : 0;
      smooth.current = smooth.current * 0.4 + rmsToVib(rms) * 0.6;
      const v = Math.round(smooth.current * 100) / 100;
      setVib(v);
      history.current.push(v); if (history.current.length > 300) history.current.splice(0, 100);
      link.current?.publish({ machine: machineId, vib: v, rms: Math.round(rms * 1000) / 1000, ts: Date.now(), seq: seq.current++ });
      setSent((n) => n + 1);
    }, 200);
    return () => { window.removeEventListener("devicemotion", onMotion); clearInterval(iv); };
  }, [phase, machineId]);

  const start = async () => {
    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) { setPhase("unsupported"); return; }
    try {
      const req = (DeviceMotionEvent as any).requestPermission;
      if (typeof req === "function") { const r = await req(); if (r !== "granted") { setPhase("denied"); return; } }
      try { wake.current = await (navigator as any).wakeLock?.request("screen"); } catch {}
      navigator.vibrate?.(30);
      setPhase("running");
    } catch { setPhase("denied"); }
  };
  const stop = () => { setPhase("idle"); try { wake.current?.release(); } catch {} };

  const level = vib > 4.8 ? "high" : vib > 3.2 ? "watch" : "ok";
  const color = level === "high" ? "rgb(var(--high))" : level === "watch" ? "rgb(var(--watch))" : "rgb(var(--accent))";
  const R = 112, C = 2 * Math.PI * R; const frac = Math.min(1, (vib - 0.5) / 7.5);

  if (!room) {
    return (
      <div className="grid min-h-full place-items-center bg-bg p-8 text-center">
        <div className="max-w-xs"><div className="text-[18px] font-medium">Open this from the dashboard</div>
          <p className="mt-2 text-[14px] text-muted">On the laptop, tap “See live demo” and scan the code. That links this phone to the right dashboard.</p></div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col bg-bg px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-accent"><span className="h-3.5 w-3.5 rounded-full border-[2.5px] border-white" /></span>
          <div className="leading-tight"><div className="text-[14px] font-semibold">DialysisGuard sensor</div><div className="text-[12px] text-muted">Machine {machine.id} · {machine.model}</div></div>
        </div>
        <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium ring-1 ring-inset",
          status === "online" ? "bg-accent/12 text-accent ring-accent/30" : "bg-raised text-muted ring-line")}>
          <span className={cn("h-1.5 w-1.5 rounded-full", status === "online" ? (phase === "running" ? "pulse-dot bg-accent text-accent" : "bg-accent") : "bg-dim")} />
          {status === "online" ? (phase === "running" ? "Sending" : "Linked") : status === "connecting" ? "Linking…" : "Offline"}
        </span>
      </header>

      <div className="relative mx-auto mt-8 grid h-[280px] w-[280px] place-items-center">
        <svg viewBox="0 0 280 280" className="absolute inset-0 -rotate-90">
          <circle cx="140" cy="140" r={R} fill="none" stroke="rgb(var(--line))" strokeWidth="10" />
          <motion.circle cx="140" cy="140" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
            strokeDasharray={C} animate={{ strokeDashoffset: C * (1 - (phase === "running" ? frac : 0)) }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        </svg>
        <div className="text-center">
          <AnimatedNumber value={phase === "running" ? vib : 0} decimals={1} className="text-[64px] font-medium leading-none tracking-[-0.04em]" />
          <div className="mt-2 text-[13px] text-muted">mm/s pump vibration</div>
          <AnimatePresence>
            {phase === "running" && (
              <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className={cn("mt-3 text-[12px] font-medium", level === "high" ? "text-high" : level === "watch" ? "text-watch" : "text-accent")}>
                {level === "high" ? "Failing pump pattern" : level === "watch" ? "Rising vibration" : "Healthy pump"}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 flex justify-between text-[12px] text-muted"><span>Last 20 seconds</span><span className="num">{sent} readings sent</span></div>
        <LiveWave history={history} height={72} color={color.startsWith("rgb(var") ? undefined : color} />
      </div>

      <AnimatePresence>
        {(phase === "denied" || phase === "unsupported") && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="mt-4 flex gap-3 rounded-2xl border border-watch/30 bg-watch/[0.08] p-4 text-[13px]">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-watch" />
            <span>{phase === "denied" ? "Motion access was blocked. Allow motion access for this site in your browser settings, then tap Start again." : "This device has no motion sensor. Open this link on a phone."}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-auto pt-6">
        <p className="mb-4 flex items-center justify-center gap-2 text-center text-[13px] text-muted">
          <Vibrate size={15} />{phase === "running" ? "Shake to mimic a failing pump. Hold still for a healthy one." : "Place the phone like the clip-on sensor, then start."}
        </p>
        <motion.button whileTap={{ scale: 0.97 }} onClick={phase === "running" ? stop : start}
          className={cn("flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-medium transition-colors",
            phase === "running" ? "border border-line bg-surface text-ink" : "bg-accent text-accent-ink shadow-soft")}>
          {phase === "running" ? <><Square size={17} />Stop sensor</> : <><Play size={17} />Start sensor</>}
        </motion.button>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-dim">Demo: this phone's motion sensor stands in for the clip-on vibration sensor. Only a vibration number is sent, nothing else.</p>
      </div>
    </div>
  );
}
