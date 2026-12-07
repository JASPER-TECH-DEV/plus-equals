# Running the sync server

The server in `server/` is a small Node app: one process, one Postgres
database and a folder of encrypted files. Phones only ever send it sealed
bytes and random ids.

## On the VPS

You need Node 22.18 or newer, Postgres, and nginx.

1. **Database.** Give the server its own role and database, so it can't touch
   any other site's data:

   ```sh
   sudo -u postgres psql -c "create role plus_equals login password '...';"
   sudo -u postgres psql -c "create database plus_equals owner plus_equals;"
   ```

2. **User and code.**

   ```sh
   sudo useradd --system --home /opt/plus-equals --shell /usr/sbin/nologin plus-equals
   sudo git clone https://github.com/JASPER-TECH-DEV/plus-equals.git /opt/plus-equals
   cd /opt/plus-equals/server
   sudo npm ci --omit=dev
   sudo mkdir -p data/blobs
   sudo cp .env.example .env    # then fill it in
   sudo chown -R plus-equals:plus-equals /opt/plus-equals/server/data /opt/plus-equals/server/.env
   sudo chmod 600 .env
   ```

   `JWT_SECRET` must be long and random (`openssl rand -base64 48`). If it
   changes, every phone just signs in again.

3. **Service.**

   ```sh
   sudo cp deploy/plus-equals.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now plus-equals
   journalctl -u plus-equals -f
   ```

   Database tables are created on start.

4. **nginx and HTTPS.** Point a subdomain at the VPS, then:

   ```sh
   sudo cp deploy/nginx.conf /etc/nginx/sites-available/plus-equals
   # edit server_name
   sudo ln -s /etc/nginx/sites-available/plus-equals /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d sync.example.com
   ```

   Check it with `curl https://sync.example.com/up`.

5. **The app.** Set `EXPO_PUBLIC_SYNC_URL=https://sync.example.com` and build.
   For the web app, also list its address in the server's `.env` so browsers
   may call the API, then restart the service:

   ```sh
   ALLOWED_ORIGINS=https://calculator.example.com
   ```

## Updating

```sh
cd /opt/plus-equals && sudo git pull
cd server && sudo npm ci --omit=dev
sudo systemctl restart plus-equals
```

`.env` and `data/` must stay owned by `plus-equals`; the service exits with
`JWT_SECRET is not set` when it can't read `.env`.

## Usage page

`/admin` shows how the app is doing: spaces set up, spaces with a partner,
active spaces and people, Android or web, how many spaces are still used after
7 and 30 days, and APK downloads. It counts only what the server already
stores to sync (rows, dates, sizes); content stays sealed and no codes or IPs
are kept.

Turn it on with a random key: make one with `openssl rand -hex 24`, add it to
`.env` as `ADMIN_TOKEN=<key>` and restart the service. Keep the key in a
password manager.

Open `https://<server>/admin` on any device and enter the key.

Downloads and landing page views come from an nginx log that leaves out IP
addresses. Use [deploy/landing-nginx.conf](../server/deploy/landing-nginx.conf)
for the landing page, then:

```sh
sudo install -d -m 755 /var/log/plus-equals
sudo nginx -t && sudo systemctl reload nginx
echo 'DOWNLOAD_LOG=/var/log/plus-equals/site.log' | sudo tee -a /opt/plus-equals/server/.env
```

## Disk

The server refuses uploads when less than 512 MB would be left free, so it
can't fill a disk other sites share. Check use with
`du -sh /opt/plus-equals/server/data`.

## Backups

`deploy/backup.sh` saves the database and the uploaded files together every
night and keeps a week of them in `/var/backups/plus-equals`. Files are
snapshotted with hard links, so unchanged ones take no extra space.

```sh
sudo chmod 700 /opt/plus-equals/server/deploy/backup.sh
echo '20 3 * * * root /opt/plus-equals/server/deploy/backup.sh' | sudo tee /etc/cron.d/plus-equals-backup
```

To restore, stop the service, then:

```sh
sudo -u postgres pg_restore --clean --if-exists -d plus_equals /var/backups/plus-equals/db/<day>.dump
sudo rsync -a --delete /var/backups/plus-equals/blobs/<day>/ /opt/plus-equals/server/data/blobs/
sudo chown -R plus-equals:plus-equals /opt/plus-equals/server/data
```

The backups sit on the same disk as the server: they cover mistakes and a
broken database, not a lost machine. Copy `/var/backups/plus-equals` somewhere
else too if that matters. Everything in them is already encrypted on the
phones.
