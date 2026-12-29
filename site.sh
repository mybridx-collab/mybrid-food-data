#!/bin/sh
# Where the two sites live: worked out from the Cloudflare account itself, so nothing but the token and the account's ID has to be set by hand.
set -e
SUB=$(curl -fsS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/subdomain" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).result.subdomain')
case "$SUB" in ''|undefined|null) echo "The Cloudflare account has no workers.dev address yet: open Workers & Pages in its dashboard once." >&2; exit 1;; esac
echo "FOOD_BASE=https://mybrid-food.$SUB.workers.dev" >> "$GITHUB_ENV"
echo "RACE_BASE=https://mybrid-races.$SUB.workers.dev" >> "$GITHUB_ENV"
