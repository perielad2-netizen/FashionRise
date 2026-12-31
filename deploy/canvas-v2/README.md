# Canvas 2.0 private preview

`https://fashionrise.app/canvas-v2`, for the same FashionRise account as `/studio-lab`.

The production canvas and the Studio Lab preview stay unchanged. This service only serves the Canvas 2.0 files.

## Lock

nginx sends `/canvas-v2` to `gate.py` on `127.0.0.1:8045`. The gate asks the FashionRise API who the sign-in token belongs to and compares that account with `LAB_ALLOWED_USER_ID`. A match sets an HttpOnly cookie valid only under `/canvas-v2`. Everyone else is sent home. Preview files return 404 without the cookie.

The page cannot call any API (`connect-src 'none'`). Drawings stay in the browser database `fashionrise-canvas-v2:<account id>`.

## Deploy

```bash
cd web-ui && npm ci && npm run build:canvas-v2-preview && cd ..
SHA=$(git rev-parse --short=8 HEAD)
mkdir -p /tmp/canvas-v2-release/$SHA && cp -r web-ui/dist-canvas-v2 /tmp/canvas-v2-release/$SHA/web
cp deploy/canvas-v2/gate.py /tmp/canvas-v2-release/$SHA/
```

On the server, install the release under `/opt/fashionrise-canvas-v2/releases/$SHA`, point `current` at it, install the service, and add `nginx.conf.snippet` without editing the Studio Lab block.

## Roll back

Point `current` at the previous release and restart `fashionrise-canvas-v2`. To turn the preview off, disable that service. Production and `/studio-lab` stay as they are.

## Test

```bash
python3 -m pytest deploy/canvas-v2/test_gate.py
```
