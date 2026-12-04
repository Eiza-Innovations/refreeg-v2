/**
 * PM2 Ecosystem Configuration for Refreeg v2 — ALB + Auto Scaling Group setup
 *
 * Used by the scaled pipeline only (.github/workflows/deploy-scaled.yml,
 * scripts/remote-deploy-scaled.sh, scripts/bootstrap-instance.sh). Identical
 * to ecosystem.config.js except for the app directory (/opt/refreeg instead
 * of /mnt/data/refreeg, matching the ASG base AMI's disk layout — see
 * infra/packer/base-ami.pkr.hcl).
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

const secrets = loadSecrets("/opt/refreeg/shared/secrets.env");

module.exports = {
  apps: [
    {
      name: "frontend",

      script: "server.js",
      cwd: "/opt/refreeg/current",
      env: {
        ...secrets,
        NODE_ENV: "production",
        PORT: 3000,

        HOSTNAME: "0.0.0.0",

        CAUSE_IMAGE_CACHE_DIR: "/opt/refreeg/shared/image-cache",
      },

      max_memory_restart: "1400M",
      node_args: "--max-old-space-size=640",
      instances: 1,
      exec_mode: "fork",

      out_file: "/opt/refreeg/shared/logs/frontend.out.log",
      error_file: "/opt/refreeg/shared/logs/frontend.err.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",

      autorestart: true,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: "10s",
    },

    {
      name: "api",
      script: "server.js",
      cwd: "/opt/refreeg/current",
      env: {
        ...secrets,
        NODE_ENV: "production",
        PORT: 4000,

        HOSTNAME: "0.0.0.0",
        CAUSE_IMAGE_CACHE_DIR: "/opt/refreeg/shared/image-cache",
      },

      max_memory_restart: "1400M",
      node_args: "--max-old-space-size=640",
      instances: 1,
      exec_mode: "fork",

      out_file: "/opt/refreeg/shared/logs/api.out.log",
      error_file: "/opt/refreeg/shared/logs/api.err.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",

      autorestart: true,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: "10s",
    },
  ],
};
