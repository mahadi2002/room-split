import { useId, useRef, useState, type FormEvent } from "react";
import { expensePatchSchema, expenseSchema } from "../lib/schema";
import { api, ApiError, newKey } from "./api";
import { toAsciiDigits, useI18n, type Strings } from "./i18n";
import type { ExpenseRow, Member } from "./types";
import { Title } from "./Title";

type Props = {
  token: string;
  me: number;
  members: Member[];
  /** Present when editing an existing expense. */
  initial?: ExpenseRow;
  onDone: () => void;
  onCancel?: () => void;
  onReload?: () => void;
};

type Field = "amount" | "note" | "spent_on" | "share_ids";

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MESSAGE: Record<Field, keyof Strings> = {
  amount: "errAmount",
  note: "errNote",
  spent_on: "errDate",
  share_ids: "errShares",
};

export function ExpenseForm({ token, me, members, initial, onDone, onCancel, onReload }: Props) {
  const { t } = useI18n();
  const uid = useId();
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [payer, setPayer] = useState(initial?.payer_id ?? me);
  const [date, setDate] = useState(initial?.spent_on ?? today());
  const [shares, setShares] = useState<number[]>(initial?.share_ids ?? members.map((m) => m.id));
  const [errors, setErrors] = useState<Partial<Record<Field, true>>>({});
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  // A ref, not state: two taps in the same frame both see it at once.
  const busy = useRef(false);
  const idemKey = useRef(newKey());

  const toggle = (id: number) =>
    setShares((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id].sort((a, b) => a - b),
    );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    const cleaned = toAsciiDigits(amount).trim();
    const fields = {
      payer_id: payer,
      amount: cleaned === "" ? Number.NaN : Number(cleaned),
      note: note.trim(),
      spent_on: date,
      share_ids: shares,
    };
    const parsed = initial
      ? expensePatchSchema.safeParse({ ...fields, version: initial.version })
      : expenseSchema.safeParse({ ...fields, idem_key: idemKey.current });
    if (!parsed.success) {
      const found: Partial<Record<Field, true>> = {};
      for (const issue of parsed.error.issues) {
        const f = issue.path[0];
        if (f === "amount" || f === "note" || f === "spent_on" || f === "share_ids")
          found[f] = true;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    setFailure(null);
    busy.current = true;
    setPending(true);
    try {
      if (initial)
        await api(`/room/expenses/${initial.id}`, {
          token,
          member: me,
          method: "PATCH",
          body: parsed.data,
        });
      else await api("/room/expenses", { token, member: me, body: parsed.data });
      idemKey.current = newKey();
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setConflict(true);
      else setFailure(err instanceof ApiError && err.message ? err.message : t.netErr);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const err = (f: Field) =>
    errors[f] ? (
      <p className="field-error" id={`${uid}-${f}-err`}>
        {String(t[MESSAGE[f]])}
      </p>
    ) : null;
  const described = (f: Field) => (errors[f] ? `${uid}-${f}-err` : undefined);

  return (
    <form className="form" onSubmit={submit} noValidate>
      <Title>{initial ? t.editTitle : t.addTitle}</Title>

      <div className="field">
        <label htmlFor={`${uid}-amount`}>{t.amount}</label>
        <input
          id={`${uid}-amount`}
          className="amount-input"
          inputMode="numeric"
          autoComplete="off"
          value={amount}
          aria-invalid={errors.amount ? true : undefined}
          aria-describedby={described("amount")}
          onChange={(e) => setAmount(e.target.value)}
        />
        {err("amount")}
      </div>

      <div className="field">
        <label htmlFor={`${uid}-note`}>{t.note}</label>
        <input
          id={`${uid}-note`}
          value={note}
          maxLength={200}
          placeholder={t.notePh}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={described("note")}
          onChange={(e) => setNote(e.target.value)}
        />
        {err("note")}
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor={`${uid}-payer`}>{t.paidBy}</label>
          <select
            id={`${uid}-payer`}
            value={payer}
            onChange={(e) => setPayer(Number(e.target.value))}
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${uid}-date`}>{t.date}</label>
          <input
            id={`${uid}-date`}
            type="date"
            value={date}
            aria-invalid={errors.spent_on ? true : undefined}
            aria-describedby={described("spent_on")}
            onChange={(e) => setDate(e.target.value)}
          />
          {err("spent_on")}
        </div>
      </div>

      <fieldset className="field" aria-describedby={described("share_ids")}>
        <legend>{t.shares}</legend>
        <div className="checks">
          {members.map((m) => (
            <label key={m.id} className="check">
              <input
                type="checkbox"
                checked={shares.includes(m.id)}
                onChange={() => toggle(m.id)}
              />
              {m.name}
            </label>
          ))}
        </div>
        {err("share_ids")}
      </fieldset>

      {conflict ? (
        <div className="notice notice-error" role="alert">
          <p>{t.conflict}</p>
          {onReload ? (
            <button type="button" className="btn" onClick={onReload}>
              {t.reload}
            </button>
          ) : null}
        </div>
      ) : null}
      {failure ? (
        <p className="notice notice-error" role="alert">
          {failure}
        </p>
      ) : null}

      <div className="actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? t.saving : initial ? t.saveEdit : t.save}
        </button>
        {onCancel ? (
          <button type="button" className="btn" onClick={onCancel}>
            {t.cancel}
          </button>
        ) : null}
      </div>
    </form>
  );
}
