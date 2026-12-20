#!/data/data/com.termux/files/usr/bin/bash
set -e

# Colors
R='\033[0;31m'
G='\033[0;32m'
Y='\033[1;33m'
C='\033[0;36m'
M='\033[0;35m'
W='\033[1;37m'
D='\033[2m'
N='\033[0m'

ASKPASS=$(mktemp)
API_TMP=$(mktemp)
cleanup() {
  rm -f "$ASKPASS" "$API_TMP"
  unset GH_TOKEN GH_USER
}
trap cleanup EXIT

to_en_digits() {
  node -e "process.stdout.write((process.argv[1]||'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))" "$1" 2>/dev/null || printf '%s' "$1"
}

sanitize_name() {
  printf '%s' "$1" | tr ' ' '-' | sed 's/[^A-Za-z0-9._-]//g'
}

for cmd in curl git node; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    printf "  ${R}✗ Missing tool: %s${N} ${D}(run: pkg install %s)${N}\n" "$cmd" "$cmd"
    exit 1
  fi
done

PROJECT_DIR=$(basename "$PWD")
DEFAULT_REPO=$(sanitize_name "$PROJECT_DIR")
[ -z "$DEFAULT_REPO" ] && DEFAULT_REPO="My-App"

clear
printf "\n  ${Y}%s${N} ${D}·${N} ${C}GitHub Deploy & APK Builder${N}\n" "$DEFAULT_REPO"
printf "  ${D}──────────────────────────────────────────${N}\n\n"

# 1. Hidden Token Input
printf "  ${W}Paste your GitHub Token${N} ${D}(hidden for security)${N}\n"
printf "  ${C}› ${N}"
read -r -s GH_TOKEN
echo ""
GH_TOKEN=$(printf "%s" "$GH_TOKEN" | tr -d '[:space:]')

if [ -z "$GH_TOKEN" ]; then
  printf "\n  ${R}✗ No token received. Please copy your token and try again.${N}\n\n"
  exit 1
fi
printf "  ${G}✓${N} ${D}Token received (${#GH_TOKEN} chars)${N}\n\n"

