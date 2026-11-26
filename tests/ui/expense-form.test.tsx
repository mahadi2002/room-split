import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExpenseForm } from "../../src/app/ExpenseForm";

const members = [
  { id: 1, name: "Rafi" },
  { id: 2, name: "Tanim" },
  { id: 3, name: "Sakib" },
];

function setup(fetchImpl: () => Promise<Response>) {
  const fetchMock = vi.fn(fetchImpl);
  vi.stubGlobal("fetch", fetchMock);
  const onDone = vi.fn();
  render(<ExpenseForm token="tok" me={2} members={members} onDone={onDone} />);
  return { fetchMock, onDone, user: userEvent.setup() };
}

const ok = () => Promise.resolve(new Response(JSON.stringify({ id: 9 }), { status: 201 }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("add expense form", () => {
  it.each(["0", "-5", "100001", "12.5", "abc", ""])(
    "shows an error and sends nothing for amount %j",
    async (bad) => {
      const { fetchMock, user } = setup(ok);
      if (bad) await user.type(screen.getByLabelText("Amount (৳)"), bad);
      await user.click(screen.getByRole("button", { name: "Save expense" }));
      expect(screen.getByText("Enter a whole amount from ৳1 to ৳100,000.")).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("keeps what was typed when validation fails", async () => {
    const { user } = setup(ok);
    await user.type(screen.getByLabelText("What for"), "Eggs");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect((screen.getByLabelText("What for") as HTMLInputElement).value).toBe("Eggs");
  });

  it("double tap sends one request, and Save is disabled while pending", async () => {
    let release: (r: Response) => void = () => {};
    const { fetchMock, user } = setup(
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    await user.type(screen.getByLabelText("Amount (৳)"), "450");
    const save = screen.getByRole("button", { name: "Save expense" });
    await user.dblClick(save);
    await user.click(save);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const pending = screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement;
    expect(pending.disabled).toBe(true);
    release(new Response(JSON.stringify({ id: 1 }), { status: 201 }));
  });

  it("defaults to payer = me and shares = everyone, with an idempotency key", async () => {
    const { fetchMock, onDone, user } = setup(ok);
    await user.type(screen.getByLabelText("Amount (৳)"), "৩০০");
    await user.type(screen.getByLabelText("What for"), "Rice");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/room/expenses");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-room"]).toBe("tok");
    expect(headers["x-member"]).toBe("2");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ payer_id: 2, amount: 300, note: "Rice", share_ids: [1, 2, 3] });
    expect(body.idem_key).toMatch(/^[0-9a-f]{32}$/);
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("refuses an empty share list", async () => {
    const { fetchMock, user } = setup(ok);
    await user.type(screen.getByLabelText("Amount (৳)"), "100");
    for (const m of members) await user.click(screen.getByLabelText(m.name));
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(screen.getByText("Pick at least one person to share it.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server's message when the save fails", async () => {
    const { user } = setup(() =>
      Promise.resolve(
        new Response(JSON.stringify({ code: "invalid", detail: "amount: too big" }), {
          status: 422,
        }),
      ),
    );
    await user.type(screen.getByLabelText("Amount (৳)"), "50");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(await screen.findByText("amount: too big")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save expense" })).toBeTruthy();
  });
});
