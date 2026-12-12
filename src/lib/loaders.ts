import type { QueryClient } from "@tanstack/react-query";
import { sessionQuery } from "./data";

/** For route loaders under the sign-in gate: resolves the current workspace id before loading its data. */
export async function workspaceId(queryClient: QueryClient): Promise<string> {
  const session = await queryClient.ensureQueryData(sessionQuery);
  return session.workspace.id;
}
