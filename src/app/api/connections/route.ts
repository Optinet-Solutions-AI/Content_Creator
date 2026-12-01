import { connections } from "@/lib/connections";
import { route } from "@/lib/http";

export const GET = route(async ({ owner }) => ({ ...connections(), userId: owner }));
