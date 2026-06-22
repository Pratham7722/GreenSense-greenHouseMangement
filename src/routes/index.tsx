import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Thermometer,
  Droplets,
  Sprout,
  FlaskConical,
  Wind,
  Waves,
  Lightbulb,
  Fan,
  Plug,
  Power,
  Wifi,
  WifiOff,
  AlertTriangle,
  Smartphone,
  Activity,
  Leaf,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { getStoredIp, setStoredIp, type GreenhouseData } from "@/lib/greenhouse-api";
import { useGreenhouse } from "@/hooks/use-greenhouse";
import { useGestures, type GestureAction, type GestureName } from "@/hooks/use-gestures";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Smart Greenhouse Control System" },
      {
        name: "description",
        content:
          "Monitor and control your ESP32-powered smart greenhouse from your phone with real-time sensors and gesture controls.",
      },
      { property: "og:title", content: "Smart Greenhouse Control System" },
      {
        property: "og:description",
        content:
          "Real-time greenhouse dashboard with sensor telemetry, actuator control, and gesture-based commands.",
      },
    ],
  }),
  component: Index,
});

const GESTURE_LABEL: Record<GestureName, string> = {
  none: "None",
  forward_tilt: "Forward Tilt",
  backward_tilt: "Backward Tilt",
  left_tilt: "Left Tilt",
  right_tilt: "Right Tilt",
  shake: "Shake",
};

const COMMAND_LABEL: Record<GestureAction, string> = {
  pump_toggle: "Pump toggled",
  light_toggle: "Light toggled",
  fan_toggle: "Fan toggled",
  mode_toggle: "Mode toggled",
  emergency: "EMERGENCY STOP",
};

