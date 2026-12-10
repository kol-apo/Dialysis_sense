// DialysisGuard risk model: logistic regression trained on 15,000 simulated machine-weeks
// (5,000 held out, AUC 0.85). Values below are fixed; do not change them.

export const FEATURES = ["vib", "vib_trend", "current", "temp_dev", "press_var", "alarms"] as const;
export type Key = (typeof FEATURES)[number];
export type Readings = Record<Key, number>;

const MEAN = [2.92094, 10.20854, 1.29583, 0.31853, 8.66086, 2.8486];
const SCALE = [1.28178, 10.6044, 0.14898, 0.15521, 2.82256, 2.29813];
const COEF = [0.87081, 0.30161, 0.08703, 0.15463, 0.43197, 0.26134];
const INTERCEPT = -2.6797;

export const METRICS = { nTrain: 15000, nTest: 5000, auc: 0.846, recallAt50: 0.744 };

export const HEALTHY: Readings = { vib: 1.4, vib_trend: 0, current: 0.95, temp_dev: 0.15, press_var: 4.5, alarms: 0 };

export const META: Record<Key, { label: string; unit: string; min: number; max: number; step: number; dp: number; source: "kit" | "machine" }> = {
  vib: { label: "Blood pump vibration", unit: "mm/s", min: 0.5, max: 8, step: 0.1, dp: 1, source: "kit" },
  vib_trend: { label: "Vibration change", unit: "% vs 4-wk avg", min: -20, max: 80, step: 1, dp: 0, source: "kit" },
  current: { label: "Pump motor current", unit: "A", min: 0.8, max: 1.8, step: 0.01, dp: 2, source: "kit" },
  temp_dev: { label: "Dialysate temp swing", unit: "°C", min: 0, max: 2, step: 0.05, dp: 2, source: "machine" },
  press_var: { label: "Venous pressure drift", unit: "mmHg", min: 2, max: 25, step: 0.5, dp: 1, source: "machine" },
  alarms: { label: "Alarms (7 days)", unit: "", min: 0, max: 15, step: 1, dp: 0, source: "machine" },
};

const z = (i: number, v: number) => (v - MEAN[i]) / SCALE[i];

export function risk(r: Readings): number {
  let logit = INTERCEPT;
  FEATURES.forEach((k, i) => (logit += COEF[i] * z(i, r[k])));
  return 1 / (1 + Math.exp(-logit));
}

export function contributions(r: Readings) {
  return FEATURES.map((k, i) => ({ key: k, value: COEF[i] * (z(i, r[k]) - z(i, HEALTHY[k])) })).sort((a, b) => b.value - a.value);
}

export type Band = "high" | "watch" | "low";
export const band = (p: number): Band => (p >= 0.3 ? "high" : p >= 0.08 ? "watch" : "low");
export const BAND_LABEL: Record<Band, string> = { high: "High risk", watch: "Watch", low: "Low" };

export type FaultId = "pump" | "heater" | "pressure";
export const FAULTS: Record<FaultId, { name: string; keys: Key[]; checks: string[]; parts: string[] }> = {
  pump: {
    name: "Blood pump wear (rollers or bearing)",
    keys: ["vib", "vib_trend", "current"],
    checks: [
      "Stop the pump and check rollers and bearing for play or grinding",
      "Inspect roller occlusion and the pump tubing segment",
      "Compare actual blood flow with the set flow",
      "Replace rollers, bearing or rotor if worn, then retest",
    ],
    parts: ["Pump roller set or bearing kit", "Pump tubing segment"],
  },
  heater: {
    name: "Dialysate heater or thermistor drift",
    keys: ["temp_dev"],
    checks: [
      "Measure dialysate temperature with a calibrated thermometer",
      "Compare it with the displayed value",
      "Check heater rod resistance and the thermistor",
      "Recalibrate or replace, then run heat disinfection",
    ],
    parts: ["Temperature sensor (thermistor)", "Heater rod"],
  },
  pressure: {
    name: "Venous pressure transducer drift or seal leak",
    keys: ["press_var"],
    checks: [
      "Check the transducer protector and venous port for wet filters",
      "Run the pressure-holding self-test",
      "Inspect balancing-chamber valve seals",
      "Replace seals or the transducer, then retest",
    ],
    parts: ["Valve seal kit", "Pressure transducer protectors"],
  },
};

export function likelyFault(r: Readings): FaultId | null {
  const c = Object.fromEntries(contributions(r).map((x) => [x.key, x.value])) as Record<Key, number>;
  let best: FaultId | null = null;
  let bestScore = 0.25;
  (Object.keys(FAULTS) as FaultId[]).forEach((f) => {
    const s = FAULTS[f].keys.reduce((a, k) => a + Math.max(0, c[k]), 0);
    if (s > bestScore) { bestScore = s; best = f; }
  });
  return best;
}

export const fmt = (k: Key, v: number) => v.toFixed(META[k].dp);
