import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { ExpenseForm } from "./ExpenseForm";
import { useI18n } from "./i18n";
import type { ExpenseRow, LogEntry, RoomState } from "./types";
import { Title } from "./Title";

type Props = {
  state: RoomState;
  token: string;
  me: number;
  /** Changes whenever the room data reloads, so the change log refreshes too. */
  version: number;
  onChanged: () => void;
};

export function History({ state, token, me, version, onChanged }: Props) {
  const { t, money, day } = useI18n();
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [undo, setUndo] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const nameOf = (id: number) => state.members.find((m) => m.id === id)?.name ?? "?";

  async function act(id: number, run: () => Promise<unknown>, after: () => void) {
    if (pendingId !== null) return;
    setPendingId(id);
    setMessage(null);
    try {
      await run();
      after();
      onChanged();
    } catch (err) {
      setMessage(err instanceof ApiError && err.message ? err.message : t.netErr);
    } finally {
      setPendingId(null);
    }
  }

  const remove = (id: number) =>
    act(
      id,
      () => api(`/room/expenses/${id}`, { token, member: me, method: "DELETE" }),
      () => setUndo(id),
    );
  const restore = (id: number) =>
    act(
      id,
      () => api(`/room/expenses/${id}/restore`, { token, member: me, method: "POST" }),
      () => {
        setUndo(null);
        setMessage(t.restored);
      },
    );

  if (editing)
    return (
      <ExpenseForm
        token={token}
        me={me}
        members={state.members}
        initial={editing}
        onDone={() => {
          setEditing(null);
          onChanged();
        }}
        onCancel={() => setEditing(null)}
        onReload={() => {
          setEditing(null);
          onChanged();
        }}
      />
    );

  return (
    <section>
      {undo !== null ? (
        <div className="notice" role="status">
          <span>{t.deleted}</span>
          <button
            type="button"
            className="btn"
            disabled={pendingId !== null}
            onClick={() => restore(undo)}
          >
            {t.undo}
          </button>
        </div>
      ) : null}
      {message ? (
        <p className="notice" role="status">
          {message}
        </p>
      ) : null}

      <Title>{t.expensesTitle}</Title>
      {state.expenses.length === 0 ? (
        <p className="empty">{t.nothingYet}</p>
      ) : (
        <ul className="ledger" aria-label={t.expensesTitle}>
          {state.expenses.map((e) => (
            <li key={e.id} className="row expense">
              <span className="who">
                <span className="what">{e.note || t.noNote}</span>
                <span className="meta">
                  {t.paidFor(nameOf(e.payer_id))} · {day(e.spent_on)} ·{" "}
                  {t.splitWays(e.share_ids.length)}
                </span>
              </span>
              <span className="amount">{money(e.amount)}</span>
              <span className="row-actions">
                <button type="button" className="btn btn-quiet" onClick={() => setEditing(e)}>
                  {t.edit}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={pendingId !== null}
                  onClick={() => remove(e.id)}
                >
                  {t.delete}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h2>{t.paymentsTitle}</h2>
      {state.settlements.length === 0 ? (
        <p className="empty">{t.nothingYet}</p>
      ) : (
        <ul className="ledger" aria-label={t.paymentsTitle}>
          {state.settlements.map((s) => (
            <li key={s.id} className="row">
              <span className="who">
                <span className="what">{t.paidTo(nameOf(s.from_id), nameOf(s.to_id))}</span>
                <span className="meta">
                  {t[s.method]} · {day(s.created_at)}
                </span>
              </span>
              <span className="amount">{money(s.amount)}</span>
            </li>
          ))}
        </ul>
      )}

      <ChangeLog
        token={token}
        version={version}
        activeIds={state.expenses.map((e) => e.id)}
        busy={pendingId !== null}
        onRestore={restore}
      />
    </section>
  );
}

type LogProps = {
  token: string;
  version: number;
  activeIds: number[];
  busy: boolean;
  onRestore: (id: number) => void;
};

type LogPage = { entries: LogEntry[]; next: number | null };

function parse(json: string | null): { id?: number; amount?: number; note?: string } {
  try {
    const v: unknown = json ? JSON.parse(json) : null;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function ChangeLog({ token, version, activeIds, busy, onRestore }: LogProps) {
  const { t, money, day } = useI18n();
  const [pages, setPages] = useState<{ version: number; data: LogPage } | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    api<LogPage>("/room/log", { token }).then(
      (r) => live && setPages({ version, data: r.data }),
      () => live && setFailed(version),
    );
    return () => {
      live = false;
    };
  }, [token, version, retry]);

  async function older(before: number) {
    try {
      const r = await api<LogPage>(`/room/log?before=${before}`, { token });
      setPages((p) =>
        p
          ? {
              version: p.version,
              data: { entries: [...p.data.entries, ...r.data.entries], next: r.data.next },
            }
          : p,
      );
    } catch {
      setFailed(version);
    }
  }

  const current = pages?.version === version ? pages.data : null;
  return (
    <>
      <h2>{t.changeLog}</h2>
      {failed === version && !current ? (
        <div className="notice notice-error" role="alert">
          <p>{t.couldntLoad}</p>
          <button type="button" className="btn" onClick={() => setRetry((n) => n + 1)}>
            {t.retry}
          </button>
        </div>
      ) : !current ? (
        <p className="empty" aria-busy="true">
          {t.loading}
        </p>
      ) : current.entries.length === 0 ? (
        <p className="empty">{t.nothingYet}</p>
      ) : (
        <ul className="ledger log" aria-label={t.changeLog}>
          {current.entries.map((e) => {
            const before = parse(e.before_json);
            const after = parse(e.after_json);
            const subject = e.action === "expense.delete" ? before : after;
            const canRestore =
              e.action === "expense.delete" &&
              typeof before.id === "number" &&
              !activeIds.includes(before.id);
            return (
              <li key={e.id} className="row">
                <span className="who">
                  <span className="what">
                    {e.actor_name} {t.action[e.action] ?? e.action}
                    {subject.note ? `: ${subject.note}` : ""}
                  </span>
                  <span className="meta">{day(e.at)}</span>
                </span>
                <span className="amount">
                  {typeof subject.amount === "number" ? money(subject.amount) : ""}
                </span>
                {canRestore ? (
                  <button
                    type="button"
                    className="btn btn-quiet"
                    disabled={busy}
                    onClick={() => onRestore(before.id as number)}
                  >
                    {t.restore}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {current?.next ? (
        <button type="button" className="btn" onClick={() => older(current.next as number)}>
          {t.loadOlder}
        </button>
      ) : null}
    </>
  );
}
