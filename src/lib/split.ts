// Money math for Room Split. All amounts are whole taka (positive integers).
// Balance convention: positive = others owe this member; negative = this member owes.

export type Expense = { payerId: number; amount: number; shareIds: number[] };
export type Settlement = { fromId: number; toId: number; amount: number };
export type Transfer = { from: number; to: number; amount: number };

function assertAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new RangeError(`amount must be a positive whole number, got ${amount}`);
  }
}

/** Equal split; the remainder goes ৳1 at a time to the lowest member ids, so shares sum to amount. */
export function shares(amount: number, memberIds: number[]): Map<number, number> {
  assertAmount(amount);
  if (memberIds.length === 0) throw new RangeError("at least one member must share");
  const ids = [...memberIds].sort((a, b) => a - b);
  if (new Set(ids).size !== ids.length) throw new RangeError("member ids must be unique");
  const base = Math.floor(amount / ids.length);
  const extra = amount % ids.length;
  return new Map(ids.map((id, i) => [id, base + (i < extra ? 1 : 0)]));
}

export function balances(
  memberIds: number[],
  expenses: Expense[],
  settlements: Settlement[],
): Map<number, number> {
  const b = new Map(memberIds.map((id) => [id, 0]));
  const add = (id: number, v: number) => b.set(id, (b.get(id) ?? 0) + v);
  for (const e of expenses) {
    add(e.payerId, e.amount);
    for (const [id, share] of shares(e.amount, e.shareIds)) add(id, -share);
  }
  for (const s of settlements) {
    assertAmount(s.amount);
    add(s.fromId, s.amount);
    add(s.toId, -s.amount);
  }
  return b;
}

/** Greedy: the largest debtor pays the largest creditor until all are even (at most n-1 transfers). */
export function settleUp(balance: Map<number, number>): Transfer[] {
  const total = [...balance.values()].reduce((a, v) => a + v, 0);
  if (total !== 0) throw new RangeError(`balances must total 0, got ${total}`);
  const byLargest = (a: [number, number], b: [number, number]) => b[1] - a[1] || a[0] - b[0];
  const creditors = [...balance].filter(([, v]) => v > 0).sort(byLargest);
  const debtors = [...balance]
    .filter(([, v]) => v < 0)
    .map(([id, v]): [number, number] => [id, -v])
    .sort(byLargest);
  const out: Transfer[] = [];
  let c = 0;
  let d = 0;
  while (c < creditors.length && d < debtors.length) {
    const cred = creditors[c]!;
    const debt = debtors[d]!;
    const amount = Math.min(cred[1], debt[1]);
    out.push({ from: debt[0], to: cred[0], amount });
    cred[1] -= amount;
    debt[1] -= amount;
    if (cred[1] === 0) c++;
    if (debt[1] === 0) d++;
  }
  return out;
}
