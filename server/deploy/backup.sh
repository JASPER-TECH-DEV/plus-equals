#!/bin/sh
# Nightly backup of the database and the uploaded files, kept for a week.
#
# Files are snapshotted with hard links against the previous night, so an
# unchanged photo takes no extra space. Run as root from cron:
#   20 3 * * * root /opt/plus-equals/server/deploy/backup.sh
set -eu

DB="${PE_DB:-plus_equals}"
BLOBS="${PE_BLOBS:-/opt/plus-equals/server/data/blobs}"
DEST="${PE_BACKUP_DIR:-/var/backups/plus-equals}"
KEEP_DAYS="${PE_KEEP_DAYS:-7}"

day=$(date +%F)
umask 077
mkdir -p "$DEST/db" "$DEST/blobs"

# Database first, written under a temporary name so a failed dump never
# replaces a good one.
runuser -u postgres -- pg_dump -Fc "$DB" > "$DEST/db/$day.dump.part"
mv "$DEST/db/$day.dump.part" "$DEST/db/$day.dump"

# Then the files the database points at.
if [ -d "$DEST/blobs/latest" ]; then
  rsync -a --delete --link-dest="$DEST/blobs/latest/" "$BLOBS/" "$DEST/blobs/$day.part/"
else
  rsync -a --delete "$BLOBS/" "$DEST/blobs/$day.part/"
fi
rm -rf "$DEST/blobs/$day"
mv "$DEST/blobs/$day.part" "$DEST/blobs/$day"
# rsync copies the source folder's date; the snapshot must age from today.
touch "$DEST/blobs/$day"
ln -sfn "$day" "$DEST/blobs/latest"

find "$DEST/db" -name '*.dump' -mtime +"$KEEP_DAYS" -delete
find "$DEST/blobs" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +
