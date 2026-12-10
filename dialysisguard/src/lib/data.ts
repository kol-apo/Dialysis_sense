import { HEALTHY, Readings, FaultId, FAULTS, risk, band, likelyFault } from "./model";

export type BuiltIn = {
  flowSet: number; flowActual: number; dialFlow: number; temp: number; cond: number;
  art: number; ven: number; tmpOk: boolean; selfTest: string;
};

export type Machine = {
  id: number; model: string; age: number; hours: number; src: string;
  x: Readings; hist: number[]; data: BuiltIn;
};

const normal = (over: Partial<BuiltIn> = {}): BuiltIn => ({
  flowSet: 300, flowActual: 298, dialFlow: 500, temp: 36.8, cond: 14.0, art: -150, ven: 140, tmpOk: true, selfTest: "Pass", ...over,
});

export const SEED: Machine[] = [
  { id: 1, model: "Fresenius 4008S", age: 9, hours: 620, src: "Imported, used", x: { vib: 1.5, vib_trend: 2, current: 0.97, temp_dev: 0.12, press_var: 4.8, alarms: 0 }, hist: [1.4, 1.5, 1.4, 1.5, 1.5, 1.4, 1.5, 1.5], data: normal() },
  { id: 2, model: "Nipro Surdial 55", age: 6, hours: 1400, src: "Purchased new", x: { vib: 2.4, vib_trend: 8, current: 1.05, temp_dev: 0.2, press_var: 6.0, alarms: 1 }, hist: [2.0, 2.1, 2.1, 2.2, 2.2, 2.3, 2.2, 2.4], data: normal({ flowActual: 296 }) },
  { id: 3, model: "Fresenius 4008B", age: 13, hours: 2650, src: "Imported, used", x: { vib: 5.4, vib_trend: 44, current: 1.34, temp_dev: 0.18, press_var: 6.5, alarms: 6 }, hist: [2.1, 2.3, 2.6, 2.9, 3.2, 3.5, 3.8, 5.4], data: normal({ flowActual: 271, selfTest: "2 retries" }) },
  { id: 4, model: "B. Braun Dialog+", age: 4, hours: 300, src: "Donated new", x: { vib: 1.3, vib_trend: -1, current: 0.95, temp_dev: 0.1, press_var: 4.4, alarms: 0 }, hist: [1.3, 1.3, 1.4, 1.3, 1.3, 1.3, 1.3, 1.3], data: normal({ flowActual: 300 }) },
  { id: 5, model: "Nipro Surdial 55", age: 11, hours: 2100, src: "Imported, used", x: { vib: 2.3, vib_trend: 6, current: 1.06, temp_dev: 0.22, press_var: 18.0, alarms: 5 }, hist: [2.0, 2.1, 2.1, 2.2, 2.2, 2.2, 2.2, 2.3], data: normal({ ven: 262, selfTest: "1 retry" }) },
  { id: 6, model: "Fresenius 4008S", age: 15, hours: 1800, src: "Imported, used", x: { vib: 2.0, vib_trend: 4, current: 1.0, temp_dev: 1.8, press_var: 6.0, alarms: 6 }, hist: [1.8, 1.9, 1.9, 1.9, 2.0, 1.9, 2.0, 2.0], data: normal({ temp: 37.0 }) },
  { id: 7, model: "Gambro AK 96", age: 10, hours: 900, src: "Donated, used", x: { vib: 3.0, vib_trend: 14, current: 1.1, temp_dev: 0.3, press_var: 7.5, alarms: 2 }, hist: [2.4, 2.5, 2.5, 2.6, 2.7, 2.7, 2.6, 3.0], data: normal({ flowActual: 293 }) },
];

export const cloneSeed = (): Machine[] => SEED.map((m) => ({ ...m, x: { ...m.x }, hist: [...m.hist], data: { ...m.data } }));

export const avg4 = (hist: number[]) => { const h = hist.slice(-5, -1); return h.reduce((a, b) => a + b, 0) / h.length; };
const r2 = (v: number) => Math.round(v * 100) / 100;

export function simulateWeek(ms: Machine[]): Machine[] {
  return ms.map((m) => {
    const b = band(risk(m.x));
    const f = likelyFault(m.x);
    const k = b === "high" ? 0.2 : b === "watch" ? 0.12 : 0.02;
    const x = { ...m.x }; const data = { ...m.data };
    if (f === "pump" && b !== "low") {
      x.vib = r2(Math.min(8, x.vib * (1 + k)));
      x.current = r2(Math.min(1.8, x.current + 0.04));
      data.flowActual = Math.max(240, data.flowActual - 6);
    } else {
      x.vib = r2(Math.min(8, x.vib * (1 + (Math.random() * 0.04 - 0.015))));
    }
    if (f === "heater") x.temp_dev = r2(Math.min(2, x.temp_dev + 0.15));
    if (f === "pressure") { x.press_var = Math.min(25, x.press_var + 2); data.ven = Math.min(320, data.ven + 12); }
    x.alarms = Math.min(15, x.alarms + (b === "high" ? 2 : b === "watch" ? 1 : 0));
    const hist = [...m.hist.slice(1), x.vib];
    x.vib_trend = Math.round(Math.max(-20, Math.min(80, (x.vib / avg4(hist) - 1) * 100)));
    return { ...m, x, hist, data, hours: m.hours + 36 };
  });
}

export function repair(m: Machine, f: FaultId | null): Machine {
  const x = { ...m.x }; const data = { ...m.data };
  const fault = f ?? "pump";
  FAULTS[fault].keys.forEach((k) => (x[k] = HEALTHY[k]));
  if (fault === "pump") { data.flowActual = data.flowSet; }
  if (fault === "pressure") data.ven = 140;
  x.alarms = 0; data.selfTest = "Pass";
  const hist = [...m.hist.slice(1), x.vib];
  return { ...m, x, hist, data, hours: 0 };
}

// ---------- schedule ----------
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const TIMES = ["07:00", "12:00", "17:00"];

export function booking(machineId: number, day: number, slot: number): string | null {
  const mwf = day % 2 === 0;
  const second = machineId % 2 === 1 ? 1 : 2;
  if (slot === 0) return mwf ? "P1" : "P3";
  if (slot === second) return mwf ? "P2" : "P4";
  return null;
}

export function todayIndex(): number {
  const d = new Date().getDay(); // 0 Sun..6 Sat
  return d === 0 ? 0 : d - 1;
}

export function recommendSlot(machineId: number) {
  const today = todayIndex();
  const nowH = new Date().getHours() + new Date().getMinutes() / 60;
  for (let d = today; d < 6; d++) {
    for (let s = 0; s < 3; s++) {
      if (d === today && new Date().getDay() !== 0 && parseInt(TIMES[s]) <= nowH) continue;
      if (!booking(machineId, d, s)) {
        const label = d === today ? "Today" : d === today + 1 ? "Tomorrow" : DAYS[d];
        return { day: d, slot: s, label: `${label} ${TIMES[s]}` };
      }
    }
  }
  for (let d = 0; d < 6; d++) for (let s = 0; s < 3; s++) if (!booking(machineId, d, s)) return { day: d, slot: s, label: `Next ${DAYS[d]} ${TIMES[s]}` };
  return { day: 0, slot: 2, label: "Mon 17:00" };
}
