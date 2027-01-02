# Staging

`staging.refreeg.com` deploys on every push to `dev` (`.github/workflows/deploy-staging.yml`).
It has its own server and database and uses test keys.

## Server

Ubuntu 24.04 x86_64 VPS, deployed to as `root` over an SSH key. Installed once:
Node 22, PM2 (`pm2 startup`), nginx, certbot and Postgres 16 (localhost only).

- App directory: `/mnt/data/refreeg`
- Database URL: `/root/staging-db-url`
- nginx: `nginx/staging.conf` copied to `/etc/nginx/conf.d/`
- HTTPS: `certbot --nginx -d staging.refreeg.com`, once DNS points at the server

## GitHub secrets

Add these to the `staging` environment. The live server's values are in
`/mnt/data/refreeg/shared/secrets.env`; do not copy them for anything listed here.

Required, or the deploy stops:

- `STAGING_EC2_HOST`, `STAGING_EC2_SSH_KEY`
- `STAGING_DATABASE_URL`
- `STAGING_AUTH_SECRET`

Generate new: `STAGING_NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `STAGING_CRON_SECRET`,
`STAGING_INTERNAL_API_KEY`, `STAGING_UNSUBSCRIBE_SECRET`,
`STAGING_VAPID_PUBLIC_KEY`, `STAGING_VAPID_PRIVATE_KEY`, `STAGING_VAPID_SUBJECT`.

Each feature stays unconfigured until its secrets are set:

| Feature                  | Secrets (all prefixed `STAGING_`)                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Uploads                  | `AWS_S3_BUCKET`, `AWS_CLOUDFRONT_DOMAIN`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`                                                      |
| Paystack (test mode)     | `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`, `NEXT_PUBLIC_PAYSTACK_PLAN_ID_MONTHLY`, `NEXT_PUBLIC_PAYSTACK_PLAN_ID_WEEKLY`     |
| Flutterwave (test mode)  | `FLUTTERWAVE_PUBLIC_KEY`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH`                                                              |
| Breet (sandbox)          | `BREET_APP_ID`, `BREET_APP_SECRET`, `BREET_WEBHOOK_SECRET`                                                                                  |
| Didit                    | `DIDIT_CLIENT_ID`, `DIDIT_CLIENT_SECRET`, `DIDIT_WORKFLOW_ID`, `DIDIT_WEBHOOK_SECRET`                                                       |
| Email (use a test inbox) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`                                                                        |
| Newsletter               | `CONVERTKIT_API_KEY`, `CONVERTKIT_API_SECRET`, `CONVERTKIT_FORM_ID`                                                                         |
| Other                    | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DEEPSEEK_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_KEY`, `REFREEG_ALERT_URL`, `REFREEG_REPORTER_KEY` |

Fees, AWS region and Sentry settings are read from the live repository secrets.

## Provider settings

Point test-mode webhooks and OAuth redirect URLs at `https://staging.refreeg.com`.
The S3 bucket needs a CORS rule for that origin if direct upload is on.

## Not covered

- Scheduled `/api/cron/*` jobs: nothing calls them on staging unless you set that up.
- Logo and footer links inside email templates still point to `www.refreeg.com`.
