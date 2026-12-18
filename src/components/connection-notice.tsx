"use client";

import * as React from "react";
import { toast } from "sonner";

/**
 * Tells the listener when the connection drops and when it's back, so a pause
 * reads as "waiting" rather than "broken". Everything that needs the network
 * waits and resumes by itself.
 */
export function ConnectionNotice() {
  React.useEffect(() => {
    const offline = () =>
      toast("You're offline", {
        id: "connection",
        duration: Infinity,
        description:
          "The Neural voice keeps reading. Cloud voice, downloads and clean-up will carry on by themselves when you're back.",
      });
    const online = () => {
      toast.success("Back online", { id: "connection", duration: 2500, description: "Carrying on where things stopped." });
    };
    if (navigator.onLine === false) offline();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  return null;
}
