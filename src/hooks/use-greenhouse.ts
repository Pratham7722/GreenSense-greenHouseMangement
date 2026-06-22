import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchData,
  sendCommand,
  type GreenhouseCommand,
  type GreenhouseData,
} from "@/lib/greenhouse-api";

export type ConnectionStatus = "idle" | "connecting" | "connected" | "error";

export function useGreenhouse(ip: string, enabled: boolean) {
  const [data, setData] = useState<GreenhouseData | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const tick = useCallback(async () => {
    if (!ip || !enabled) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const json = await fetchData(ip, ctrl.signal);
      setData(json);
      setStatus("connected");
      setError(null);
      setLastUpdated(Date.now());
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setStatus("error");
      setError(e instanceof Error ? e.message : "Failed to reach ESP32");
    }
  }, [ip, enabled]);

  useEffect(() => {
    if (!ip || !enabled) {
      setStatus("idle");
      return;
    }
    setStatus((s) => (s === "connected" ? s : "connecting"));
    tick();
    const id = window.setInterval(tick, 2000);
    return () => {
      window.clearInterval(id);
      abortRef.current?.abort();
    };
  }, [ip, enabled, tick]);

  const command = useCallback(
    async (cmd: GreenhouseCommand) => {
      await sendCommand(ip, cmd);
      tick();
    },
    [ip, tick],
  );

  return { data, status, error, lastUpdated, command, refresh: tick };
}