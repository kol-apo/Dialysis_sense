import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Moon, Radio, RotateCcw, FastForward, Sun, Smartphone } from "lucide-react";
import { Machine, avg4, cloneSeed, recommendSlot, repair, simulateWeek } from "@/lib/data";
import { band, Key, likelyFault, risk, Readings } from "@/lib/model";
import { LinkStatus, LiveLink, Packet, makeRoom } from "@/lib/live";
import { Ticket, aiTicket, templateTicket } from "@/lib/ticket";
import BayStrip from "@/components/BayStrip";
import MachineDetail from "@/components/MachineDetail";
import { RepairSlots, TicketPanel, WhyFlagged } from "@/components/Insights";
import HowItWorks from "@/components/HowItWorks";
import LiveDemoSheet from "@/components/LiveDemoSheet";
import { Btn, CountUp, cn } from "@/components/ui";

type State = { machines: Machine[]; selected: number; protectedSessions: number; liveId: number | null; pre: Readings | null };
type Action =
  | { t: "select"; id: number } | { t: "set"; id: number; k: Key; v: number } | { t: "simulate" } | { t: "reset" }
  | { t: "repair"; id: number } | { t: "liveStart"; id: number } | { t: "liveVib"; vib: number } | { t: "liveStop" };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const upd = (ms: Machine[], id: number, f: (m: Machine) => Machine) => ms.map((m) => (m.id === id ? f(m) : m));

function reducer(s: State, a: Action): State {
  switch (a.t) {
    case "select": return { ...s, selected: a.id };
    case "set": return { ...s, machines: upd(s.machines, a.id, (m) => ({ ...m, x: { ...m.x, [a.k]: a.v } })) };
    case "simulate": return { ...s, machines: simulateWeek(s.machines) };
    case "reset": return { ...s, machines: cloneSeed(), protectedSessions: 0 };
    case "repair": return { ...s, machines: upd(s.machines, a.id, (m) => repair(m, likelyFault(m.x))), protectedSessions: s.protectedSessions + 12 };
    case "liveStart": {
      const m = s.machines.find((x) => x.id === a.id)!;
      return { ...s, liveId: a.id, selected: a.id, pre: { ...m.x } };
    }
    case "liveVib": {
      if (s.liveId === null) return s;
      return { ...s, machines: upd(s.machines, s.liveId, (m) => ({ ...m, x: { ...m.x, vib: Math.round(a.vib * 10) / 10, vib_trend: Math.round(clamp((a.vib / avg4(m.hist) - 1) * 100, -20, 80)) } })) };
    }
    case "liveStop": {
      if (s.liveId === null) return s;
      const pre = s.pre;
      return { ...s, liveId: null, pre: null, machines: pre ? upd(s.machines, s.liveId, (m) => ({ ...m, x: { ...m.x, vib: pre.vib, vib_trend: pre.vib_trend } })) : s.machines };
    }
  }
}

function useRoom() {
  return useMemo(() => {
    const u = new URL(window.location.href);
    let r = u.searchParams.get("room");
    if (!r) { try { r = sessionStorage.getItem("dg-room"); } catch {} }
    if (!r) r = makeRoom();
    try { sessionStorage.setItem("dg-room", r); } catch {}
    u.searchParams.set("room", r);
    window.history.replaceState(null, "", u.toString());
    return r;
  }, []);
}

