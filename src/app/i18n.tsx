import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { saveLang, savedLang, type Lang } from "./storage";

const en = {
  appName: "Room Split",
  tagline: "Split shared costs with your roommates.",
  switchLang: "বাংলা",
  createTitle: "Start a room",
  roomName: "Room name",
  roomNamePh: "Room 4B",
  members: "Who lives here",
  person: (n: number) => `Person ${n}`,
  addPerson: "Add a person",
  remove: (name: string) => `Remove ${name || "this person"}`,
  createBtn: "Create room",
  creating: "Creating…",
  errRoomName: "Give the room a name (up to 40 letters).",
  errMembers: "Add 2 to 8 people, each name up to 30 letters.",
  errDuplicate: (name: string) => `“${name}” is written twice. Give each person a different name.`,
  privacy:
    "Anyone with the room link can see and change this room. There are no accounts, ads or tracking. Everything is stored only on the server that runs this app.",
  shareTitle: "Share this link with your roommates",
  shareHint: "This link is the key to the room. Send it only to the people who live there.",
  linkLabel: "Room link",
  copyLink: "Copy link",
  copied: "Copied",
  copyFailed: "Couldn't copy. Select the link and copy it yourself.",
  openRoom: "Open the room",
  whoTitle: "Who are you on this phone?",
  whoHint: "Changes you make are saved under this name.",
  iam: (name: string) => `I am ${name}`,
  switchMe: "Switch",
  loading: "Opening the room…",
  badLink: "This room link doesn't work. Check that you copied all of it, or start a new room.",
  newRoom: "Start a new room",
  netErr: "Couldn't reach the server. Check the connection and try again.",
  retry: "Try again",
  navBalances: "Balances",
  navAdd: "Add expense",
  navHistory: "History",
  balancesTitle: "Who owes what",
  you: "you",
  getsBack: "gets back",
  owes: "owes",
  even: "settled",
  settleTitle: "Settle up",
  pays: (from: string, to: string) => `${from} pays ${to}`,
  markPaid: "Mark paid",
  allSettled: "Everyone is settled up.",
  noExpenses: "No expenses yet.",
  addFirst: "Add the first one",
  addTitle: "Add an expense",
  editTitle: "Edit expense",
  amount: "Amount (৳)",
  note: "What for",
  notePh: "Rice, eggs, gas bill",
  paidBy: "Paid by",
  date: "Date",
  shares: "Shared by",
  save: "Save expense",
  saveEdit: "Save changes",
  saving: "Saving…",
  cancel: "Cancel",
  errAmount: "Enter a whole amount from ৳1 to ৳100,000.",
  errShares: "Pick at least one person to share it.",
  errNote: "Keep it under 200 letters.",
  errDate: "Pick a date.",
  conflict: "Someone else changed this expense. Reload to see their change, then edit again.",
  reload: "Reload",
  payTitle: "Record a payment",
  payFromTo: (from: string, to: string) => `${from} pays ${to}`,
  method: "Paid with",
  bkash: "bKash",
  cash: "Cash",
  recordPay: "Record payment",
  expensesTitle: "Expenses",
  paymentsTitle: "Payments",
  paidFor: (payer: string) => `${payer} paid`,
  splitWays: (n: number) => (n === 1 ? "for 1 person" : `split ${n} ways`),
  noNote: "Expense",
  edit: "Edit",
  delete: "Delete",
  deleted: "Expense deleted.",
  undo: "Undo",
  restore: "Restore",
  restored: "Restored.",
  paidTo: (from: string, to: string) => `${from} paid ${to}`,
  changeLog: "Change log",
  loadOlder: "Show older changes",
  nothingYet: "Nothing here yet.",
  couldntLoad: "Couldn't load the changes.",
  action: {
    "expense.add": "added",
    "expense.edit": "edited",
    "expense.delete": "deleted",
    "expense.restore": "restored",
    "settlement.add": "recorded a payment",
  } as Record<string, string>,
};

export type Strings = typeof en;

