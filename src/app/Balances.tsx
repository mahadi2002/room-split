import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { settlementSchema } from "../lib/schema";
import { api, ApiError, newKey } from "./api";
import { toAsciiDigits, useI18n } from "./i18n";
import type { Member, RoomState, Transfer } from "./types";
import { Title } from "./Title";

type Props = { state: RoomState; token: string; me: number; onChanged: () => void };

export function Balances({ state, token, me, onChanged }: Props) {
  const { t, money } = useI18n();
  const [paying, setPaying] = useState<Transfer | null>(null);
  const nameOf = (id: number) => state.members.find((m) => m.id === id)?.name ?? "?";

  return (
    <section>
      <Title>{t.balancesTitle}</Title>
      <ul className="ledger" aria-label={t.balancesTitle}>
        {state.members.map((m) => {
          const b = state.balances[m.id] ?? 0;
          const tone = b > 0 ? "owed" : b < 0 ? "owes" : "even";
          return (
            <li key={m.id} className="row">
              <span className="who">
                {m.name}
                {m.id === me ? <span className="tag"> ({t.you})</span> : null}
              </span>
              <span className={`amount amount-${tone}`}>
                {money(b, true)}
                <span className="amount-word">{b > 0 ? t.getsBack : b < 0 ? t.owes : t.even}</span>
              </span>
            </li>
          );
        })}
      </ul>

      {state.expenses.length === 0 ? (
        <p className="empty">
          {t.noExpenses} <a href={`#${token}/add`}>{t.addFirst}</a>
        </p>
      ) : (
        <>
          <h2>{t.settleTitle}</h2>
          {state.transfers.length === 0 ? (
            <p className="empty">{t.allSettled}</p>
          ) : (
            <ul className="ledger" aria-label={t.settleTitle}>
              {state.transfers.map((tr) => (
                <li key={`${tr.from}-${tr.to}`} className="row transfer">
                  <span className="who">{t.pays(nameOf(tr.from), nameOf(tr.to))}</span>
                  <mark className="amount">{money(tr.amount)}</mark>
                  <button type="button" className="btn" onClick={() => setPaying(tr)}>
                    {t.markPaid}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {paying ? (
        <PayDialog
          transfer={paying}
          members={state.members}
          token={token}
          me={me}
          onClose={() => setPaying(null)}
          onDone={() => {
            setPaying(null);
            onChanged();
          }}
        />
      ) : null}
    </section>
  );
}

type PayProps = {
  transfer: Transfer;
  members: Member[];
  token: string;
  me: number;
  onClose: () => void;
  onDone: () => void;
};

function PayDialog({ transfer, members, token, me, onClose, onDone }: PayProps) {
  const { t } = useI18n();
  const uid = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState(String(transfer.amount));
  const [method, setMethod] = useState<"bkash" | "cash">("bkash");
  const [bad, setBad] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const busy = useRef(false);
  const idemKey = useRef(newKey());
  const nameOf = (id: number) => members.find((m) => m.id === id)?.name ?? "?";

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    const parsed = settlementSchema.safeParse({
      from_id: transfer.from,
      to_id: transfer.to,
      amount: Number(toAsciiDigits(amount).trim() || Number.NaN),
      method,
      idem_key: idemKey.current,
    });
    setBad(!parsed.success);
    if (!parsed.success) return;
    busy.current = true;
    setPending(true);
    setFailure(null);
    try {
      await api("/room/settlements", { token, member: me, body: parsed.data });
      onDone();
    } catch (err) {
      setFailure(err instanceof ApiError && err.message ? err.message : t.netErr);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={`${uid}-title`} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <h2 id={`${uid}-title`}>{t.payTitle}</h2>
        <p className="lede">{t.payFromTo(nameOf(transfer.from), nameOf(transfer.to))}</p>
        <div className="field">
          <label htmlFor={`${uid}-amount`}>{t.amount}</label>
          <input
            id={`${uid}-amount`}
            className="amount-input"
            inputMode="numeric"
            value={amount}
            aria-invalid={bad ? true : undefined}
            aria-describedby={bad ? `${uid}-err` : undefined}
            onChange={(e) => setAmount(e.target.value)}
          />
          {bad ? (
            <p className="field-error" id={`${uid}-err`}>
              {t.errAmount}
            </p>
          ) : null}
        </div>
        <fieldset className="field">
          <legend>{t.method}</legend>
          <div className="checks">
            {(["bkash", "cash"] as const).map((m) => (
              <label key={m} className="check">
                <input
                  type="radio"
                  name={`${uid}-method`}
                  checked={method === m}
                  onChange={() => setMethod(m)}
                />
                {t[m]}
              </label>
            ))}
          </div>
        </fieldset>
        {failure ? (
          <p className="notice notice-error" role="alert">
            {failure}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? t.saving : t.recordPay}
          </button>
          <button type="button" className="btn" onClick={() => ref.current?.close()}>
            {t.cancel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
