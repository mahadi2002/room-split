import { route } from "../_lib/route";
import { createRoom } from "../_lib/rooms";

export const onRequestPost = route(createRoom);
