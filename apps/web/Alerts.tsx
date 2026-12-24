import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, base, session } from "./live";

export function Alerts() {
  const user = session();
  const supported =
    import.meta.env.PROD &&
    "PushManager" in window &&
    "serviceWorker" in navigator;
  const config = useQuery<{ key: string | null }>({
    queryKey: ["alerts"],
    enabled: !!user.token && supported,
    queryFn: () => api(base + "alerts"),
    retry: false,
  });
  const [message, set] = useState("");
  const [busy, wait] = useState(false);
  const key = config.data?.key;
  if (!key || !user.token || !supported) return null;
  async function change(enable: boolean) {
    wait(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (enable) {
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
        try {
          await api(base + "alerts", sub.toJSON());
        } catch (e) {
          await sub.unsubscribe();
          throw e;
        }
        set("Wicket alerts enabled on this device.");
      } else {
        const sub = await reg.pushManager.getSubscription();
        await sub?.unsubscribe();
        const res = await fetch("/api" + base + "alerts", {
          method: "DELETE",
          headers: { Authorization: "Bearer " + user.token },
        });
        if (!res.ok) throw Error();
        set("Alerts disabled.");
      }
    } catch {
      set("Could not change alerts. Check browser permissions and sign-in.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="mt-4">
      <summary>Wicket alerts</summary>
      <p>One device per account. Alerts stay on after sign-out.</p>
      <button disabled={busy} onClick={() => change(true)}>
        Enable alerts
      </button>{" "}
      <button disabled={busy} onClick={() => change(false)}>
        Disable alerts
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
