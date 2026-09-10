"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";

/**
 * Reachability of the small-body ephemeris service. Since the Sun, Moon and
 * planets are now computed locally by Swiss Ephemeris, this only affects
 * Chiron and the Kuber/Vishwakerma/Manmatha small bodies — which is what the label says, rather
 * than implying the whole chart depends on a network service.
 */
export function JplStatusBadge() {
  const [status, setStatus] = React.useState<"checking" | "connected" | "offline">("checking");

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/jpl/test")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setStatus(data.connected ? "connected" : "offline");
      })
      .catch(() => {
        if (!cancelled) setStatus("offline");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Badge
      variant={status === "connected" ? "ok" : status === "offline" ? "bad" : "muted"}
      title="Reachability of the small-body ephemeris service (Chiron and Kuber/Vishwakerma/Manmatha). The Sun, Moon and planets are computed locally and are unaffected."
    >
      {status === "checking" && "Checking small bodies…"}
      {status === "connected" && "Small bodies online"}
      {status === "offline" && "Small bodies offline"}
    </Badge>
  );
}
