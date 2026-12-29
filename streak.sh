#!/bin/sh
# Called last by each weekly job, whatever happened before it: counts runs that failed in a row. One failed run keeps last week's data
# online and is otherwise left alone, since most are a source being down for an hour. A second in a row is raised once, as an issue,
# which GitHub emails; the first good run after it closes that issue.
# usage: streak.sh food|races success|failure|cancelled
NAME=$1; OK=$2; F=reports/streak.json
git config user.name "$NAME-update" && git config user.email "$NAME-update@users.noreply.github.com"
git pull -q --rebase origin main || true
mkdir -p reports
N=$(NAME=$NAME OK=$OK F=$F node -e 'const fs=require("fs"),{NAME,OK,F}=process.env;let j={};try{j=JSON.parse(fs.readFileSync(F))}catch(e){};const n=OK==="success"?0:(j[NAME]||0)+1;j[NAME]=n;fs.writeFileSync(F,JSON.stringify(j,null,1)+"\n");console.log(n)')
git add "$F" && (git diff --cached --quiet || git commit -qm "$NAME: $([ "$N" = 0 ] && echo ran || echo "failed $N in a row")") && git push -q origin HEAD:main || true
T="The $NAME update keeps failing"
OPEN=$(gh issue list --state open --search "\"$T\" in:title" --json number --jq '.[0].number // empty')
if [ "$N" -ge 2 ] && [ -z "$OPEN" ]; then
  gh issue create --title "$T" --body "It has failed $N runs in a row. Phones still have the last version that passed. The run: $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
elif [ "$N" = 0 ] && [ -n "$OPEN" ]; then
  gh issue close "$OPEN" --comment "It ran again today."
fi
exit 0