export default function Dashboard() {
  const [s, dispatch] = useReducer(reducer, { machines: cloneSeed(), selected: 3, protectedSessions: 0, liveId: null, pre: null });
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [sheet, setSheet] = useState(false);
  const [status, setStatus] = useState<LinkStatus>("connecting");
  const [simulating, setSimulating] = useState(false);
  const [rate, setRate] = useState(0);
  const [liveVib, setLiveVib] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lang, setLang] = useState("English");
  const [ai, setAi] = useState<{ key: string; t: Ticket } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const room = useRoom();
  const sensorUrl = `${window.location.origin}/sensor?room=${room}&machine=3`;

  // ---------- live feed ----------
  const ema = useRef<number | null>(null);
  const lastTs = useRef(0);
  const counter = useRef(0);
  const liveRef = useRef<number | null>(null);
  const history = useRef<number[]>([]);
  useEffect(() => { liveRef.current = s.liveId; }, [s.liveId]);

  const handlePacket = useCallback((p: Packet) => {
    const id = p.machine || 3;
    ema.current = ema.current === null ? p.vib : ema.current * 0.5 + p.vib * 0.5;
    lastTs.current = Date.now(); counter.current++;
    history.current.push(ema.current); if (history.current.length > 300) history.current.splice(0, 100);
    if (liveRef.current === null) { liveRef.current = id; dispatch({ t: "liveStart", id }); }
    dispatch({ t: "liveVib", vib: ema.current });
    setLiveVib(ema.current);
  }, []);

  useEffect(() => {
    const link = new LiveLink(room, true);
    link.onPacket = handlePacket; link.onStatus = setStatus; link.start();
    return () => link.stop();
  }, [room, handlePacket]);

  useEffect(() => {
    const iv = setInterval(() => {
      setRate(counter.current); counter.current = 0;
      if (liveRef.current !== null && Date.now() - lastTs.current > 3000) {
        liveRef.current = null; ema.current = null; history.current = [];
        setLiveVib(null); dispatch({ t: "liveStop" });
        setToast("Sensor went quiet. Readings restored.");
      }
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!simulating) return;
    const t0 = Date.now(); let seq = 0;
    const iv = setInterval(() => {
      const t = (Date.now() - t0) / 1000;
      const base = t < 2 ? 1.5 : Math.min(6.4, 1.5 + (t - 2) * 0.9);
      handlePacket({ machine: 3, vib: base + (Math.random() - 0.5) * 0.5, rms: 0, ts: Date.now(), seq: seq++ });
    }, 200);
    return () => clearInterval(iv);
  }, [simulating, handlePacket]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2800); return () => clearTimeout(t); }, [toast]);

  // ---------- derived ----------
  const m = s.machines.find((x) => x.id === s.selected)!;
  const fault = likelyFault(m.x);
  const p = risk(m.x); const b = band(p);
  const rec = recommendSlot(m.id);
  const deadline = b === "high" ? "within 48 hours" : "within 7 days";
  const template = templateTicket(m, fault, rec.label);
  const aiKey = `${m.id}|${JSON.stringify(m.x)}|${lang}`;
  const ticket = ai && ai.key === aiKey ? ai.t : template;
  const top = [...s.machines].sort((a, z) => risk(z.x) - risk(a.x))[0];
  const topBand = band(risk(top.x));
  const highCount = s.machines.filter((x) => band(risk(x.x)) === "high").length;
  const atRisk = Math.round(s.machines.reduce((a, x) => a + risk(x.x) * 12, 0));

  const writeAI = async () => {
    setAiLoading(true); setAiError(null);
    try { const t = await aiTicket(m, fault, rec.label, lang); setAi({ key: aiKey, t }); }
    catch { setAiError(lang === "English" ? "AI couldn't write this one; template shown." : `AI couldn't write this one in ${lang}; template shown.`); }
    finally { setAiLoading(false); }
  };

  const toggleTheme = () => {
    const d = !dark; setDark(d);
    document.documentElement.classList.toggle("dark", d);
    try { localStorage.setItem("dg-theme", d ? "dark" : "light"); } catch {}
  };

  const doRepair = () => { dispatch({ t: "repair", id: m.id }); setToast(`Machine ${m.id} repaired. About 12 sessions protected this week.`); };

  return (
    <div className="min-h-full">
      {/* top bar */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-accent"><span className="h-3.5 w-3.5 rounded-full border-[2.5px] border-white" /></span>
            <div className="leading-tight">
              <div className="text-[15px] font-semibold tracking-[-0.01em]">DialysisGuard</div>
              <div className="hidden text-[12px] text-muted sm:block">Renal unit · 7 machines · demo data</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={toggleTheme} aria-label="Toggle theme" className="grid h-10 w-10 place-items-center rounded-xl text-muted transition hover:bg-raised hover:text-ink">
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Btn variant="primary" onClick={() => setSheet(true)}><Smartphone size={16} />See live demo</Btn>
          </div>
        </div>
        <AnimatePresence>
          {s.liveId !== null && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-accent/25 bg-accent/[0.08]">
              <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2 text-[13px] sm:px-8">
                <span className="flex items-center gap-2 text-accent"><Radio size={14} /><span className="font-medium">Live</span><span className="text-muted">{simulating ? "Simulated sensor" : "Phone sensor"} on Machine {s.liveId}</span></span>
                <span className="num">{liveVib?.toFixed(1)} mm/s · {rate}/s</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-8 px-4 pb-16 pt-8 sm:px-8 sm:pt-10">
        {/* headline + KPIs */}
        <section className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
          <div>
            <div className="num text-[11px] uppercase tracking-[0.14em] text-dim">This week</div>
            <AnimatePresence mode="wait">
              <motion.h1 key={`${top.id}-${topBand}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="mt-2 max-w-3xl text-[26px] font-medium leading-[1.2] tracking-[-0.025em] sm:text-[34px]">
                {topBand === "low" ? "All machines look healthy this week." : (
                  <><span className={topBand === "high" ? "text-high" : "text-watch"}>{topBand === "high" ? `Machine ${top.id} is at high risk of failing this week.` : `Machine ${top.id} is worth watching this week.`}</span>{" "}
                    <span className="text-muted">{topBand === "high" ? "A breakdown would cancel about 12 patient sessions." : "Its readings are drifting away from healthy."}</span></>
                )}
              </motion.h1>
            </AnimatePresence>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              { v: highCount, l: "machines at high risk", c: highCount ? "text-high" : "" },
              { v: atRisk, l: "sessions at risk this week", c: "" },
              { v: s.protectedSessions, l: "sessions protected", c: s.protectedSessions ? "text-accent" : "" },
            ].map((k) => (
              <div key={k.l} className="min-w-[104px] rounded-2xl border border-line bg-surface px-4 py-3 sm:min-w-[140px]">
                <CountUp to={k.v} className={cn("text-[28px] font-medium tracking-[-0.02em]", k.c)} />
                <div className="mt-0.5 text-[11px] leading-snug text-muted">{k.l}</div>
              </div>
            ))}
          </div>
        </section>

        {/* board */}
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-medium">Renal unit · ranked by 7-day failure risk</h2>
            <div className="flex gap-2">
              <Btn onClick={() => dispatch({ t: "simulate" })}><FastForward size={15} />Simulate next week</Btn>
              <Btn onClick={() => { dispatch({ t: "reset" }); setAi(null); }}><RotateCcw size={15} />Reset</Btn>
            </div>
          </div>
          <BayStrip machines={s.machines} selected={s.selected} onSelect={(id) => dispatch({ t: "select", id })} liveId={s.liveId} />
          <p className="mt-3 text-[12px] text-dim">Demo data: machines, readings and patient slots are simulated.</p>
        </section>

        {/* detail */}
        <section className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <MachineDetail m={m} onChange={(k, v) => dispatch({ t: "set", id: m.id, k, v })} liveVib={s.liveId === m.id ? liveVib : null} liveHistory={history} />
          </div>
          <div className="space-y-4 lg:col-span-7">
            <WhyFlagged m={m} fault={fault} />
            <TicketPanel ticket={ticket} source={ticket === template ? "template" : "ai"} onAI={writeAI} loading={aiLoading} error={aiError}
              lang={lang} setLang={(l) => { setLang(l); setAiError(null); }} onRepair={doRepair} canRepair={b !== "low"} />
            <RepairSlots m={m} rec={rec} deadline={deadline} />
          </div>
        </section>

        <HowItWorks />
        <footer className="pb-4 text-center text-[12px] text-dim">DialysisGuard · prototype · Norrsken Fixathon Kigali 2026</footer>
      </main>

      <LiveDemoSheet open={sheet} onClose={() => setSheet(false)} url={sensorUrl} status={status} phoneLive={s.liveId !== null} rate={rate}
        simulating={simulating} setSimulating={setSimulating} />

      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-ink px-4 py-3 text-[14px] text-bg shadow-2xl">
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
