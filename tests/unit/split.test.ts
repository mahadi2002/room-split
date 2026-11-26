import { describe, expect, it } from "vitest";
import { balances, settleUp, shares, type Expense, type Settlement } from "../../src/lib/split";

// Small deterministic generator so property checks are repeatable.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const sum = (m: Map<number, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe("shares", () => {
  it("shares 100 across 3 as 34/33/33", () => {
    expect(Object.fromEntries(shares(100, [1, 2, 3]))).toEqual({ 1: 34, 2: 33, 3: 33 });
  });

  it("gives the extra taka to the lowest ids whatever the input order", () => {
    expect(Object.fromEntries(shares(100, [3, 1, 2]))).toEqual({ 1: 34, 2: 33, 3: 33 });
  });

  it("always adds up to the amount", () => {
    for (let amount = 1; amount <= 500; amount++) {
      for (let n = 1; n <= 8; n++) {
        const ids = Array.from({ length: n }, (_, i) => i + 1);
        expect(sum(shares(amount, ids))).toBe(amount);
      }
    }
  });

  it.each([0, -5, 12.5, Number.NaN])("rejects amount %s", (amount) => {
    expect(() => shares(amount, [1, 2])).toThrow(RangeError);
  });

  it("rejects an empty or duplicated member list", () => {
    expect(() => shares(100, [])).toThrow(RangeError);
    expect(() => shares(100, [1, 1])).toThrow(RangeError);
  });
});

describe("balances", () => {
  const members = [1, 2, 3, 4];

  it("credits the payer and debits each sharer", () => {
    const b = balances(members, [{ payerId: 1, amount: 400, shareIds: members }], []);
    expect(Object.fromEntries(b)).toEqual({ 1: 300, 2: -100, 3: -100, 4: -100 });
  });

  it("moves both balances when a payment is recorded", () => {
    const e: Expense[] = [{ payerId: 1, amount: 400, shareIds: members }];
    const s: Settlement[] = [{ fromId: 2, toId: 1, amount: 100 }];
    expect(Object.fromEntries(balances(members, e, s))).toEqual({ 1: 200, 2: 0, 3: -100, 4: -100 });
  });

  it("only charges the people who shared", () => {
    const b = balances(members, [{ payerId: 2, amount: 90, shareIds: [1, 2, 3] }], []);
    expect(Object.fromEntries(b)).toEqual({ 1: -30, 2: 60, 3: -30, 4: 0 });
  });

  it("always totals zero", () => {
    const r = rng(42);
    for (let round = 0; round < 200; round++) {
      const expenses: Expense[] = Array.from({ length: 1 + Math.floor(r() * 12) }, () => {
        const shareIds = members.filter(() => r() < 0.7);
        return {
          payerId: members[Math.floor(r() * 4)]!,
          amount: 1 + Math.floor(r() * 5000),
          shareIds: shareIds.length ? shareIds : [1],
        };
      });
      expect(sum(balances(members, expenses, []))).toBe(0);
    }
  });
});

describe("settleUp", () => {
  it("returns nothing when everyone is even", () => {
    expect(
      settleUp(
        new Map([
          [1, 0],
          [2, 0],
        ]),
      ),
    ).toEqual([]);
  });

  it("pays the one creditor from each debtor", () => {
    const t = settleUp(
      new Map([
        [1, 300],
        [2, -100],
        [3, -100],
        [4, -100],
      ]),
    );
    expect(t).toEqual([
      { from: 2, to: 1, amount: 100 },
      { from: 3, to: 1, amount: 100 },
      { from: 4, to: 1, amount: 100 },
    ]);
  });

  it("clears every balance in at most n-1 transfers", () => {
    const r = rng(7);
    for (let round = 0; round < 300; round++) {
      const n = 2 + Math.floor(r() * 7);
      const vals = Array.from({ length: n - 1 }, () => Math.floor(r() * 2001) - 1000);
      vals.push(-vals.reduce((a, b) => a + b, 0));
      const b = new Map(vals.map((v, i) => [i + 1, v]));
      const t = settleUp(b);
      expect(t.length).toBeLessThanOrEqual(n - 1);
      const after = new Map(b);
      for (const { from, to, amount } of t) {
        expect(amount).toBeGreaterThan(0);
        after.set(from, after.get(from)! + amount);
        after.set(to, after.get(to)! - amount);
      }
      expect([...after.values()].every((v) => v === 0)).toBe(true);
    }
  });

  it("rejects balances that do not total zero", () => {
    expect(() =>
      settleUp(
        new Map([
          [1, 10],
          [2, -5],
        ]),
      ),
    ).toThrow(RangeError);
  });
});
