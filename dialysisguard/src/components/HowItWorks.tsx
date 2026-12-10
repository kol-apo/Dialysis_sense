import { Cpu, LineChart, Wrench } from "lucide-react";
import { METRICS } from "@/lib/model";

const steps = [
  { icon: Cpu, title: "Sense", body: "A clip-on kit reads blood pump vibration and power draw on any brand of machine. Flow, temperature, conductivity, pressures, alarms and self-tests come from the machine's own log where it exports them." },
  { icon: LineChart, title: "Predict", body: "A logistic regression turns each machine's weekly readings into its chance of failing in the next 7 days. Every point of risk is traceable to a reading." },
  { icon: Wrench, title: "Explain and plan", body: "AI writes the alert and repair ticket in English, Kinyarwanda or French, and the repair is booked in a slot with no patient on that machine." },
];

export default function HowItWorks() {
  const figs = [
    { v: METRICS.nTrain.toLocaleString(), l: "simulated machine-weeks used to train" },
    { v: METRICS.auc.toFixed(2), l: `AUC on ${METRICS.nTest.toLocaleString()} held-out weeks (1.0 perfect, 0.5 guessing)` },
    { v: `${Math.round(METRICS.recallAt50 * 100)}%`, l: "of failures caught at the 50% cut-off" },
    { v: "12", l: "sessions a week protected per failure caught early" },
  ];
  return (
    <section className="rounded-3xl border border-line bg-raised/60 p-6 sm:p-10">
      <div className="num text-[11px] uppercase tracking-[0.14em] text-dim">How the prediction works</div>
      <div className="mt-6 grid gap-8 md:grid-cols-3">
        {steps.map((s, i) => (
          <div key={s.title}>
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface text-accent ring-1 ring-line"><s.icon size={17} /></span>
              <span className="num text-[12px] text-dim">0{i + 1}</span>
            </div>
            <h4 className="mt-4 text-[17px] font-medium">{s.title}</h4>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">{s.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-10 grid grid-cols-2 gap-6 border-t border-line pt-8 md:grid-cols-4">
        {figs.map((f) => (
          <div key={f.l}><div className="num text-[30px] font-medium tracking-[-0.02em]">{f.v}</div><div className="mt-1 text-[12px] leading-snug text-muted">{f.l}</div></div>
        ))}
      </div>
      <p className="mt-8 max-w-3xl text-[13px] leading-relaxed text-muted">
        Honest limits: the model is trained on simulated machine-weeks because no labelled dialysis failure data was available. Next step: log real readings and repair records at one unit for 3–6 months, then retrain. Suggested causes are for an engineer to check, not a diagnosis. DialysisGuard never controls the machine or touches patient treatment.
      </p>
    </section>
  );
}
