#!/bin/sh
# TC-M0-04-01. Only local repositories in a disposable directory are used.
set -eu
cd "$(dirname "$0")/.."
sandbox=$(mktemp -d "${TMPDIR:-/tmp}/fitness-ci.XXXXXXXX")
trap 'rm -rf "$sandbox"' EXIT
export CI=true GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
export GIT_AUTHOR_NAME=CI GIT_COMMITTER_NAME=CI
export GIT_AUTHOR_EMAIL=ci@example.invalid GIT_COMMITTER_EMAIL=ci@example.invalid
export CI_ROOT="$sandbox"
git init -q --bare "$sandbox/remote.git"
git init -q -b main "$sandbox/source"
tar --exclude=apps/mobile/ios --exclude=apps/mobile/android --exclude=node_modules --exclude=.expo --exclude=dist --exclude=.git --exclude='.env*' \
  -cf "$sandbox/source.tar" .gitignore .github .nvmrc package.json pnpm-lock.yaml \
  pnpm-workspace.yaml tsconfig.json eslint.config.mjs apps packages scripts tests
tar -xf "$sandbox/source.tar" -C "$sandbox/source"

# post-receive runs after the push. Record the job exit status separately.
cat > "$sandbox/remote.git/hooks/post-receive" <<'HOOK'
#!/bin/sh
set -eu
read -r old sha ref
dir="$CI_ROOT/$sha"
mkdir "$dir"
git archive "$sha" > "$dir.tar"
tar -xf "$dir.tar" -C "$dir"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
cd "$dir"
status=0
(pnpm install --frozen-lockfile && pnpm run check:ci) > "$dir.log" 2>&1 || status=$?
echo "$status" > "$dir.status"
HOOK
chmod +x "$sandbox/remote.git/hooks/post-receive"

cd "$sandbox/source"
check_push() {
  sha=$(git rev-parse HEAD)
  git push -q "$sandbox/remote.git" HEAD
  status=$(cat "$sandbox/$sha.status")
  echo "$1 $sha exit=$status"
  if [ "$1" = invalid ]; then
    if [ "$status" != 0 ] && grep -F 'ci-invalid.ts(1,7): error TS2322' "$sandbox/$sha.log"; then
      return 0
    fi
  elif [ "$status" = 0 ]; then
    return 0
  fi
  cat "$sandbox/$sha.log"
  exit 1
}
git add .
git commit -qm 'test: baseline'
baseline=$(git rev-parse HEAD)
check_push baseline
git switch -qc test/m0-04
file=packages/shared/src/ci-invalid.ts
test ! -e "$file"
echo 'const invalid: number = "test"' > "$file"
git add "$file"
git commit -qm 'test: inject type error'
check_push invalid
git revert --no-edit HEAD
git diff --exit-code "$baseline" HEAD
check_push restored
