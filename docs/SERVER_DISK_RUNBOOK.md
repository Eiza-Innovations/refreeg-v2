# Server disk space runbook

For the single production EC2 instance. All commands run **on the server**.

Observed 4 Dec 2026: `/` is 11 GB with 771 MB free; `/mnt/data` is 71% used.

## Do not

- Do not run `docker system prune --volumes`, `docker volume prune` or delete
  anything under `/var/lib/docker` by hand. Production Postgres runs in the
  `refreeg_prod_db` container and its data may live there.
- Do not delete `~/.local` or `/root/.local/share` as a whole. Node or PM2 may
  be installed inside them.

## 1. Inspect (read-only)

```bash
df -h / /mnt/data
sudo du -xh --max-depth=3 /home/ec2-user/.local /home/ec2-user/.cursor-server /root/.local 2>/dev/null | sort -rh | head -40
sudo journalctl --disk-usage
```

Where the running tools live. Anything on these paths must stay:

```bash
for t in node npm pnpm pm2; do p=$(command -v $t) && echo "$t -> $(readlink -f $p)"; done
sudo bash -lc 'for t in node npm pnpm pm2; do p=$(command -v $t) && echo "root $t -> $(readlink -f $p)"; done'
ps -eo user,pid,lstart,cmd | grep -E 'node|PM2|cursor' | grep -v grep
sudo lsof 2>/dev/null | grep -E '\.local|\.cursor-server' | awk '{print $1, $3, $NF}' | sort -u | head -40
```

Docker, and leftover database dumps (`backup-db.sh` keeps its dump in `/tmp`
when the upload fails):

```bash
sudo docker system df -v
sudo docker inspect refreeg_prod_db --format '{{range .Mounts}}{{.Type}} {{.Source}} -> {{.Destination}}{{println}}{{end}}'
ls -lh /tmp/refreeg-db-backup-*.dump 2>/dev/null
```

## 2. What can go

| Item                                   | Size            | Verdict          | Condition                                                                                                                  |
| -------------------------------------- | --------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `/var/log/journal`                     | 1.1 GB          | Safe to trim     | Loses old system logs. Keep a copy first if you still need July's.                                                         |
| `~/.pm2/pm2.log`                       | 72 MB           | Safe to truncate | Save the `ENOSPC` lines first if wanted.                                                                                   |
| `/home/ec2-user/.cursor-server`        | 2.2 GB          | Likely safe      | Nobody is connected (no `cursor` process). It is reinstalled on the next connect; remote extensions and settings are lost. |
| pnpm store or `~/.npm` cache, if found | unknown         | Likely safe      | Use `pnpm store prune`. Deploys ship their own `node_modules`.                                                             |
| `.local` directories, anything else    | 2.6 GB together | **Unknown**      | Decide from the output of step 1.                                                                                          |
| `/var/lib/docker`                      | 735 MB          | Leave            | At most `sudo docker image prune` (unused dangling images only).                                                           |

## 3. Clean up

Journal (also caps it at 200 MB from now on):

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\n' | sudo tee /etc/systemd/journald.conf.d/size.conf
sudo systemctl restart systemd-journald
sudo journalctl --vacuum-size=200M
```

Cursor server, only after step 1 shows no `cursor` process:

```bash
rm -rf /home/ec2-user/.cursor-server
```

## 4. Rotate `pm2.log`

Run `ls -l ~/.pm2/pm2.log` first. If PM2 runs as another user, change the path
and the `su` line.

```bash
command -v logrotate || sudo dnf install -y logrotate
sudo tee /etc/logrotate.d/pm2 >/dev/null <<'EOF'
/home/ec2-user/.pm2/pm2.log {
    su ec2-user ec2-user
    size 10M
    rotate 3
    compress
    missingok
    notifempty
    copytruncate
}
EOF
sudo logrotate -d /etc/logrotate.d/pm2   # dry run
sudo logrotate -f /etc/logrotate.d/pm2
sudo systemctl enable --now logrotate.timer
```

## 5. Disk space alert

`scripts/ops/check-disk-space.sh` publishes to an SNS topic when `/` or
`/mnt/data` reaches 85%, at most once a day per disk.

1. In AWS, create an SNS topic, subscribe an email address and confirm it.
2. Allow `sns:Publish` on that topic for the instance's IAM role.
3. Copy the script to the server, then install it with your topic ARN:

```bash
sudo install -m 755 check-disk-space.sh /usr/local/bin/check-disk-space
echo 'ALERT_SNS_TOPIC_ARN=arn:aws:sns:REGION:ACCOUNT:TOPIC' | sudo tee /etc/disk-alert.env
sudo tee /etc/systemd/system/disk-alert.service >/dev/null <<'EOF'
[Unit]
Description=Disk space alert

[Service]
Type=oneshot
EnvironmentFile=/etc/disk-alert.env
ExecStart=/usr/local/bin/check-disk-space
EOF
sudo tee /etc/systemd/system/disk-alert.timer >/dev/null <<'EOF'
[Unit]
Description=Run the disk space alert every 15 minutes

[Timer]
OnBootSec=5min
OnUnitActiveSec=15min

[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now disk-alert.timer
```

Test the whole path once (sends a real email):

```bash
sudo bash -c 'set -a; . /etc/disk-alert.env; MAX_USED_PCT=1 STATE_DIR=/run/disk-alert-test /usr/local/bin/check-disk-space'
```
