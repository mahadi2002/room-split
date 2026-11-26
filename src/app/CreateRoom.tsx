import { useId, useRef, useState, type FormEvent } from "react";
import { createRoomSchema } from "../lib/schema";
import { api, ApiError } from "./api";
import { useI18n } from "./i18n";
import { Title } from "./Title";

type Errors = { name?: true; members?: string };

export function CreateRoom() {
  const { t } = useI18n();
  const uid = useId();
  const [name, setName] = useState("");
  const [people, setPeople] = useState(["", "", "", ""]);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const busy = useRef(false);

  if (token) return <ShareLink token={token} />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    const members = people.map((p) => p.trim()).filter(Boolean);
    const found: Errors = {};
    const seen = new Set<string>();
    for (const m of members) {
      if (seen.has(m.toLowerCase())) found.members = t.errDuplicate(m);
      seen.add(m.toLowerCase());
    }
    const parsed = createRoomSchema.safeParse({ name, members });
    if (!parsed.success)
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "name") found.name = true;
        if (issue.path[0] === "members") found.members ??= t.errMembers;
      }
    setErrors(found);
    if (found.name || found.members || !parsed.success) return;
    busy.current = true;
    setPending(true);
    setFailure(null);
    try {
      const res = await api<{ token: string }>("/rooms", { body: parsed.data });
      setToken(res.data.token);
    } catch (err) {
      setFailure(err instanceof ApiError && err.message ? err.message : t.netErr);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const setPerson = (i: number, v: string) =>
    setPeople((ps) => ps.map((p, j) => (j === i ? v : p)));

  return (
    <form className="form" onSubmit={submit} noValidate>
      <h1>{t.createTitle}</h1>
      <p className="lede">{t.tagline}</p>

      <div className="field">
        <label htmlFor={`${uid}-name`}>{t.roomName}</label>
        <input
          id={`${uid}-name`}
          value={name}
          maxLength={40}
          placeholder={t.roomNamePh}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${uid}-name-err` : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {errors.name ? (
          <p className="field-error" id={`${uid}-name-err`}>
            {t.errRoomName}
          </p>
        ) : null}
      </div>

      <fieldset
        className="field"
        aria-describedby={errors.members ? `${uid}-members-err` : undefined}
      >
        <legend>{t.members}</legend>
        <ol className="people">
          {people.map((p, i) => (
            <li key={i} className="person">
              <label className="sr-only" htmlFor={`${uid}-p${i}`}>
                {t.person(i + 1)}
              </label>
              <input
                id={`${uid}-p${i}`}
                value={p}
                maxLength={30}
                placeholder={t.person(i + 1)}
                onChange={(e) => setPerson(i, e.target.value)}
              />
              {people.length > 2 ? (
                <button
                  type="button"
                  className="btn btn-quiet"
                  aria-label={t.remove(p.trim())}
                  onClick={() => setPeople((ps) => ps.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ol>
        {people.length < 8 ? (
          <button type="button" className="btn" onClick={() => setPeople((ps) => [...ps, ""])}>
            {t.addPerson}
          </button>
        ) : null}
        {errors.members ? (
          <p className="field-error" id={`${uid}-members-err`}>
            {errors.members}
          </p>
        ) : null}
      </fieldset>

      {failure ? (
        <p className="notice notice-error" role="alert">
          {failure}
        </p>
      ) : null}
      <div className="actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? t.creating : t.createBtn}
        </button>
      </div>
      <p className="privacy">{t.privacy}</p>
    </form>
  );
}

function ShareLink({ token }: { token: string }) {
  const { t } = useI18n();
  const uid = useId();
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  const link = `${location.origin}/#${token}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy("done");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <section className="form">
      <Title level={1}>{t.shareTitle}</Title>
      <p className="lede">{t.shareHint}</p>
      <div className="field">
        <label htmlFor={`${uid}-link`}>{t.linkLabel}</label>
        <input
          id={`${uid}-link`}
          className="link-input"
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
        />
      </div>
      {copy === "failed" ? <p className="notice notice-error">{t.copyFailed}</p> : null}
      <div className="actions">
        <button type="button" className="btn" onClick={copyLink}>
          {copy === "done" ? t.copied : t.copyLink}
        </button>
        <a className="btn btn-primary" href={`#${token}`}>
          {t.openRoom}
        </a>
      </div>
    </section>
  );
}
