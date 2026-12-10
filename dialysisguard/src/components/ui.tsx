import { ReactNode, useEffect, useRef } from "react";
import { motion, useSpring, useTransform, animate } from "framer-motion";
import clsx from "clsx";
import { Band } from "@/lib/model";

export const cn = clsx;

export const bandText: Record<Band, string> = { high: "text-high", watch: "text-watch", low: "text-ink" };
export const bandBg: Record<Band, string> = { high: "bg-high", watch: "bg-watch", low: "bg-dim" };

export function Panel({ title, right, children, className }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-surface p-5 sm:p-6", className)}>
      {(title || right) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h3 className="text-[15px] font-medium tracking-[-0.01em]">{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ band, children, live }: { band: Band; children: ReactNode; live?: boolean }) {
  const cls = band === "high" ? "bg-high/12 text-high ring-high/25" : band === "watch" ? "bg-watch/12 text-watch ring-watch/25" : "bg-raised text-muted ring-line";
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium ring-1 ring-inset", cls)}>
      {band === "high" && !live && <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-high text-high" />}
      {children}
    </span>
  );
}

export function Btn({ children, onClick, variant = "ghost", disabled, className, title }: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "solid"; disabled?: boolean; className?: string; title?: string;
}) {
  const v = variant === "primary"
    ? "bg-accent text-accent-ink hover:brightness-110 shadow-soft"
    : variant === "solid" ? "bg-ink text-bg hover:opacity-90" : "border border-line bg-surface hover:bg-raised text-ink";
  return (
    <motion.button whileTap={{ scale: 0.97 }} transition={{ type: "spring", stiffness: 500, damping: 30 }}
      onClick={onClick} disabled={disabled} title={title}
      className={cn("inline-flex h-10 select-none items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-medium transition-[background,opacity,filter] duration-200 disabled:cursor-not-allowed disabled:opacity-40", v, className)}>
      {children}
    </motion.button>
  );
}

/** Smoothly animated number. */
export function AnimatedNumber({ value, decimals = 0, suffix = "", className }: { value: number; decimals?: number; suffix?: string; className?: string }) {
  const spring = useSpring(value, { stiffness: 140, damping: 24, mass: 0.6 });
  const text = useTransform(spring, (v) => `${v.toFixed(decimals)}${suffix}`);
  useEffect(() => { spring.set(value); }, [value, spring]);
  return <motion.span className={cn("num", className)}>{text}</motion.span>;
}

export function CountUp({ to, className }: { to: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(to);
  useEffect(() => {
    const c = animate(prev.current, to, { duration: 0.7, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => { if (ref.current) ref.current.textContent = String(Math.round(v)); } });
    prev.current = to;
    return () => c.stop();
  }, [to]);
  return <span ref={ref} className={cn("num", className)}>{to}</span>;
}

export function Sparkline({ values, band, className }: { values: number[]; band: Band; className?: string }) {
  const w = 120, h = 32, lo = 1, hi = 6;
  const d = values.map((v, i) => `${i ? "L" : "M"}${(i / (values.length - 1)) * w},${h - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (h - 4) - 2}`).join(" ");
  const col = band === "high" ? "rgb(var(--high))" : band === "watch" ? "rgb(var(--watch))" : "rgb(var(--dim))";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-8 w-full overflow-visible", className)} preserveAspectRatio="none" aria-hidden>
      <motion.path d={d} fill="none" stroke={col} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} />
    </svg>
  );
}