# 2. Auto-fetch GitHub Account
printf "  ${D}Fetching GitHub account...${N}\r"
HTTP_USER=$(curl -sS -w "%{http_code}" -o "$API_TMP" \
  -H "Authorization: Bearer ${GH_TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/user 2>/dev/null || echo "000")

GH_USER=$(node -e "try{const d=JSON.parse(require('fs').readFileSync('$API_TMP','utf8'));console.log(d.login||'')}catch{}" 2>/dev/null || true)
API_MSG=$(node -e "try{const d=JSON.parse(require('fs').readFileSync('$API_TMP','utf8'));console.log(d.message||'')}catch{}" 2>/dev/null || true)

if [ -z "$GH_USER" ]; then
  if [ "$HTTP_USER" = "000" ]; then
    printf "  ${R}✗ Network error: cannot reach api.github.com (check internet).${N}\n\n"
  elif [ "$HTTP_USER" = "401" ]; then
    printf "  ${R}✗ HTTP 401: Token is revoked, expired, or copied wrong.${N}\n\n"
  else
    printf "  ${R}✗ HTTP %s: %s${N}\n\n" "$HTTP_USER" "${API_MSG:-Check token permissions}"
  fi
  exit 1
fi
printf "  ${G}✓${N} Account detected: ${Y}${GH_USER}${N}          \n"

# 3. Defaults & Repo Detection
GH_REPO="$DEFAULT_REPO"
GH_BRANCH="main"
GH_MSG="Update ${DEFAULT_REPO}"
GH_PRIVATE="false"

EXISTING_ORIGIN=$(git remote get-url origin 2>/dev/null || true)
if [ -n "$EXISTING_ORIGIN" ]; then
  DETECTED_REPO=$(printf '%s' "$EXISTING_ORIGIN" | sed -E 's#.*/([^/]+?)(\.git)?$#\1#')
  [ -n "$DETECTED_REPO" ] && GH_REPO=$(sanitize_name "$DETECTED_REPO")
fi

check_repo() {
  local code
  code=$(curl -sS -w "%{http_code}" -o "$API_TMP" \
    -H "Authorization: Bearer ${GH_TOKEN}" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/${GH_USER}/${GH_REPO}" 2>/dev/null || echo "000")
  if [ "$code" = "200" ]; then
    REPO_EXISTS="true"
    ORIG_PRIVATE=$(node -e "try{const d=JSON.parse(require('fs').readFileSync('$API_TMP','utf8'));console.log(d.private?'true':'false')}catch{console.log('false')}")
    GH_PRIVATE="$ORIG_PRIVATE"
  else
    REPO_EXISTS="false"
    ORIG_PRIVATE="$GH_PRIVATE"
  fi
}
check_repo

# 4. Deployment Settings Menu
while true; do
  VIS_LABEL="${G}Public (Direct APK Link)${N}"
  [ "$GH_PRIVATE" = "true" ] && VIS_LABEL="${Y}Private (Login required)${N}"
  STATUS_LABEL="${C}Will update existing repo${N}"
  [ "$REPO_EXISTS" = "false" ] && STATUS_LABEL="${M}Will create new repo${N}"
  APK_STATE="${G}Enabled${N}"
  [ ! -f ".github/workflows/build-apk.yml" ] && APK_STATE="${D}Not configured yet${N}"

  printf "\n  ${D}──────────────────────────────────────────${N}\n"
  printf "  ${W}Deployment Settings${N}\n\n"
  printf "  ${D}Folder     :${N} ${W}%s${N}\n" "$PROJECT_DIR"
  printf "  ${D}Account    :${N} ${Y}${GH_USER}${N}\n"
  printf "  ${D}Repository :${N} ${W}${GH_REPO}${N} ${D}(${N}${STATUS_LABEL}${D})${N}\n"
  printf "  ${D}Visibility :${N} ${VIS_LABEL}\n"
  printf "  ${D}Branch     :${N} ${C}${GH_BRANCH}${N}\n"
  printf "  ${D}APK Build  :${N} ${APK_STATE}\n"
  printf "  ${D}Message    :${N} ${W}${GH_MSG}${N}\n"
  printf "  ${D}──────────────────────────────────────────${N}\n"
  printf "  ${G}[Enter]${N} Confirm & Upload\n"
  printf "  ${C}[1]${N}     Change repository name\n"
  printf "  ${C}[2]${N}     Change commit message\n"
  printf "  ${C}[3]${N}     Toggle visibility (Public / Private)\n"
  printf "  ${C}[4]${N}     Change branch\n"
  printf "  ${R}[5]${N}     Cancel\n\n"
  printf "  ${C}Select › ${N}"
  read -r CHOICE
  CHOICE=$(to_en_digits "$CHOICE")

  case "$CHOICE" in
    "") break ;;
    "1")
      printf "  ${C}New repo name › ${N}"
      read -r NEW_REPO
      NEW_REPO=$(sanitize_name "$NEW_REPO")
      if [ -n "$NEW_REPO" ]; then
        GH_REPO="$NEW_REPO"
        GH_MSG="Update ${GH_REPO}"
        check_repo
      fi
      ;;
    "2")
      printf "  ${C}New commit message › ${N}"
      read -r NEW_MSG
      [ -n "$NEW_MSG" ] && GH_MSG="$NEW_MSG"
      ;;
    "3")
      if [ "$GH_PRIVATE" = "true" ]; then GH_PRIVATE="false"; else GH_PRIVATE="true"; fi
      ;;
    "4")
      printf "  ${C}Branch name › ${N}"
      read -r NEW_BR
      NEW_BR=$(sanitize_name "$NEW_BR")
      [ -n "$NEW_BR" ] && GH_BRANCH="$NEW_BR"
      ;;
    "5")
      printf "\n  ${Y}Cancelled.${N}\n\n"
      exit 0
      ;;
    *)
      printf "  ${R}Invalid choice. Press Enter or 1-5.${N}\n"
      ;;
  esac
