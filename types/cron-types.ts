export type CronPollerOptions = {
  /** Log prefix, and what keeps one process to one timer per job. */
  name: string;
  path: string;
  everyMs: number;
  offSwitch: string;
  /** Completes "CRON_SECRET is not set, so …  automatically". */
  what: string;
};
