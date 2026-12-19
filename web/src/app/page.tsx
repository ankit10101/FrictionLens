import { DashboardShell } from "@/components/audit/DashboardShell";
import { getActiveJobsMap, getJob } from "@/lib/runner";
import { assertSafeRunId, getRunDetail, listRuns } from "@/lib/runs";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  const activeJobs = getActiveJobsMap();
  const runs = listRuns(activeJobs);
  const { run } = await searchParams;

  let initialDetail = null;
  if (run) {
    try {
      const safeId = assertSafeRunId(run);
      initialDetail = getRunDetail(safeId, getJob(safeId));
    } catch {
      initialDetail = null;
    }
  }

  return <DashboardShell initialRuns={runs} initialDetail={initialDetail} />;
}
