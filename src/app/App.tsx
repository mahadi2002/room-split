import { useEffect, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import { Balances } from "./Balances";
import { CreateRoom } from "./CreateRoom";
import { ExpenseForm } from "./ExpenseForm";
import { History } from "./History";
import { I18nProvider, useI18n } from "./i18n";
import { saveMe, savedMe } from "./storage";
import { Title } from "./Title";
import type { RoomState } from "./types";

type View = "balances" | "add" | "history";

// The fragment holds the token and the view: #<token> or #<token>/add. Browsers never send it.
function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
function useHash() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [token = "", rest = ""] = hash.replace(/^#/, "").split("/");
  const view: View = rest === "add" || rest === "history" ? rest : "balances";
  return { token, view };
}

export function App() {
  return (
    <I18nProvider>
      <Shell />
    </I18nProvider>
  );
}

function Shell() {
  const { token, view } = useHash();
  const { t, setLang, lang } = useI18n();
  return (
    <div className="page">
      <header className="masthead">
        <a className="brand" href={token ? `#${token}` : "#"}>
          {t.appName}
        </a>
        <button
          type="button"
          className="btn btn-quiet lang"
          lang={lang === "en" ? "bn" : "en"}
          onClick={() => setLang(lang === "en" ? "bn" : "en")}
        >
          {t.switchLang}
        </button>
      </header>
      <main id="main">
        {token ? <RoomPage key={token} token={token} view={view} /> : <CreateRoom />}
      </main>
    </div>
  );
}

type Load = { nonce: number; state?: RoomState; error?: ApiError };

function RoomPage({ token, view }: { token: string; view: View }) {
  const { t } = useI18n();
  const [nonce, setNonce] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const reload = () => setNonce((n) => n + 1);

  // Refetch on every change of view too, so another phone's changes show up when you switch tabs.
  useEffect(() => {
    let live = true;
    api<RoomState>("/room", { token }).then(
      (r) => live && setLoad({ nonce, state: r.data }),
      (e: unknown) => {
        const error = e instanceof ApiError ? e : new ApiError(0, "network", "");
        // A failed background refresh keeps the last good data on screen.
        if (live) setLoad((prev) => ({ nonce, state: prev?.state, error }));
      },
    );
    return () => {
      live = false;
    };
  }, [token, nonce, view]);

  // Coming back to the app (switching from bKash, unlocking the phone) refreshes it.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && setNonce((n) => n + 1);
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  if (!load)
    return (
      <p className="status" aria-busy="true">
        {t.loading}
      </p>
    );
  if (load.error && !load.state) {
    if (load.error.status === 404)
      return (
        <div className="notice notice-error" role="alert">
          <p>{t.badLink}</p>
          <a className="btn btn-primary" href="#">
            {t.newRoom}
          </a>
        </div>
      );
    return (
      <div className="notice notice-error" role="alert">
        <p>{t.netErr}</p>
        <button type="button" className="btn btn-primary" onClick={reload}>
          {t.retry}
        </button>
      </div>
    );
  }
  const state = load.state as RoomState;
  const roomKey = `${state.room.name}|${state.room.created_at}`;
  const stored = picked === undefined ? savedMe(roomKey) : picked;
  const me = state.members.some((m) => m.id === stored) ? (stored as number) : null;

  if (me === null)
    return (
      <section className="form">
        <Title level={1}>{t.whoTitle}</Title>
        <p className="lede">{t.whoHint}</p>
        <div className="choices">
          {state.members.map((m) => (
            <button
              key={m.id}
              type="button"
              className="btn btn-choice"
              onClick={() => {
                saveMe(roomKey, m.id);
                setPicked(m.id);
              }}
            >
              {m.name}
            </button>
          ))}
        </div>
      </section>
    );

  const myName = state.members.find((m) => m.id === me)?.name ?? "";
  return (
    <>
      <div className="room-head">
        <h1>{state.room.name}</h1>
        <p className="iam">
          {t.iam(myName)} ·{" "}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              saveMe(roomKey, undefined);
              setPicked(null);
            }}
          >
            {t.switchMe}
          </button>
        </p>
      </div>

      {view === "add" ? (
        <ExpenseForm
          key={nonce}
          token={token}
          me={me}
          members={state.members}
          onDone={() => {
            reload();
            location.hash = token;
          }}
        />
      ) : view === "history" ? (
        <History state={state} token={token} me={me} version={nonce} onChanged={reload} />
      ) : (
        <Balances state={state} token={token} me={me} onChanged={reload} />
      )}

      <nav className="tabs" aria-label={t.appName}>
        {(
          [
            ["balances", "", t.navBalances],
            ["add", "/add", t.navAdd],
            ["history", "/history", t.navHistory],
          ] as const
        ).map(([v, suffix, label]) => (
          <a key={v} href={`#${token}${suffix}`} aria-current={view === v ? "page" : undefined}>
            {label}
          </a>
        ))}
      </nav>
    </>
  );
}
