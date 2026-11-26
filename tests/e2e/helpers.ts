import type { APIRequestContext, Page } from "@playwright/test";

export type Room = { token: string; ids: Record<string, number> };

/** Create a room through the API (faster than the form), open it and pick the first member. */
export async function openRoom(page: Page, names = ["Rafi", "Tanim", "Sakib", "Nayeem"]) {
  const res = await page.request.post("/api/rooms", {
    data: { name: "Test room", members: names },
  });
  const body = (await res.json()) as { token: string; members: { id: number; name: string }[] };
  const room: Room = {
    token: body.token,
    ids: Object.fromEntries(body.members.map((m) => [m.name, m.id])),
  };
  await page.goto(`/#${room.token}`);
  await page.getByRole("button", { name: names[0] }).click();
  return room;
}

let n = 0;
/** Add an expense through the API as the given member (default: the first). */
export async function addExpense(
  request: APIRequestContext,
  room: Room,
  amount: number,
  note: string,
  payer = Object.values(room.ids)[0] as number,
) {
  const res = await request.post("/api/room/expenses", {
    headers: { "x-room": room.token, "x-member": String(payer) },
    data: {
      payer_id: payer,
      amount,
      note,
      spent_on: "2026-11-26",
      share_ids: Object.values(room.ids),
      idem_key: `e2e-${Date.now()}-${n++}`,
    },
  });
  return (await res.json()) as { id: number; version: number };
}

export const headers = (room: Room, member: number) => ({
  "x-room": room.token,
  "x-member": String(member),
});
