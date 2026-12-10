// Live link between the phone (acting as the clip-on vibration sensor) and the dashboard.
// Transport: MQTT over secure WebSockets — the same protocol a real ESP32 kit would use.
// We publish/subscribe on two free public brokers at once for redundancy, plus a
// BroadcastChannel so two tabs on one computer also work. Packets carry only a room code,
// machine id and a vibration number. No patient data is ever sent.
import mqtt, { MqttClient } from "mqtt";

export type Packet = { machine: number; vib: number; rms: number; ts: number; seq: number };

const BROKERS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
const topic = (room: string) => `dialysisguard/v1/${room}/vibration`;

export function makeRoom(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

export type LinkStatus = "connecting" | "online" | "offline";

export class LiveLink {
  private clients: MqttClient[] = [];
  private bc: BroadcastChannel | null = null;
  private seen = new Map<string, number>();
  private brokerUp = new Set<number>();
  onPacket: (p: Packet) => void = () => {};
  onStatus: (s: LinkStatus) => void = () => {};

  constructor(private room: string, private listen: boolean) {}

  start() {
    this.onStatus("connecting");
    try {
      this.bc = new BroadcastChannel(`dialysisguard-${this.room}`);
      if (this.listen) this.bc.onmessage = (e) => this.deliver(e.data as Packet, "bc");
    } catch { /* BroadcastChannel unsupported */ }
    BROKERS.forEach((url, i) => {
      try {
        const c = mqtt.connect(url, {
          clientId: `dg_${Math.random().toString(16).slice(2, 10)}`,
          connectTimeout: 6000, reconnectPeriod: 2500, keepalive: 30, clean: true,
        });
        c.on("connect", () => {
          this.brokerUp.add(i); this.onStatus("online");
          if (this.listen) c.subscribe(topic(this.room), { qos: 0 });
        });
        c.on("close", () => { this.brokerUp.delete(i); if (this.brokerUp.size === 0) this.onStatus("offline"); });
        c.on("error", () => {});
        if (this.listen) c.on("message", (_t, msg) => { try { this.deliver(JSON.parse(msg.toString()), `m${i}`); } catch {} });
        this.clients.push(c);
      } catch { /* ignore broker failure */ }
    });
  }

  private deliver(p: Packet, _via: string) {
    if (!p || typeof p.vib !== "number") return;
    const key = `${p.ts}-${p.seq}`;
    if (this.seen.has(key)) return;
    this.seen.set(key, Date.now());
    if (this.seen.size > 400) { const cut = Date.now() - 5000; this.seen.forEach((t, k) => t < cut && this.seen.delete(k)); }
    this.onPacket(p);
  }

  publish(p: Packet) {
    const s = JSON.stringify(p);
    this.clients.forEach((c) => c.connected && c.publish(topic(this.room), s, { qos: 0 }));
    try { this.bc?.postMessage(p); } catch {}
  }

  get online() { return this.brokerUp.size > 0; }

  stop() {
    this.clients.forEach((c) => { try { c.end(true); } catch {} });
    this.clients = [];
    try { this.bc?.close(); } catch {}
  }
}

// Map the phone's motion RMS (m/s², gravity removed) to the demo vibration reading in mm/s.
export const rmsToVib = (rms: number) => Math.max(0.5, Math.min(8, 1.4 + rms * 1.6));