done

# 5. Optional auto-setup Android APK workflow
if [ ! -f ".github/workflows/build-apk.yml" ] && { [ -f "index.html" ] || [ -f "www/index.html" ]; }; then
  printf "\n  ${Y}No APK workflow found in this project.${N}\n"
  printf "  ${C}Add automatic Android APK build workflow? [y/N] › ${N}"
  read -r ADD_WF
  if [ "$ADD_WF" = "y" ] || [ "$ADD_WF" = "Y" ]; then
    WEB_DIR="www"
    [ ! -d "www" ] && [ -f "index.html" ] && WEB_DIR="."
    PKG_ID=$(printf '%s' "$GH_REPO" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9]//g')
    [ -z "$PKG_ID" ] && PKG_ID="myapp"
    mkdir -p .github/workflows
    if [ ! -f "package.json" ]; then
      cat <<JSON > package.json
{
  "name": "${PKG_ID}",
  "version": "1.0.0",
  "private": true,
  "dependencies": {
    "@capacitor/android": "^7.0.0",
    "@capacitor/cli": "^7.0.0",
    "@capacitor/core": "^7.0.0"
  }
}
JSON
    fi
    if [ ! -f "capacitor.config.json" ]; then
      cat <<JSON > capacitor.config.json
{
  "appId": "com.app.${PKG_ID}",
  "appName": "${GH_REPO}",
  "webDir": "${WEB_DIR}",
  "backgroundColor": "#080D0C",
  "server": { "androidScheme": "https" },
  "android": { "adjustMarginsForEdgeToEdge": "force" }
}
JSON
    fi
    cat <<YAML > .github/workflows/build-apk.yml
name: Build Android APK

