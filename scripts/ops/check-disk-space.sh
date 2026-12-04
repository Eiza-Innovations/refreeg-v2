#!/usr/bin/env bash
# Alerts when a filesystem is nearly full. Setup: docs/SERVER_DISK_RUNBOOK.md
set -euo pipefail

MOUNTS="${MOUNTS:-/ /mnt/data}"
MAX_USED_PCT="${MAX_USED_PCT:-85}"
# tmpfs, so the repeat-alert marker can still be written when disks are full
STATE_DIR="${STATE_DIR:-/run/disk-alert}"

mkdir -p "$STATE_DIR"
status=0

for mount in $MOUNTS; do
  read -r used avail < <(df -h --output=pcent,avail "$mount" | tail -1)
  used="${used%\%}"
  marker="${STATE_DIR}/$(echo "$mount" | tr '/' '_')"

  if (( used < MAX_USED_PCT )); then
    rm -f "$marker"
    continue
  fi

  message="Disk ${mount} on $(hostname) is ${used}% full (${avail} free)."
  echo "$message"

  # At most one notification per mount per day
  if [[ -n "$(find "$marker" -mmin -1440 2>/dev/null)" ]]; then
    continue
  fi

  if [[ -z "${ALERT_SNS_TOPIC_ARN:-}" ]]; then
    echo "ALERT_SNS_TOPIC_ARN is not set; no notification sent." >&2
    status=1
  elif aws sns publish --topic-arn "$ALERT_SNS_TOPIC_ARN" \
    --subject "Disk space warning" --message "$message" >/dev/null; then
    touch "$marker"
  else
    status=1
  fi
done

exit "$status"
