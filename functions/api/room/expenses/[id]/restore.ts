import { restoreExpense } from "../../../../_lib/expenses";
import { route } from "../../../../_lib/route";

export const onRequestPost = route(restoreExpense);
