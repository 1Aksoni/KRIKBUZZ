import { Alerts } from "./Alerts";
import { Voice } from "./Voice";
import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  buckets,
  predictionTargets,
  scoreLine,
  type Score,
} from "../../packages/shared";
import { api, base, live, session, useStream } from "./live";
import "./style.css";
function Account() {
  const { name } = session();
  const [mode, set] = useState(""),
    [error, fail] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [pending, waiting] = useState(false);
  useEffect(() => {
    if (mode && dialog.current) {
      if (!dialog.current.open) dialog.current.showModal();
      dialog.current.querySelector("input")?.focus();
    }
  }, [mode]);
  function dismiss() {
    dialog.current?.close();
    set("");
    fail("");
    trigger.current?.focus();
  }
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    waiting(true);
    try {
      const r = await api(
        "/auth/" + mode,
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      dismiss();
      session.setState({ name: r.user.name, token: r.token });
      set("");
      fail("");
    } catch (e) {
      fail(String(e));
    } finally {
      waiting(false);
    }
  }
  return name ? (
    <button
      ref={trigger}
      onClick={() => session.setState({ token: "", name: "" })}
    >
      {name} · Sign out
    </button>
  ) : (
    <>
      <button ref={trigger} aria-haspopup="dialog" onClick={() => set("login")}>
        Sign in
      </button>
      {mode && (
        <dialog
          ref={dialog}
          aria-labelledby="auth-title"
          onCancel={(e) => {
            e.preventDefault();
            dismiss();
          }}
          onKeyDown={(e) => {
            if (e.key !== "Tab") return;
            const controls = e.currentTarget.querySelectorAll<HTMLElement>(
              "button:enabled,input:enabled",
            );
            const first = controls[0],
              last = controls[controls.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            }
            if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }}
        >
          <form className="grid gap-4 card w-80 max-w-full" onSubmit={login}>
            <button type="button" onClick={dismiss}>
              Close
            </button>
            <h2 id="auth-title">
              {mode === "login" ? "Welcome back" : "Join Krikbuzz"}
            </h2>
            {mode === "signup" && (
              <input
                name="name"
                aria-label="Name"
                placeholder="Name"
                required
              />
            )}
            <input
              name="email"
              aria-label="Email"
              type="email"
              placeholder="Email"
              required
            />
            <input
              name="password"
              aria-label="Password"
              type="password"
              placeholder="Password · 8+ characters"
              minLength={8}
              required
            />
            <button className="primary" disabled={pending}>
              {pending ? "Signing in…" : "Continue"}
            </button>
            <button
              type="button"
              onClick={() => set(mode === "login" ? "signup" : "login")}
            >
              {mode === "login" ? "Create account" : "Use existing account"}
            </button>
            <p role="alert">{error}</p>
          </form>
        </dialog>
      )}
    </>
  );
}
function Panel({ ask = false }) {
  const [result, set] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const chat = useQuery<{ _id: string; name: string; text: string }[]>({
    queryKey: ["panel", "chat"],
    queryFn: () => api(base + "chat"),
    enabled: !ask,
  });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const summary = (e.nativeEvent as SubmitEvent).submitter?.id === "summary";
    set("Sending…");
    try {
      const r = await api(
        base + (summary ? "summary" : ask ? "ask" : "chat"),
        Object.fromEntries(new FormData(form)),
      );
      set(r.answer || "");
      form.reset();
    } catch (e) {
      set(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <section id={ask ? "ask" : "chat"}>
      <h2>{ask ? "✦ Ask the Match" : "Fan chat"}</h2>
      {!ask && (
        <div className="max-h-56 overflow-auto">
          {chat.isError
            ? "Chat unavailable"
            : chat.isPending
              ? "Loading…"
              : chat.data.length
                ? [...chat.data].reverse().map((m) => (
                    <p key={m._id}>
                      <strong>{m.name}</strong> {m.text}
                    </p>
                  ))
                : "Start the conversation"}
        </div>
      )}
      <form onSubmit={submit}>
        <div className="my-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input
            required
            ref={input}
            aria-label={ask ? "Question" : "Message"}
            name={ask ? "question" : "text"}
            placeholder={ask ? "How many sixes?" : "Write a message…"}
          />
          <button
            type="submit"
            className="whitespace-nowrap"
            disabled={result === "Sending…"}
          >
            {ask ? "Ask" : "Send"}
          </button>
        </div>
        {ask && (
          <Voice
            onText={(text) => {
              if (input.current) {
                input.current.value = text;
                input.current.focus();
              }
            }}
          />
        )}
        {ask && (
          <button id="summary" disabled={result === "Sending…"} formNoValidate>
            Innings highlights
          </button>
        )}
      </form>
      <p role="status">{result}</p>
    </section>
  );
}
function Pick({
  cycle,
  innings,
  over,
}: {
  cycle: number;
  innings: number;
  over: number;
}) {
  const { token } = session();
  const [result, set] = useState("");
  const [busy, wait] = useState(!!token);
  useEffect(() => {
    let mounted = true;
    set("");
    if (!token) {
      wait(false);
      return;
    }
    wait(true);
    api(base + "predictions")
      .then(({ picks }) => {
        const mine = picks.find(
          (p: { cycle: number; innings: number; over: number }) =>
            p.cycle === cycle && p.innings === innings && p.over === over,
        );
        if (mounted && mine) set("Locked in · " + mine.bucket);
      })
      .catch(() => {
        if (mounted) set("Could not load your prediction");
      })
      .finally(() => {
        if (mounted) wait(false);
      });
    return () => {
      mounted = false;
    };
  }, [cycle, innings, over, token]);
  async function submit(bucket: string) {
    wait(true);
    try {
      await api(base + "predictions", { cycle, innings, over, bucket });
      set("Locked in · " + bucket);
    } catch (e) {
      set(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="mt-3" disabled={busy || result.startsWith("Locked")}>
      <legend>
        Match {cycle} · Innings {innings} · Over {over}
      </legend>
      <div className="flex gap-2 my-2">
        {buckets.map((b) => (
          <button className="flex-1" key={b} onClick={() => submit(b)}>
            {b}
          </button>
        ))}
      </div>
      <p role="status">{busy ? "Checking…" : result}</p>
    </fieldset>
  );
}
function Predict({ score }: { score: Score }) {
  return (
    <section id="predict">
      <h2>Predict the over</h2>
      <small>Locks on the first delivery · Exact +10 · Adjacent +3</small>
      {predictionTargets(score).map((t) => (
        <Pick key={[t.cycle, t.innings, t.over].join()} {...t} />
      ))}
    </section>
  );
}
function Finished() {
  const history = useQuery<{
    summaries: {
      seq: number;
      cycle: number;
      innings: number;
      highlights: string[];
    }[];
  }>({
    queryKey: ["panel", "summaries"],
    queryFn: () => api(base + "summaries"),
    refetchInterval: 60000,
  });
  return (
    <section>
      <h2>Completed innings</h2>
      {history.isPending ? (
        "Loading…"
      ) : history.isError ? (
        <button onClick={() => history.refetch()}>Retry highlights</button>
      ) : !history.data.summaries.length ? (
        "Highlights appear after an innings ends."
      ) : (
        history.data.summaries.map((h) => (
          <details key={h.seq}>
            <summary className="cursor-pointer py-2">
              Match {h.cycle} · Innings {h.innings}
            </summary>
            <ol className="list-decimal pl-5">
              {h.highlights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </details>
        ))
      )}
    </section>
  );
}
function App() {
  const { balls, status, announcement } = live();
  const match = useQuery<{ score: Score }[]>({
    queryKey: ["match"],
    queryFn: () => api("/matches"),
    refetchOnWindowFocus: false,
  });
  const board = useQuery<{ name: string; points: number; _id: string }[]>({
    queryKey: ["panel", "leaderboard"],
    queryFn: () => api(base + "leaderboard"),
  });
  const snapshot = match.data?.[0].score;
  useStream(snapshot);
  const s =
    snapshot && (!balls.length || snapshot.seq > balls[0].seq)
      ? snapshot
      : balls[0]?.score;
  const teams =
    s?.innings === 2 ? ["Australia", "India"] : ["India", "Australia"];
  return (
    <main className="max-w-7xl mx-auto p-3 sm:p-6">
      <header className="flex flex-wrap items-center gap-3 mb-6">
        <b className="mr-auto text-xl italic">
          Krikbuzz<span> Live</span>
        </b>
        <small role="status" aria-atomic="true">
          <span className="sr-only">Connection </span>
          <span>{status}</span>
        </small>
        <div
          role="status"
          className="sr-only"
          aria-atomic="true"
          data-testid="score-announcement"
        >
          {announcement}
        </div>
        <Account />
      </header>
      {!s ? (
        match.isError ? (
          <button onClick={() => match.refetch()}>
            Match unavailable · Retry
          </button>
        ) : (
          "Loading match…"
        )
      ) : (
        <>
          <section className="hero">
            <div className="flex justify-between">
              <strong>● LIVE　 /　 T20 SIMULATION</strong>
              <small>
                Match {s.cycle} · Innings {s.innings}
              </small>
            </div>
            <h1>
              {teams[0]} <small>vs {teams[1]}</small>
            </h1>
            <div className="flex flex-wrap items-end gap-x-6">
              <b
                className="score"
                aria-label={s.runs + " runs for " + s.wickets + " wickets"}
              >
                {s.runs}/{s.wickets}
              </b>
              <div>
                OVERS
                <br />
                <b>{s.overs}</b>
              </div>
              <div>
                RUN RATE
                <br />
                <b>{s.rate.toFixed(2)}</b>
              </div>
              {!!s.target && (
                <div>
                  {" "}
                  TARGET
                  <br />
                  <b>{s.target}</b>
                </div>
              )}
            </div>
            {s.card && (
              <details className="mt-4">
                <summary className="cursor-pointer">
                  {s.card.batting[s.card.striker].name} ·{" "}
                  {s.card.batting[s.card.striker].runs} (
                  {s.card.batting[s.card.striker].balls}) · Scorecard
                </summary>
                <table className="w-full mt-2 text-left">
                  <thead>
                    <tr>
                      {["Batter", "R", "B", "4s", "6s"].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.card.batting.map((b, i) => (
                      <tr key={b.name}>
                        <td>
                          {b.name}
                          {b.out ? " (out)" : i === s.card?.striker ? " *" : ""}
                        </td>
                        <td>{b.runs}</td>
                        <td>{b.balls}</td>
                        <td>{b.fours}</td>
                        <td>{b.sixes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>Extras {s.card.extras} · Bowling wickets</p>
                {s.card.bowling.map((b, i) => (
                  <p key={b.name}>
                    {b.name} {i === s.card?.bowler ? "*" : ""} · {b.wickets}/
                    {b.runs} ({Math.floor(b.legal / 6)}.{b.legal % 6})
                  </p>
                ))}
              </details>
            )}
            <div className="flex gap-2 mt-5 items-center flex-wrap">
              <small>Last six</small>
              {balls
                .filter(
                  (b) =>
                    b.score.cycle === s.cycle && b.score.innings === s.innings,
                )
                .slice(0, 6)
                .reverse()
                .map((b) => (
                  <i key={b.seq} data-play={b.outcome}>
                    {b.outcome}
                  </i>
                ))}
            </div>
            <Alerts />
          </section>
          <nav className="flex flex-wrap justify-around py-3 lg:hidden">
            {["feed", "predict", "leaders", "chat", "ask"].map((id) => (
              <a key={id} href={"#" + id}>
                {id}
              </a>
            ))}
          </nav>
          <div className="grid lg:grid-cols-[1.45fr_1fr_1fr] gap-4 items-start lg:mt-4">
            <section id="feed">
              <h2>Ball by ball</h2>
              <div className="overflow-y-auto max-h-[60vh]">
                {!balls.length && "Waiting for deliveries…"}
                {balls.map((b) => (
                  <article key={b.seq}>
                    <small>{b.score.overs}</small>
                    <i data-play={b.outcome}>{b.outcome}</i>
                    <div>
                      {b.commentary || scoreLine(b)}
                      <br />
                      <small>
                        {!b.commentary
                          ? "Live score"
                          : b.commentarySource === "gemini"
                            ? "✦ AI commentary"
                            : b.commentarySource === "mock"
                              ? "Test commentary"
                              : "Commentary"}
                      </small>
                    </div>
                  </article>
                ))}
              </div>
            </section>
            <div className="grid gap-4">
              <Predict score={s} />
              <section id="leaders">
                <h2>Leaderboard</h2>
                {board.isError
                  ? "Unavailable"
                  : board.isPending
                    ? "Loading…"
                    : board.data.length
                      ? board.data.map((r, i) => (
                          <article key={r._id}>
                            {i + 1}　{r.name}
                            <strong className="ml-auto">{r.points} pts</strong>
                          </article>
                        ))
                      : "Points appear after an over settles"}
              </section>
            </div>
            <div className="grid gap-4">
              <Panel ask />
              <Panel />
              <Finished />
            </div>
          </div>
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <App />
  </QueryClientProvider>,
);
