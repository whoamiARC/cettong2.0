import { runtimeEnv } from "@/lib/runtime";

const beijingToday = "date('now', '+8 hours')";

export type SpeakingCreditBalance = {
  freeRemaining: number;
  savedRemaining: number;
};

function creditsDb() {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("Speaking credits database unavailable");
  return db;
}

export async function getSpeakingCredits(userId: string) {
  const row = await creditsDb().prepare(`
    SELECT remaining AS savedRemaining,
      CASE WHEN COALESCE(last_free_date, '') < ${beijingToday} THEN 1 ELSE 0 END AS freeRemaining
    FROM speaking_credit_balances WHERE user_id = ?
  `).bind(userId).first<SpeakingCreditBalance>();
  return row ?? { freeRemaining: 1, savedRemaining: 0 };
}

export async function spendSpeakingCredit(userId: string) {
  return creditsDb().prepare(`
    INSERT INTO speaking_credit_balances (user_id, remaining, last_free_date)
    VALUES (?, 0, ${beijingToday})
    ON CONFLICT(user_id) DO UPDATE SET
      remaining = CASE WHEN COALESCE(last_free_date, '') < excluded.last_free_date THEN remaining ELSE remaining - 1 END,
      last_free_date = MAX(COALESCE(last_free_date, ''), excluded.last_free_date)
    WHERE COALESCE(last_free_date, '') < excluded.last_free_date OR remaining > 0
    RETURNING 0 AS freeRemaining, remaining AS savedRemaining
  `).bind(userId).first<SpeakingCreditBalance>();
}
