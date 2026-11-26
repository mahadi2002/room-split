import { deleteExpense, editExpense } from "../../../_lib/expenses";
import { route } from "../../../_lib/route";

export const onRequestPatch = route(editExpense);
export const onRequestDelete = route(deleteExpense);