on:
  push:
    branches: [ ${GH_BRANCH} ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-apk:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'
      - run: npm install
      - run: |
          if [ ! -d "android" ]; then
            npx cap add android
          fi
          npx cap sync android
      - working-directory: android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug --no-daemon
      - run: cp android/app/build/outputs/apk/debug/app-debug.apk ${GH_REPO}.apk
      - uses: actions/upload-artifact@v4
        with:
          name: ${GH_REPO}-apk
          path: ${GH_REPO}.apk
          retention-days: 30
      - env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          if gh release view latest >/dev/null 2>&1; then
            gh release upload latest ${GH_REPO}.apk --clobber
          else
            gh release create latest ${GH_REPO}.apk --title "${GH_REPO} Latest APK" --notes "Automatic Android build"
          fi
YAML
    printf "  ${G}✓${N} APK workflow added for ${Y}${GH_REPO}.apk${N}\n"
  fi
fi

# 6. Create repo or update visibility
if [ "$REPO_EXISTS" = "false" ]; then
  printf "\n  ${C}Creating repository ${GH_REPO}...${N}\n"
  HTTP_C=$(curl -sS -w "%{http_code}" -o "$API_TMP" -X POST \
    -H "Authorization: Bearer ${GH_TOKEN}" \
    -H "Accept: application/vnd.github+json" \
    https://api.github.com/user/repos \
    -d "{\"name\":\"${GH_REPO}\",\"private\":${GH_PRIVATE}}" 2>/dev/null || echo "000")
  if [ "$HTTP_C" != "201" ]; then
    ERR=$(node -e "try{console.log(JSON.parse(require('fs').readFileSync('$API_TMP','utf8')).message||'')}catch{}" 2>/dev/null || true)
    printf "  ${R}✗ Failed to create repository (HTTP %s): %s${N}\n\n" "$HTTP_C" "$ERR"
    exit 1
  fi
  printf "  ${G}✓${N} Repository created.\n"
elif [ "$ORIG_PRIVATE" != "$GH_PRIVATE" ]; then
  curl -sf -X PATCH \
    -H "Authorization: Bearer ${GH_TOKEN}" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/${GH_USER}/${GH_REPO}" \
    -d "{\"private\":${GH_PRIVATE}}" >/dev/null || true
  printf "  ${G}✓${N} Visibility updated.\n"
fi

# 7. Safe Git Commit & Push (token stays in memory only)
if [ ! -d ".git" ]; then
  git init -b "$GH_BRANCH" >/dev/null
fi
if [ ! -f ".gitignore" ]; then
  printf "node_modules/\nandroid/app/build/\nandroid/.gradle/\n.env\n*.jks\n*.keystore\n" > .gitignore
fi

git config user.name "$GH_USER"
git config user.email "${GH_USER}@users.noreply.github.com"
git add .
git commit -m "$GH_MSG" >/dev/null 2>&1 || printf "  ${D}No new changes to commit (pushing current commit).${N}\n"

LOCAL_SHA=$(git rev-parse HEAD)

cat <<'HELPER' > "$ASKPASS"
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' "$GH_USER" ;;
  *Password*) printf '%s\n' "$GH_TOKEN" ;;
esac
HELPER
chmod 700 "$ASKPASS"

git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/${GH_USER}/${GH_REPO}.git"

export GH_USER GH_TOKEN
printf "\n  ${C}Uploading to GitHub...${N}\n"
if ! GIT_ASKPASS="$ASKPASS" GIT_TERMINAL_PROMPT=0 git push -u origin "$GH_BRANCH" -q; then
  printf "\n  ${Y}Remote history differs. Force replace remote branch? [y/N] › ${N}"
  read -r FORCE_OK
  if [ "$FORCE_OK" = "y" ] || [ "$FORCE_OK" = "Y" ]; then
    GIT_ASKPASS="$ASKPASS" GIT_TERMINAL_PROMPT=0 git push -u origin "$GH_BRANCH" --force -q
  else
    printf "  ${R}✗ Push aborted.${N}\n\n"
    exit 1
  fi
fi
printf "  ${G}✓${N} Upload complete ${D}(token not saved on device)${N}\n\n"

if [ ! -f ".github/workflows/build-apk.yml" ]; then
  REPO_URL="https://github.com/${GH_USER}/${GH_REPO}"
  printf "  ${W}Repository Link:${N}\n"
  printf "  ${G}╭────────────────────────────────────────────────────────────╮${N}\n\n"
  printf "%s\n\n" "$REPO_URL"
  printf "  ${G}╰────────────────────────────────────────────────────────────╯${N}\n\n"
  exit 0
fi

# 8. Watch GitHub Actions Build live
printf "  ${C}Waiting for Android APK build to start...${N}\n"
RUN_ID=""
RUN_URL=""
START_TIME=$(date +%s)
FRAMES=('⠋' '⠙' '⠹' '⠸' '⠼' '⠴' '⠦' '⠧' '⠇' '⠏')
IDX=0

for _ in $(seq 1 30); do
  RUN_JSON=$(curl -sf -H "Authorization: Bearer ${GH_TOKEN}" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/${GH_USER}/${GH_REPO}/actions/runs?branch=${GH_BRANCH}&per_page=5" 2>/dev/null || true)
  PARSED=$(printf "%s" "$RUN_JSON" | node -e "
    try {
      const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
      const r = (d.workflow_runs || []).find(x => x.head_sha === '${LOCAL_SHA}');
      if (r) console.log(r.id + '|' + r.status + '|' + (r.conclusion || '') + '|' + r.html_url);
    } catch {}
  " 2>/dev/null || true)
  if [ -n "$PARSED" ]; then
    RUN_ID=$(printf '%s' "$PARSED" | cut -d'|' -f1)
    RUN_URL=$(printf '%s' "$PARSED" | cut -d'|' -f4)
    break
  fi
  sleep 3
done

if [ -z "$RUN_ID" ]; then
  FINAL_URL="https://github.com/${GH_USER}/${GH_REPO}/actions"
  printf "  ${Y}Build is queued. Check Actions here:${N}\n"
  printf "  ${D}╭────────────────────────────────────────────────────────────╮${N}\n\n"
  printf "%s\n\n" "$FINAL_URL"
  printf "  ${D}╰────────────────────────────────────────────────────────────╯${N}\n\n"
  exit 0
fi

CONCLUSION=""
while true; do
  ELAPSED=$(( $(date +%s) - START_TIME ))
  SPIN="${FRAMES[$IDX]}"
  IDX=$(( (IDX + 1) % ${#FRAMES[@]} ))

  RUN_JSON=$(curl -sf -H "Authorization: Bearer ${GH_TOKEN}" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/${GH_USER}/${GH_REPO}/actions/runs/${RUN_ID}" 2>/dev/null || true)
  PARSED=$(printf "%s" "$RUN_JSON" | node -e "
    try {
      const r = JSON.parse(require('fs').readFileSync(0,'utf8'));
      console.log(r.status + '|' + (r.conclusion || '') + '|' + (r.html_url || ''));
    } catch {}
  " 2>/dev/null || true)

  STATUS=$(printf '%s' "$PARSED" | cut -d'|' -f1)
  CONCLUSION=$(printf '%s' "$PARSED" | cut -d'|' -f2)
  NEW_URL=$(printf '%s' "$PARSED" | cut -d'|' -f3)
  [ -n "$NEW_URL" ] && RUN_URL="$NEW_URL"

  if [ "$STATUS" = "completed" ]; then
    printf "\r                                                                \r"
    break
  fi

  MINS=$(( ELAPSED / 60 ))
  SECS=$(( ELAPSED % 60 ))
  printf "\r  ${Y}${SPIN}${N} Building Android APK... ${D}[%s]${N} ${C}%02d:%02d${N}  " "${STATUS:-queued}" "$MINS" "$SECS"
  sleep 5
done

if [ "$CONCLUSION" = "success" ]; then
  TOTAL_TIME=$(( $(date +%s) - START_TIME ))
  printf "  ${G}✓ Build Completed Successfully${N} ${D}(%02d:%02d)${N}\n\n" "$((TOTAL_TIME / 60))" "$((TOTAL_TIME % 60))"

  if [ "$GH_PRIVATE" = "false" ]; then
    REL_JSON=$(curl -sf -H "Authorization: Bearer ${GH_TOKEN}" \
      -H "Accept: application/vnd.github+json" \
      "https://api.github.com/repos/${GH_USER}/${GH_REPO}/releases/tags/latest" 2>/dev/null || true)
    DOWNLOAD_URL=$(printf "%s" "$REL_JSON" | node -e "
      try {
        const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
        const a = (d.assets || []).find(x => /\.apk$/i.test(x.name));
        if (a) console.log(a.browser_download_url);
      } catch {}
    " 2>/dev/null || true)
    [ -z "$DOWNLOAD_URL" ] && DOWNLOAD_URL="$RUN_URL"
    printf "  ${W}Direct APK Download Link:${N}\n"
  else
    DOWNLOAD_URL="$RUN_URL"
    printf "  ${W}Actions Download Link ${D}(private repo - login required)${N}:\n"
  fi

  printf "  ${G}╭────────────────────────────────────────────────────────────╮${N}\n\n"
  printf "%s\n\n" "$DOWNLOAD_URL"
  printf "  ${G}╰────────────────────────────────────────────────────────────╯${N}\n\n"
else
  printf "  ${R}✗ Build Failed (${CONCLUSION}).${N}\n"
  printf "  ${W}Check logs here:${N}\n"
  printf "  ${R}╭────────────────────────────────────────────────────────────╮${N}\n\n"
  printf "%s\n\n" "$RUN_URL"
  printf "  ${R}╰────────────────────────────────────────────────────────────╯${N}\n\n"
  exit 1
fi
