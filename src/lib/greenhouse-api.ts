export interface GreenhouseData {
  temp: number;
  humidity: number;
  soil: number;
  ph: number;
  gas: number;
  tank: number;
  pump: boolean;
  light: boolean;
  fan: boolean;
  aux: boolean;
  mode: "manual" | "auto" | string;
}

export type GreenhouseCommand =
  | "pump_toggle"
  | "light_toggle"
  | "fan_toggle"
  | "mode_toggle"
  | "emergency";

const STORAGE_KEY = "greenhouse.esp32.ip";

export function getStoredIp(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(STORAGE_KEY) ?? "";
}

export function setStoredIp(ip: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, ip);
}

function normalizeBase(ip: string) {
  const trimmed = ip.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export async function fetchData(ip: string, signal?: AbortSignal): Promise<GreenhouseData> {
  const base = normalizeBase(ip);
  if (!base) throw new Error("Missing ESP32 IP");
  const res = await fetch(`${base}/data`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as GreenhouseData;
}

export async function sendCommand(ip: string, cmd: GreenhouseCommand): Promise<void> {
  const base = normalizeBase(ip);
  if (!base) throw new Error("Missing ESP32 IP");
  const res = await fetch(`${base}/command`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cmd }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}