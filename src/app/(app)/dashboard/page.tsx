import { DashboardScreen } from "@/features/dashboard/dashboard-screen";

import { shellUser } from "@/server/auth/shell-data";
import { getProfileTimeZone } from "@/server/services/profile-service";
import { getDashboard } from "@/server/services/dashboard-service";
import { getDateInTimeZone, getMondayWeekStart } from "@/lib/utils/dates";
import { addDays, format, parseISO } from "date-fns";

/** Purpose: Render the first dashboard without a browser fetch waterfall.
 * Inputs: Current request session. Output: Dashboard seeded for the viewer's week.
 * Side effects: Reads the same aggregates as the dashboard API.
 * Failure behavior: Leave authorization to the protected layout and retry unavailable data through the client query.
 */
export default async function DashboardPage() {
  const initial = await loadDashboard().catch(() => undefined);
  return <DashboardScreen initial={initial} />;
}

async function loadDashboard() {
  const user = await shellUser();
  const timeZone = await getProfileTimeZone(user.id);
  const from = getMondayWeekStart(parseISO(getDateInTimeZone(new Date(), timeZone)));
  const to = format(addDays(parseISO(from), 6), "yyyy-MM-dd");
  const data = await getDashboard(user.id, from, to, undefined, timeZone);
  if ("today" in data) return { from, data };
}
