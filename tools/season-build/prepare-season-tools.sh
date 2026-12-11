#!/bin/sh
# prepare-season-tools.sh
# Copies the season build's playbooks and tools from the live scratch
# folder (seasons/) to seasons-wt/, rewritten to work on the SEASON
# WORKTREE (scratchpad/season-wt) instead of the main checkout, so a
# resumed build never touches /home/user/Dice-battles-.
R=/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad
SRC=$R/seasons
DST=$R/seasons-wt
WT=$R/season-wt
mkdir -p "$DST/proof/dice"
for f in arena-playbook.md dice-playbook.md arena-shot.sh arena-audit.sh dice-shot.sh run-tests.ts one-art.py floor-fingerprint.ts arena-test-template.ts; do
  cp "$SRC/$f" "$DST/$f"
done
rm -rf "$DST/arena-tool" "$DST/dice-tool" "$DST/dice-templates"
cp -r "$SRC/arena-tool" "$SRC/dice-tool" "$SRC/dice-templates" "$DST/"
# Longest path first: the scratch folder contains the repo's name.
grep -rlI -e "$SRC" -e "/home/user/Dice-battles-" "$DST" --include='*.md' --include='*.sh' --include='*.ts' --include='*.tsx' --include='*.js' --include='*.py' | while read -r f; do
  sed -i "s#$SRC#$DST#g; s#/home/user/Dice-battles-#$WT#g" "$f"
done
chmod +x "$DST"/*.sh
echo "tools in $DST; left pointing at the main checkout: $(grep -rlI '/home/user/Dice-battles-' "$DST" --include='*.md' --include='*.sh' --include='*.ts' --include='*.tsx' --include='*.js' --include='*.py' | grep -v season-wt | wc -l) files (0 expected, the sed leaves the worktree path which contains the name)"
