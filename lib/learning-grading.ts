import { sql, type SQL } from "drizzle-orm";

// Judge by the question's mode, not the legacy NOT NULL correctness placeholder.
// This also excludes old subjective rows previously stored as correct.
export function gradingCounts(mode: SQL, correct: SQL) {
  return {
    correct: sql<number>`sum(case when ${mode} = 'choice' and ${correct} = 1 then 1 else 0 end)`,
    wrong: sql<number>`sum(case when ${mode} = 'choice' and ${correct} = 0 then 1 else 0 end)`,
    selfChecked: sql<number>`sum(case when ${mode} <> 'choice' then 1 else 0 end)`,
  };
}