function Index() {
  const [ipInput, setIpInput] = useState("");
  const [ip, setIp] = useState("");
  const [gestureEnabled, setGestureEnabled] = useState(false);
  const [emergencyActive, setEmergencyActive] = useState(false);

  useEffect(() => {
    const stored = getStoredIp();
    if (stored) {
      setIpInput(stored);
      setIp(stored);
    }
  }, []);

  const { data, status, error, lastUpdated, command, refresh } = useGreenhouse(ip, Boolean(ip));

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ipInput.trim();
    if (!trimmed) {
      toast.error("Enter your ESP32 IP address");
      return;
    }
    setStoredIp(trimmed);
    setIp(trimmed);
    toast.success("Connecting to ESP32…");
  };

  const handleDisconnect = () => {
    setIp("");
    toast("Disconnected");
  };

  const onGesture = useCallback(
    (name: Exclude<GestureName, "none">, action: GestureAction) => {
      if (!ip) return;
      if (action === "emergency") {
        setEmergencyActive(true);
        window.setTimeout(() => setEmergencyActive(false), 3500);
      }
      command(action)
        .then(() => {
          if (action === "emergency") {
            toast.error("EMERGENCY STOP ACTIVATED", {
              description: "Pump, Light and Fan turned OFF",
            });
          } else {
            toast.success(COMMAND_LABEL[action], {
              description: `Triggered by ${GESTURE_LABEL[name]}`,
            });
          }
        })
        .catch((err) => {
          toast.error("Command failed", {
            description: err instanceof Error ? err.message : "Unknown error",
          });
        });
    },
    [command, ip],
  );

  const gestures = useGestures({ enabled: gestureEnabled && Boolean(ip), onGesture });

  const handleToggleGestures = async (next: boolean) => {
    if (next) {
      const ok = await gestures.requestPermission();
      if (!ok && gestures.permissionState !== "granted") {
        toast.error("Motion access denied", {
          description:
            "Allow motion & orientation access in your browser settings to use gestures.",
        });
        return;
      }
      setGestureEnabled(true);
      toast.success("Gesture control enabled");
    } else {
      setGestureEnabled(false);
      toast("Gesture control disabled");
    }
  };

  const manualCommand = async (cmd: GestureAction) => {
    if (!ip) {
      toast.error("Connect to your ESP32 first");
      return;
    }
    try {
      if (cmd === "emergency") {
        setEmergencyActive(true);
        window.setTimeout(() => setEmergencyActive(false), 3500);
      }
      await command(cmd);
      toast.success(COMMAND_LABEL[cmd]);
    } catch (e) {
      toast.error("Command failed", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background pb-16">
      <Header status={status} ip={ip} lastUpdated={lastUpdated} onRefresh={refresh} />

      <main className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-4 sm:px-6">
        {emergencyActive && (
          <div
            role="alert"
            className="animate-in fade-in zoom-in-95 flex items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/15 px-4 py-3 text-destructive shadow-lg shadow-destructive/20"
          >
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">EMERGENCY STOP ACTIVATED</p>
              <p className="text-xs opacity-80">Pump, Light and Fan have been turned OFF.</p>
            </div>
          </div>
        )}

        <ConnectionCard
          ipInput={ipInput}
          setIpInput={setIpInput}
          onConnect={handleConnect}
          onDisconnect={handleDisconnect}
          status={status}
          error={error}
          connectedIp={ip}
        />

        <ModeAndActuators data={data} onCommand={manualCommand} />

        <SensorsGrid data={data} />

        <GesturePanel
          enabled={gestureEnabled}
          onToggle={handleToggleGestures}
          current={gestures.current}
          last={gestures.last}
          permission={gestures.permissionState}
          disabled={!ip}
        />
      </main>
    </div>
  );
}

function Header({
  status,
  ip,
  lastUpdated,
  onRefresh,
}: {
  status: string;
  ip: string;
  lastUpdated: number | null;
  onRefresh: () => void;
}) {
  const connected = status === "connected";
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur">
      <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <Leaf className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">
              Smart Greenhouse
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              {ip ? `ESP32 · ${ip}` : "Not connected"}
              {lastUpdated && connected
                ? ` · ${Math.max(0, Math.round((Date.now() - lastUpdated) / 1000))}s ago`
                : ""}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StatusPill status={status} />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Refresh"
            onClick={onRefresh}
            disabled={!ip}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: string; Icon: typeof Wifi }> = {
    connected: {
      label: "Connected",
      tone: "bg-success/15 text-success border-success/30",
      Icon: Wifi,
    },
    connecting: {
      label: "Connecting…",
      tone: "bg-warning/15 text-warning-foreground border-warning/40",
      Icon: Activity,
    },
    error: {
      label: "Error",
      tone: "bg-destructive/15 text-destructive border-destructive/30",
      Icon: WifiOff,
    },
    idle: {
      label: "Disconnected",
      tone: "bg-muted text-muted-foreground border-border",
      Icon: WifiOff,
    },
  };
  const { label, tone, Icon } = map[status] ?? map.idle;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
        tone,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

function ConnectionCard({
  ipInput,
  setIpInput,
  onConnect,
  onDisconnect,
  status,
  error,
  connectedIp,
}: {
  ipInput: string;
  setIpInput: (v: string) => void;
  onConnect: (e: React.FormEvent) => void;
  onDisconnect: () => void;
  status: string;
  error: string | null;
  connectedIp: string;
}) {
  const connected = status === "connected" && connectedIp;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Wifi className="h-4 w-4 text-primary" />
          Connection
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onConnect} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={ipInput}
            onChange={(e) => setIpInput(e.target.value)}
            placeholder="192.168.1.42"
            inputMode="decimal"
            autoComplete="off"
            aria-label="ESP32 IP address"
            className="flex-1"
          />
          <div className="flex gap-2">
            <Button type="submit" className="flex-1 sm:flex-none">
              {connected ? "Reconnect" : "Connect"}
            </Button>
            {connectedIp && (
              <Button type="button" variant="outline" onClick={onDisconnect}>
                Disconnect
              </Button>
            )}
          </div>
        </form>
        {status === "error" && error && (
          <p className="mt-3 flex items-center gap-2 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> {error}
          </p>
        )}
        {!connectedIp && (
          <p className="mt-3 text-xs text-muted-foreground">
            Make sure your phone is on the same Wi-Fi as the ESP32.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ModeAndActuators({
  data,
  onCommand,
}: {
  data: GreenhouseData | null;
  onCommand: (cmd: GestureAction) => void;
}) {
  const mode = (data?.mode ?? "").toLowerCase();
  const isAuto = mode === "auto";
  return (
    <Card>
      <CardHeader className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 space-y-0 pb-3">
        <CardTitle className="flex min-w-0 items-center gap-2 text-base">
          <Power className="h-4 w-4 text-primary" />
          Actuators
        </CardTitle>
        <Badge
          variant="outline"
          className={cn(
            "shrink-0 border-2 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider",
            isAuto
              ? "border-info/50 bg-info/10 text-info"
              : "border-primary/50 bg-primary/10 text-primary",
          )}
        >
          {data ? (isAuto ? "Auto" : "Manual") : "—"}
        </Badge>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-2.5">
        <ActuatorTile
          label="Water Pump"
          icon={Droplets}
          on={data?.pump ?? false}
          onClick={() => onCommand("pump_toggle")}
          disabled={!data}
        />
        <ActuatorTile
          label="Grow Light"
          icon={Lightbulb}
          on={data?.light ?? false}
          onClick={() => onCommand("light_toggle")}
          disabled={!data}
        />
        <ActuatorTile
          label="Exhaust Fan"
          icon={Fan}
          on={data?.fan ?? false}
          onClick={() => onCommand("fan_toggle")}
          disabled={!data}
        />
        <ActuatorTile
          label="Aux Relay"
          icon={Plug}
          on={data?.aux ?? false}
          reservedLabel="Reserved for Future Expansion"
          disabled
        />
        <div className="col-span-2 grid grid-cols-2 gap-2.5 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => onCommand("mode_toggle")}
            disabled={!data}
          >
            Toggle Mode
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => onCommand("emergency")}
            disabled={!data}
          >
            <AlertTriangle className="h-4 w-4" />
            Emergency Stop
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ActuatorTile({
  label,
  icon: Icon,
  on,
  onClick,
  disabled,
  reservedLabel,
}: {
  label: string;
  icon: typeof Droplets;
  on: boolean;
  onClick?: () => void;
  disabled?: boolean;
  reservedLabel?: string;
}) {
  const interactive = Boolean(onClick) && !disabled;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!interactive}
      className={cn(
        "group relative flex flex-col gap-2 rounded-xl border p-3 text-left transition-all",
        on
          ? "border-success/40 bg-success/10"
          : "border-border bg-muted/40",
        interactive ? "hover:border-primary/60 active:scale-[0.98]" : "opacity-70",
      )}
    >
      <div className="flex items-center justify-between">
        <div
          className={cn(
            "grid h-9 w-9 place-items-center rounded-lg transition-colors",
            on ? "bg-success/20 text-success" : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
            on
              ? "bg-success/20 text-success"
              : "bg-muted text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              on ? "bg-success animate-pulse" : "bg-muted-foreground/50",
            )}
          />
          {on ? "On" : "Off"}
        </span>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{label}</p>
        {reservedLabel && (
          <p className="truncate text-[10px] text-muted-foreground">{reservedLabel}</p>
        )}
      </div>
    </button>
  );
}

function SensorsGrid({ data }: { data: GreenhouseData | null }) {
  const env = useMemo(
    () => [
      {
        key: "temp",
        label: "Temperature",
        unit: "°C",
        icon: Thermometer,
        tone: "warn" as const,
        value: data?.temp,
        decimals: 1,
      },
      {
        key: "humidity",
        label: "Humidity",
        unit: "%",
        icon: Droplets,
        tone: "info" as const,
        value: data?.humidity,
      },
    ],
    [data],
  );
  const soil = useMemo(
    () => [
      {
        key: "soil",
        label: "Soil Moisture",
        unit: "%",
        icon: Sprout,
        tone: "primary" as const,
        value: data?.soil,
      },
      {
        key: "ph",
        label: "pH Value",
        unit: "",
        icon: FlaskConical,
        tone: "primary" as const,
        value: data?.ph,
        decimals: 1,
      },
    ],
    [data],
  );
  const other = useMemo(
    () => [
      {
        key: "gas",
        label: "MQ2 Gas",
        unit: "ppm",
        icon: Wind,
        tone: "warn" as const,
        value: data?.gas,
      },
      {
        key: "tank",
        label: "Water Tank",
        unit: "%",
        icon: Waves,
        tone: "info" as const,
        value: data?.tank,
      },
    ],
    [data],
  );

  return (
    <div className="space-y-3">
      <SectionHeader title="Environment" />
      <div className="grid grid-cols-2 gap-2.5">
        {env.map(({ key, ...s }) => (
          <SensorCard key={key} {...s} />
        ))}
      </div>
      <SectionHeader title="Soil" />
      <div className="grid grid-cols-2 gap-2.5">
        {soil.map(({ key, ...s }) => (
          <SensorCard key={key} {...s} />
        ))}
      </div>
      <SectionHeader title="Air & Water" />
      <div className="grid grid-cols-2 gap-2.5">
        {other.map(({ key, ...s }) => (
          <SensorCard key={key} {...s} />
        ))}
      </div>
    </div>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
      {title}
    </h2>
  );
}

function SensorCard({
  label,
  unit,
  icon: Icon,
  tone,
  value,
  decimals = 0,
}: {
  label: string;
  unit: string;
  icon: typeof Thermometer;
  tone: "primary" | "info" | "warn";
  value: number | undefined;
  decimals?: number;
}) {
  const toneClass =
    tone === "primary"
      ? "bg-primary/15 text-primary"
      : tone === "info"
        ? "bg-info/15 text-info"
        : "bg-warning/20 text-warning-foreground";

  const display =
    typeof value === "number" && Number.isFinite(value)
      ? value.toFixed(decimals)
      : "—";

  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
      <div className="flex items-center justify-between">
        <div className={cn("grid h-9 w-9 place-items-center rounded-lg", toneClass)}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2 truncate text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 flex items-baseline gap-1 font-bold tabular-nums">
        <span className="text-2xl">{display}</span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}

const GESTURE_MAP: Array<{
  name: GestureName;
  cmd: string;
  hint: string;
}> = [
  { name: "forward_tilt", cmd: "pump_toggle", hint: "Tilt phone forward" },
  { name: "backward_tilt", cmd: "light_toggle", hint: "Tilt phone backward" },
  { name: "left_tilt", cmd: "fan_toggle", hint: "Tilt phone left" },
  { name: "right_tilt", cmd: "mode_toggle", hint: "Tilt phone right" },
  { name: "shake", cmd: "emergency", hint: "Shake firmly" },
];

function GesturePanel({
  enabled,
  onToggle,
  current,
  last,
  permission,
  disabled,
}: {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  current: GestureName;
  last: GestureName;
  permission: "unknown" | "granted" | "denied" | "unsupported";
  disabled: boolean;
}) {
  return (
    <Card>
      <CardHeader className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 space-y-0 pb-3">
        <CardTitle className="flex min-w-0 items-center gap-2 text-base">
          <Smartphone className="h-4 w-4 text-primary" />
          Gesture Control
        </CardTitle>
        <Switch
          checked={enabled}
          onCheckedChange={onToggle}
          disabled={disabled || permission === "unsupported"}
          aria-label="Enable gesture control"
        />
      </CardHeader>
      <CardContent className="space-y-3">
        {permission === "unsupported" && (
          <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-foreground">
            This device does not expose motion sensors to the browser.
          </p>
        )}
        {disabled && (
          <p className="text-xs text-muted-foreground">
            Connect to the ESP32 to enable gesture commands.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <GestureReadout label="Current" gesture={current} active={enabled} pulse />
          <GestureReadout label="Last Action" gesture={last} active={enabled} />
        </div>

        <div className="space-y-1.5 rounded-xl border border-border bg-muted/30 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Gesture Map
          </p>
          <ul className="divide-y divide-border/60 text-sm">
            {GESTURE_MAP.map((g) => (
              <li
                key={g.name}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{GESTURE_LABEL[g.name]}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{g.hint}</p>
                </div>
                <code className="shrink-0 rounded-md bg-background px-2 py-1 font-mono text-[10px] text-primary">
                  {g.cmd}
                </code>
              </li>
            ))}
          </ul>
          <p className="pt-1 text-[10px] text-muted-foreground">
            Hold tilts at &gt;25° for 800ms. Shake firmly for emergency stop.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function GestureReadout({
  label,
  gesture,
  active,
  pulse,
}: {
  label: string;
  gesture: GestureName;
  active: boolean;
  pulse?: boolean;
}) {
  const live = active && gesture !== "none";
  return (
    <div
      className={cn(
        "rounded-xl border p-3 transition-colors",
        live ? "border-primary/50 bg-primary/10" : "border-border bg-muted/40",
      )}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <span
          className={cn(
            "h-2 w-2 rounded-full",
            live ? "bg-primary" : "bg-muted-foreground/40",
            live && pulse && "animate-pulse",
          )}
        />
        <p className="truncate text-base font-semibold">{GESTURE_LABEL[gesture]}</p>
      </div>
    </div>
  );
}
