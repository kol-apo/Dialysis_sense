import { useEffect, useRef } from "react";

/** Scrolling waveform drawn on canvas from a ref of recent values (mm/s). */
export default function LiveWave({ history, height = 64, max = 8, color }: { history: React.MutableRefObject<number[]>; height?: number; max?: number; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = ref.current; if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
      const g = c.getContext("2d")!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const css = getComputedStyle(document.documentElement);
      const acc = color ?? `rgb(${css.getPropertyValue("--accent").trim().split(" ").join(",")})`;
      const line = `rgb(${css.getPropertyValue("--line").trim().split(" ").join(",")})`;
      g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - 0.5); g.lineTo(w, h - 0.5); g.stroke();
      const d = history.current; const n = 120;
      const pts = d.slice(-n);
      if (pts.length > 1) {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, acc.replace("rgb", "rgba").replace(")", ",0.28)")); grad.addColorStop(1, acc.replace("rgb", "rgba").replace(")", ",0)"));
        g.beginPath();
        pts.forEach((v, i) => { const x = w - (pts.length - 1 - i) * (w / (n - 1)); const y = h - Math.min(1, v / max) * (h - 6) - 3; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.strokeStyle = acc; g.lineWidth = 2; g.lineJoin = "round"; g.stroke();
        g.lineTo(w, h); g.lineTo(w - (pts.length - 1) * (w / (n - 1)), h); g.closePath(); g.fillStyle = grad; g.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [history, max, color]);
  return <canvas ref={ref} style={{ height }} className="block w-full" />;
}
