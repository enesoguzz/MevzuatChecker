import { BrickWallShield, Network, Server, Wifi } from "lucide-react";

const ICONS = { FIREWALL: BrickWallShield, SWITCH: Network, ACCESS_POINT: Wifi } as const;

export function DeviceIcon({ code, className }: { code: string; className?: string }) {
  const Icon = ICONS[code as keyof typeof ICONS] ?? Server;
  return <Icon className={className} aria-hidden />;
}
