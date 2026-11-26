import { route } from "../../_lib/route";
import { addSettlement } from "../../_lib/settlements";

export const onRequestPost = route(addSettlement);
