import { create } from "zustand";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { gap, type Ball, type Score } from "../../packages/shared";
const backend: string = import.meta.env.VITE_API_ORIGIN || location.origin;
const socketOrigin = backend.replace(/^http/, "ws");
export const base = "/matches/demo/";
type Login = { token: string; name: string };
const empty: Login = { token: "", name: "" };
const key = "krikbuzz.session";

// Only use exp to schedule UI cleanup. The API verifies the signature and role.
function expiresAt(token: string) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload));
    return Number.isSafeInteger(exp) ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}
function restore(): Login {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      typeof saved?.name === "string" &&
      typeof saved.token === "string" &&
      expiresAt(saved.token) > Date.now()
    )
      return { name: saved.name, token: saved.token };
    sessionStorage.removeItem(key);
  } catch {
    /* Storage may be blocked or malformed. */
  }
  return empty;
}
export const session = create<Login>(restore);
let expiryTimer: number | undefined;
function syncSession(login: Login) {
  window.clearTimeout(expiryTimer);
  if (login.token) {
    expiryTimer = window.setTimeout(
      () => session.setState(empty),
      expiresAt(login.token) - Date.now(),
    );
  }
  try {
    if (login.token) sessionStorage.setItem(key, JSON.stringify(login));
    else sessionStorage.removeItem(key);
  } catch {
    /* Keep the in-memory login when browser storage is disabled. */
  }
}
session.subscribe(syncSession);
syncSession(session.getState());
export async function api(
  path: string,
  data?: object,
  method = data ? "POST" : "GET",
) {
  const { token } = session.getState();
  const response = await fetch(backend + "/api" + path, {
    method,
    headers: {
      ...(data ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
  if (
    response.status === 401 &&
    token &&
    session.getState().token === token &&
    !path.startsWith("/auth/")
  )
    session.setState(empty);
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => ({}))).error || "Connection failed",
    );
  return response.json();
}
export const live = create<{
  status: string;
  balls: Ball[];
  announcement: string;
}>(() => ({
  announcement: "",
  status: "Connecting",
  balls: [],
}));
export function useStream(score?: Score) {
  const client = useQueryClient();
  const ready = !!score;
  useEffect(() => {
    if (!ready || !score) return;
    const initialSeq = score.seq;
    let last = Math.max(score.seq - 30, 0),
      closed = false,
      socket: WebSocket,
      timer: number;
    const early = new Map<
      number,
      Pick<Ball, "commentary" | "commentarySource">
    >();
    function connect() {
      socket = new WebSocket(socketOrigin + "/ws?matchId=demo&since=" + last);
      socket.onopen = () => {
        live.setState({ status: "Connected" });
        void client.invalidateQueries({ queryKey: ["panel"] });
      };
      socket.onclose = () => {
        if (!closed) {
          live.setState({ status: "Reconnecting" });
          timer = window.setTimeout(connect, 1000);
        }
      };
      socket.onmessage = ({ data }) => {
        const event = JSON.parse(data);
        if (event.type === "ball") {
          if (event.seq <= last) return;
          if (gap(last, event.seq)) return socket.close();
          if (early.has(event.seq)) {
            Object.assign(event, early.get(event.seq));
            early.delete(event.seq);
          }
          const important =
            event.seq > initialSeq &&
            (event.score.ended || event.outcome === "W" || event.complete);
          const message =
            (event.score.ended
              ? "Innings complete"
              : event.outcome === "W"
                ? "Wicket"
                : "Over complete") +
            ". " +
            event.score.runs +
            " runs for " +
            event.score.wickets +
            " wickets after " +
            event.score.overs +
            " overs.";
          live.setState((s) => ({
            announcement: important ? message : s.announcement,
            balls: [event, ...s.balls].slice(0, 40),
          }));
          last = event.seq;
        } else if (event.type === "commentary" && event.seq > last) {
          if (early.size >= 40) early.delete(early.keys().next().value!);
          early.set(event.seq, {
            commentary: event.commentary,
            commentarySource: event.commentarySource,
          });
        } else if (event.type === "commentary")
          live.setState((s) => ({
            balls: s.balls.map((b) =>
              b.seq === event.seq
                ? {
                    ...b,
                    commentary: event.commentary,
                    commentarySource: event.commentarySource,
                  }
                : b,
            ),
          }));
        else void client.invalidateQueries({ queryKey: ["panel", event.type] });
      };
    }
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      socket.close();
    };
  }, [ready]);
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker
    .register("/sw.js")
    .catch(() => console.warn("Offline scorecard unavailable"));
  live.subscribe(({ balls }, previous) => {
    const ball = balls[0];
    if (!ball || previous.balls[0]?.seq === ball.seq) return;
    try {
      localStorage.setItem(
        "krikbuzz.score",
        JSON.stringify({ score: ball.score, time: ball.time }),
      );
    } catch {
      /* Storage may be disabled. */
    }
  });
}