const bn: Strings = {
  appName: "রুম স্প্লিট",
  tagline: "রুমমেটদের সাথে খরচ ভাগ করুন।",
  switchLang: "English",
  createTitle: "নতুন রুম খুলুন",
  roomName: "রুমের নাম",
  roomNamePh: "রুম ৪বি",
  members: "কারা থাকেন",
  person: (n) => `সদস্য ${n.toLocaleString("bn-BD")}`,
  addPerson: "আরেকজন যোগ করুন",
  remove: (name) => `${name || "এই সদস্য"} বাদ দিন`,
  createBtn: "রুম খুলুন",
  creating: "খোলা হচ্ছে…",
  errRoomName: "রুমের একটা নাম দিন (৪০ অক্ষরের মধ্যে)।",
  errMembers: "২ থেকে ৮ জন যোগ করুন, প্রতিটি নাম ৩০ অক্ষরের মধ্যে।",
  errDuplicate: (name) => `“${name}” দুইবার লেখা হয়েছে। প্রত্যেকের নাম আলাদা দিন।`,
  privacy:
    "রুমের লিংক যার কাছে আছে, সে-ই রুমটি দেখতে ও বদলাতে পারবে। কোনো অ্যাকাউন্ট, বিজ্ঞাপন বা ট্র্যাকিং নেই। সব তথ্য শুধু এই অ্যাপ চালানো সার্ভারেই থাকে।",
  shareTitle: "লিংকটি রুমমেটদের পাঠান",
  shareHint: "এই লিংকই রুমের চাবি। শুধু রুমমেটদের পাঠান।",
  linkLabel: "রুমের লিংক",
  copyLink: "লিংক কপি করুন",
  copied: "কপি হয়েছে",
  copyFailed: "কপি হয়নি। লিংকটি সিলেক্ট করে নিজে কপি করুন।",
  openRoom: "রুমে যান",
  whoTitle: "এই ফোনে আপনি কে?",
  whoHint: "আপনার করা পরিবর্তন এই নামে লেখা থাকবে।",
  iam: (name) => `আমি ${name}`,
  switchMe: "বদলান",
  loading: "রুম খোলা হচ্ছে…",
  badLink: "এই রুমের লিংক কাজ করছে না। পুরো লিংক কপি হয়েছে কিনা দেখুন, অথবা নতুন রুম খুলুন।",
  newRoom: "নতুন রুম খুলুন",
  netErr: "সার্ভারে পৌঁছানো যায়নি। সংযোগ দেখে আবার চেষ্টা করুন।",
  retry: "আবার চেষ্টা করুন",
  navBalances: "হিসাব",
  navAdd: "খরচ যোগ",
  navHistory: "ইতিহাস",
  balancesTitle: "কার কত বাকি",
  you: "আপনি",
  getsBack: "পাবেন",
  owes: "দেবেন",
  even: "মিটে গেছে",
  settleTitle: "হিসাব মেটান",
  pays: (from, to) => `${from} দেবেন ${to}-কে`,
  markPaid: "পরিশোধ হয়েছে",
  allSettled: "সবার হিসাব মিটে গেছে।",
  noExpenses: "এখনো কোনো খরচ নেই।",
  addFirst: "প্রথমটি যোগ করুন",
  addTitle: "খরচ যোগ করুন",
  editTitle: "খরচ বদলান",
  amount: "টাকার পরিমাণ (৳)",
  note: "কী বাবদ",
  notePh: "চাল, ডিম, গ্যাস বিল",
  paidBy: "কে দিয়েছেন",
  date: "তারিখ",
  shares: "কারা ভাগ করবেন",
  save: "খরচ সেভ করুন",
  saveEdit: "পরিবর্তন সেভ করুন",
  saving: "সেভ হচ্ছে…",
  cancel: "বাতিল",
  errAmount: "৳১ থেকে ৳১,০০,০০০ এর মধ্যে পূর্ণ টাকা লিখুন।",
  errShares: "অন্তত একজনকে বেছে নিন।",
  errNote: "২০০ অক্ষরের মধ্যে লিখুন।",
  errDate: "একটি তারিখ বেছে নিন।",
  conflict: "অন্য কেউ এই খরচ বদলেছেন। রিলোড করে দেখুন, তারপর আবার বদলান।",
  reload: "রিলোড",
  payTitle: "পরিশোধ লিখে রাখুন",
  payFromTo: (from, to) => `${from} দেবেন ${to}-কে`,
  method: "কীভাবে দিয়েছেন",
  bkash: "বিকাশ",
  cash: "নগদ",
  recordPay: "পরিশোধ সেভ করুন",
  expensesTitle: "খরচ",
  paymentsTitle: "পরিশোধ",
  paidFor: (payer) => `${payer} দিয়েছেন`,
  splitWays: (n) => (n === 1 ? "১ জনের জন্য" : `${n.toLocaleString("bn-BD")} জনে ভাগ`),
  noNote: "খরচ",
  edit: "বদলান",
  delete: "মুছুন",
  deleted: "খরচ মুছে ফেলা হয়েছে।",
  undo: "ফিরিয়ে আনুন",
  restore: "ফিরিয়ে আনুন",
  restored: "ফিরিয়ে আনা হয়েছে।",
  paidTo: (from, to) => `${from} দিয়েছেন ${to}-কে`,
  changeLog: "পরিবর্তনের খাতা",
  loadOlder: "আগের পরিবর্তন দেখুন",
  nothingYet: "এখনো কিছু নেই।",
  couldntLoad: "পরিবর্তনগুলো লোড হয়নি।",
  action: {
    "expense.add": "খরচ যোগ করেছেন",
    "expense.edit": "খরচ বদলেছেন",
    "expense.delete": "খরচ মুছেছেন",
    "expense.restore": "খরচ ফিরিয়ে এনেছেন",
    "settlement.add": "পরিশোধ লিখেছেন",
  },
};

type Ctx = {
  lang: Lang;
  t: Strings;
  /** ৳ amount; `signed` adds + for positive and a real minus sign for negative. */
  money: (n: number, signed?: boolean) => string;
  /** "2026-11-26" or an ISO/SQLite timestamp → short local date. */
  day: (value: string) => string;
  setLang: (lang: Lang) => void;
};

function make(lang: Lang, setLang: (l: Lang) => void): Ctx {
  const locale = lang === "bn" ? "bn-BD" : "en-IN";
  const num = new Intl.NumberFormat(locale);
  const dates = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  return {
    lang,
    t: lang === "bn" ? bn : en,
    money: (n, signed) => {
      const sign = n < 0 ? "−" : signed && n > 0 ? "+" : "";
      return `${sign}৳${num.format(Math.abs(n))}`;
    },
    day: (value) => {
      // Full timestamps are UTC: show them in local time (Dhaka is UTC+6).
      if (value.length > 10) {
        const at = new Date(value);
        return Number.isNaN(at.getTime()) ? value : dates.format(at);
      }
      const [y, m, d] = value.split("-").map(Number);
      if (!y || !m || !d) return value;
      return dates.format(new Date(y, m - 1, d));
    },
    setLang,
  };
}

const I18n = createContext<Ctx>(make("en", () => {}));

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => savedLang() ?? "en");
  const value = useMemo(
    () =>
      make(lang, (l) => {
        saveLang(l);
        setLang(l);
      }),
    [lang],
  );
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useI18n = () => useContext(I18n);

/** Accept Bangla digits typed on a Bangla keyboard. */
export const toAsciiDigits = (s: string) =>
  s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
