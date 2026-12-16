import { cache } from "react";
import { requireCurrentUser } from "./current-user";

/** Purpose: Verify the viewer once per server render. Inputs: Request cookies. Output: Identity. Side effects: Reads auth session. */
export const shellUser = cache(requireCurrentUser);
