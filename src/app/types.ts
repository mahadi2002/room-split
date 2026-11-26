// Shapes returned by the API (functions/_lib/*).
export type Member = { id: number; name: string };

export type ExpenseRow = {
  id: number;
  payer_id: number;
  amount: number;
  note: string;
  spent_on: string;
  version: number;
  created_at: string;
  share_ids: number[];
};

export type SettlementRow = {
  id: number;
  from_id: number;
  to_id: number;
  amount: number;
  method: "bkash" | "cash";
  created_at: string;
};

export type Transfer = { from: number; to: number; amount: number };

export type RoomState = {
  room: { name: string; created_at: string };
  members: Member[];
  expenses: ExpenseRow[];
  settlements: SettlementRow[];
  balances: Record<string, number>;
  transfers: Transfer[];
};

export type LogEntry = {
  id: number;
  actor_name: string;
  action: string;
  before_json: string | null;
  after_json: string | null;
  at: string;
};
