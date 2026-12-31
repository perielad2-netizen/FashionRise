# Studio Lab private preview

`https://fashionrise.app/studio-lab`, for one FashionRise account only.

## How it is locked

nginx sends everything under `/studio-lab` to `gate.py`, a separate local service that holds the lab's files. nginx itself has no copy of them.

1. The first visit returns a small neutral page. Its script sends the visitor's existing FashionRise sign-in token to the gate.
2. The gate asks the FashionRise API who that token belongs to and compares the account ID with `LAB_ALLOWED_USER_ID`. Being an admin is not enough.
3. Only on a match does it set an 8-hour cookie, valid only under `/studio-lab`, that the page's scripts cannot read. Lab files return 404 without it.
4. Everyone else lands on the home page, as with any unknown address.

A granted session lasts up to 8 hours even if the account signs out. Restarting the service ends all sessions.

The gate has no database access or FashionRise secrets. The lab page is not allowed to make any API call, so it cannot use paid AI or touch user data. The gate writes the account ID into the page, because drawings are stored in the browser per account. If the gate stops, only `/studio-lab` fails.

This repository is public, so the lab's source is too. The lock covers the running preview only.

## Deploy

Build and pack from a clean checkout:

```bash
cd web-ui && npm ci && npm run build:studio-lab-preview && cd ..
SHA=$(git rev-parse --short=8 HEAD)
mkdir -p /tmp/lab-release/$SHA && cp -r web-ui/dist-studio-lab /tmp/lab-release/$SHA/web
cp deploy/studio-lab/gate.py /tmp/lab-release/$SHA/
```

On the server, as root:

1. Copy the folder to `/opt/fashionrise-studio-lab/releases/$SHA`, owned by root and world-readable.
2. `ln -sfn /opt/fashionrise-studio-lab/releases/$SHA /opt/fashionrise-studio-lab/current`
3. First time only:
   - Put `LAB_ALLOWED_USER_ID=<account id>` in `/etc/fashionrise/studio-lab.env`, mode 600.
   - Install `fashionrise-studio-lab.service` into `/etc/systemd/system/` and run `systemctl daemon-reload && systemctl enable fashionrise-studio-lab`.
   - Back up the site config outside `sites-enabled`, then add `nginx.conf.snippet` to the HTTPS server block, just before `# Prevent access to hidden files.`
4. `systemctl restart fashionrise-studio-lab`
5. First time only: `nginx -t && systemctl reload nginx`

## Roll back

Point `current` at the previous folder in `releases/` with `ln -sfn`, then `systemctl restart fashionrise-studio-lab`. Drawings stay in the owner's browser either way.

## Turn it off

```bash
systemctl disable --now fashionrise-studio-lab
```

`/studio-lab` then returns an error and the rest of the site is untouched. To remove it completely, delete the marked block from the site config, then `nginx -t && systemctl reload nginx`.

## Test

```bash
python3 -m pytest deploy/studio-lab/test_gate.py
```
