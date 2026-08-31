"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";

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
    <Badge variant={status === "connected" ? "ok" : status === "offline" ? "bad" : "muted"}>
      {status === "checking" && "Checking JPL…"}
      {status === "connected" && "JPL Connected"}
      {status === "offline" && "JPL Offline"}
    </Badge>
  );
}
