import { useEffect, useRef, useState } from "react";

export type GestureName =
  | "none"
  | "forward_tilt"
  | "backward_tilt"
  | "left_tilt"
  | "right_tilt"
  | "shake";

export type GestureAction =
  | "pump_toggle"
  | "light_toggle"
  | "fan_toggle"
  | "mode_toggle"
  | "emergency";

const TILT_THRESHOLD = 25;
const HOLD_MS = 800;
const SHAKE_THRESHOLD = 28; // m/s^2 magnitude delta
const SHAKE_COOLDOWN_MS = 1500;

interface UseGesturesOptions {
  enabled: boolean;
  onGesture: (g: Exclude<GestureName, "none">, action: GestureAction) => void;
}

export function useGestures({ enabled, onGesture }: UseGesturesOptions) {
  const [current, setCurrent] = useState<GestureName>("none");
  const [last, setLast] = useState<GestureName>("none");
  const [permissionState, setPermissionState] = useState<
    "unknown" | "granted" | "denied" | "unsupported"
  >("unknown");

  const tiltStartRef = useRef<{ name: GestureName; t: number } | null>(null);
  const firedRef = useRef<GestureName | null>(null);
  const lastShakeRef = useRef(0);
  const lastAccelRef = useRef<{ x: number; y: number; z: number } | null>(null);

  const requestPermission = async () => {
    try {
      // iOS 13+ requires permission gate
      const dme: any = (window as any).DeviceMotionEvent;
      const doe: any = (window as any).DeviceOrientationEvent;
      if (dme && typeof dme.requestPermission === "function") {
        const r = await dme.requestPermission();
        if (r !== "granted") {
          setPermissionState("denied");
          return false;
        }
      }
      if (doe && typeof doe.requestPermission === "function") {
        const r = await doe.requestPermission();
        if (r !== "granted") {
          setPermissionState("denied");
          return false;
        }
      }
      setPermissionState("granted");
      return true;
    } catch {
      setPermissionState("denied");
      return false;
    }
  };

  useEffect(() => {
    if (!enabled) {
      tiltStartRef.current = null;
      firedRef.current = null;
      setCurrent("none");
      return;
    }

    if (typeof window === "undefined") return;
    if (!("DeviceOrientationEvent" in window) && !("DeviceMotionEvent" in window)) {
      setPermissionState("unsupported");
      return;
    }

    const handleOrientation = (e: DeviceOrientationEvent) => {
      const beta = e.beta ?? 0; // pitch
      const gamma = e.gamma ?? 0; // roll

      let detected: GestureName = "none";
      if (beta > TILT_THRESHOLD) detected = "forward_tilt";
      else if (beta < -TILT_THRESHOLD) detected = "backward_tilt";
      else if (gamma < -TILT_THRESHOLD) detected = "left_tilt";
      else if (gamma > TILT_THRESHOLD) detected = "right_tilt";

      setCurrent((prev) => (prev === detected ? prev : detected));

      if (detected === "none") {
        tiltStartRef.current = null;
        firedRef.current = null;
        return;
      }

      const now = performance.now();
      if (!tiltStartRef.current || tiltStartRef.current.name !== detected) {
        tiltStartRef.current = { name: detected, t: now };
        firedRef.current = null;
        return;
      }

      if (
        firedRef.current !== detected &&
        now - tiltStartRef.current.t >= HOLD_MS
      ) {
        firedRef.current = detected;
        setLast(detected);
        const action: GestureAction =
          detected === "forward_tilt"
            ? "pump_toggle"
            : detected === "backward_tilt"
              ? "light_toggle"
              : detected === "left_tilt"
                ? "fan_toggle"
                : "mode_toggle";
        onGesture(detected as Exclude<GestureName, "none">, action);
      }
    };

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity ?? e.acceleration;
      if (!acc || acc.x == null || acc.y == null || acc.z == null) return;
      const cur = { x: acc.x, y: acc.y, z: acc.z };
      const prev = lastAccelRef.current;
      lastAccelRef.current = cur;
      if (!prev) return;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dz = cur.z - prev.z;
      const delta = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const now = performance.now();
      if (delta > SHAKE_THRESHOLD && now - lastShakeRef.current > SHAKE_COOLDOWN_MS) {
        lastShakeRef.current = now;
        setLast("shake");
        setCurrent("shake");
        onGesture("shake", "emergency");
      }
    };

    window.addEventListener("deviceorientation", handleOrientation);
    window.addEventListener("devicemotion", handleMotion);
    return () => {
      window.removeEventListener("deviceorientation", handleOrientation);
      window.removeEventListener("devicemotion", handleMotion);
    };
  }, [enabled, onGesture]);

  return { current, last, permissionState, requestPermission };
}