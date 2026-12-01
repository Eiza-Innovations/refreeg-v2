# Email system (admin)

Admin page: `/dashboard/admin/notifications` (Compose, Triggers, History).

## Compose

An admin picks an audience, writes a title and message, optionally picks a page
for the button, and sends now or schedules. "Send test to me" mails the admin
only. Creating an announcement writes one `EmailAnnouncement` row.

- **Send now** starts straight away (`after()` in `createAnnouncement`).
- **Scheduled** rows are sent by a poller the server starts on boot
  (`lib/email/announcement-poller.ts`, started from `instrumentation.ts`). Once a
  minute it calls the app's own `POST /api/cron/send-announcements` over
  `127.0.0.1:$PORT`, so no outside scheduler is needed. It needs `CRON_SECRET`
  in production: without it the poller does not start and logs a warning.
  Set `ANNOUNCEMENT_POLLER=off` if something else already calls that route
  (for example EventBridge). Running several instances is safe, because a row
  is claimed with a conditional update and only one instance sends it.
- The sender works in batches of 100, five emails at a time, and saves its
  position after each batch. A run that dies is picked up again after 10
  minutes and continues; at most one batch can be sent twice.
- Only `scheduled` rows past their time, and `sending` rows stuck for 10
  minutes, are picked up. A conditional update claims a row, so two callers
  cannot send the same announcement.

## Environment variables

| Variable                      | Needed             | What it does                                                                                                                                                                                        |
| ----------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UNSUBSCRIBE_SECRET`          | Yes                | Signs the unsubscribe link in every announcement. Its own secret, so rotating `AUTH_SECRET` never breaks links in emails already sent. Without it, sends fail with "UNSUBSCRIBE_SECRET is not set". |
| `ANNOUNCEMENT_MAX_RECIPIENTS` | No (default 10000) | Largest audience one announcement may reach. Checked in the editor, on save, and again when a send starts.                                                                                          |
| `CRON_SECRET`                 | Yes in production  | Lets the poller call `/api/cron/send-announcements`.                                                                                                                                                |

Deploys write these from GitHub Secrets (`deploy.yml` writes `secrets.env`;
`deploy-scaled.yml` writes SSM parameters), so set all three as repository
secrets (Settings, Secrets and variables, Actions) rather than editing
`secrets.env` on a server, which the next deploy replaces. To change
`ANNOUNCEMENT_MAX_RECIPIENTS`, set the secret again and redeploy. If it is
missing, the workflows fall back to 10000.

## Audiences

An audience is a base group, narrowing filters, and exclusions (`AudienceSpec` in
`types/email-audience-types.ts`):

- **Base group**: All users, Campaign owners, Campaign owners (identity
  verified), Donors, Identity verified users, or Organisations
  (`lib/options/email-audience.options.ts`).
- **Filters** narrow it: location (text the profile or interest location
  contains), joined between two dates (Lagos calendar days), gave in the last N
  days, gave at least an amount or number of donations, has a live campaign,
  started or signed a petition, has or gave to a wishlist, and identity-check
  status.
- **Exclusions** leave out whole groups or specific email addresses.
- **Saved audiences** store a spec under a name (`EmailAudienceSegment`) so it can
  be reused; any admin or manager can load one, only admins save or delete.

People who are blocked, have no email, or unsubscribed are never included,
whatever the filters say.

The audience is evaluated in one SQL query (`lib/email/audience-sql.ts`, run by
`lib/email/audience.ts`), not by loading users into memory. Every value is a
bound parameter. Text filters match literally (a `%` or `_` typed by an admin is
not a wildcard). "Gave at least" filters group completed donations once, so they
cost a scan of completed donations; the other filters use the indexes on the
user columns. `EmailAnnouncement.audience` keeps the base group for lists and
older rows, and `audience_spec` holds the full spec.

## Triggers

`lib/options/email-trigger.options.ts` lists the events. Required events always
send. For the others, an admin switch is stored in `EmailTrigger` and checked by
`sendMail` (`lib/email/triggers.ts`) before any email built from that event's
templates goes out. Switches are cached for 30 seconds per server instance.
If the lookup fails the email is sent anyway.

To put a new email behind a switch, add its template name to the event's
`templates`.

## Limits

- SMTP is the existing nodemailer transport. A large announcement is bounded by
  the mail provider's sending limits.
- There is no unsubscribe link, no open tracking, and no push or SMS.
