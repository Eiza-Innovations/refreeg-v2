/**
 * PM2 Ecosystem Configuration for Refreeg v2
 *
 * One process serves both hostnames — nginx proxies both www.refreeg.com
 * (marketing pages) and apps.refreeg.com (the app) to this same port.
 * middleware.ts's domain-split logic decides which routes are canonical on
 * which hostname (redirecting the browser, not routing to a different
 * backend) purely from the `Host` header, so a single Next.js process can
 * serve both without any cross-process split.
 *
 * This used to be two separate PM2 processes on two ports (frontend:3000,
 * apps:4000) — each held its own Prisma connection pool, and every deploy
 * had to kill and restart both at once. On this same small EC2 box that
 * also runs Postgres, that was enough contention to intermittently show up
 * as PrismaClientKnownRequestError/PrismaClientInitializationError in prod.
 * One process halves both the connection-pool count and the restart
 * contention.
 *
 * `max_memory_restart` caps the whole process: the 640 MB old-space heap plus
 * about 310 MB outside it. Keep it well above that sum on this 3.8 GB box.
 *
 * Docs: https://pm2.keymetrics.io/docs/usage/application-declaration/
 */

const fs = require("fs");

function loadSecrets(secretsPath) {
  if (!fs.existsSync(secretsPath)) return {};
  const env = {};
  for (const line of fs.readFileSync(secretsPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  return env;
}

const secrets = loadSecrets("/mnt/data/refreeg/shared/secrets.env");

module.exports = {
  apps: [
    {
      name: "refreeg",

      script: "server.js",
      cwd: "/mnt/data/refreeg/current",
      env: {
        ...secrets,
        NODE_ENV: "production",
        PORT: 3000,

        HOSTNAME: "0.0.0.0",
        // Limits memory held by glibc thread arenas
        MALLOC_ARENA_MAX: 2,
      },

      max_memory_restart: "1400M",

      node_args: "--max-old-space-size=640",
      instances: 1,
      exec_mode: "fork",

      out_file: "/mnt/data/refreeg/shared/logs/refreeg.out.log",
      error_file: "/mnt/data/refreeg/shared/logs/refreeg.err.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",

      autorestart: true,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: "10s",
    },
  ],
};
