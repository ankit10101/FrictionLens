import { DashboardShell } from "@/components/DashboardShell";
import { getActiveJobsMap } from "@/lib/runner";
import { listRuns } from "@/lib/runs";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const activeJobs = getActiveJobsMap();
  const runs = listRuns(activeJobs);

  return <DashboardShell initialRuns={runs} initialDetail={null} />;
}
