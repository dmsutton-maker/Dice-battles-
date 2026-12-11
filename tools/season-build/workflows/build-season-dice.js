export const meta = {
  name: 'build-season-dice',
  description: 'Build the ten unbuilt season-pass dice, two lanes, each die built, independently reviewed from pictures, then fixed',
  phases: [
    { title: 'Build', detail: 'one builder per die, following the proven playbook' },
    { title: 'Review', detail: 'an independent reviewer renders its own pictures and tries to find what is wrong' },
    { title: 'Fix', detail: 'a fixer applies the review findings and re-renders' },
  ],
}

const S = '/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons-wt'
const REPO = '/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/season-wt'
const OLD = '/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons'
const PB = `${S}/dice-playbook.md`

const LANES = [
  [
    { id: 'thunder', name: 'Thunder dice', season: 'Rumble & Rain', level: 12, row: 'Gold', resume: true },
    { id: 'raindrop', name: 'Raindrop dice', season: 'Rumble & Rain', level: 20, row: 'Free' },
    { id: 'knight', name: 'Knight dice', season: 'Shield & Scale', level: 12, row: 'Gold' },
    { id: 'dragon', name: 'Dragon dice', season: 'Shield & Scale', level: 20, row: 'Free' },
    { id: 'kite', name: 'Kite dice', season: 'Wind & Wings', level: 12, row: 'Gold' },
  ],
  [
    { id: 'butterfly', name: 'Butterfly dice', season: 'Wind & Wings', level: 20, row: 'Free', resume: true },
    { id: 'bamboo', name: 'Bamboo dice', season: 'Bamboo & Blossom', level: 12, row: 'Gold' },
    { id: 'lotus', name: 'Lotus dice', season: 'Bamboo & Blossom', level: 20, row: 'Free' },
    { id: 'circus', name: 'Big Top dice', season: 'Big Top & Boardwalk', level: 12, row: 'Gold' },
    { id: 'carousel', name: 'Carousel dice', season: 'Big Top & Boardwalk', level: 20, row: 'Free' },
  ],
]

const HOUSE_RULES = `
HOW THIS SESSION IS RUN (read carefully; these override the playbook only where they say so):
- THE WORKING COPY IS ${REPO}. That folder is what "the repo", "the real repo" and "this checkout" mean everywhere below and in the playbook, and every path in the playbook already points at it. Your shell does NOT start there: it starts in /home/user/Dice-battles-, which is the PUBLISHED game, and an automatic check runs the whole test suite on it at any moment. NEVER edit, create or render anything under /home/user/Dice-battles-/, and never run a typecheck, a test or a picture tool from it. Begin EVERY shell command with \`cd ${REPO} && ...\` (a cd does not carry over to your next command), and give the Read, Edit, Write, Grep and Glob tools full paths that start with ${REPO}/ (or ${S}/ for the tools and the pictures). If you ever find you changed something under /home/user/Dice-battles-/, put it back at once (for a file that already existed: \`git -C /home/user/Dice-battles- checkout -- <that one file>\`, allowed for this purpose only; delete a file you created there) and say so in your result.
- THREE OTHER BUILDERS are working in this working copy right now: one more dice builder and two battlefield builders (the battlefield builders leave src/arena half-built for long stretches). So build the way section 2 of the playbook calls "the safest way, PROVEN": in a PRIVATE COPY of the repo (name it ${S}/dice-copy-<your die id>), get the die completely right there, then port it into the real repo in one short sitting: copy your own new files in, make the one-or-two-line shared edits at the playbook's stable anchors with small Edits (read the file immediately before each edit; never Write or reformat a shared file whole), and run the playbook's checks once more against the real repo.
- If a typecheck, bundle or test in the REAL repo fails on a file or an id that is not yours (anything under src/arena, another die), another builder is mid-edit. Do not touch it. Wait a minute and run again; judge your own work by whether YOUR files and blocks are clean. Only if something next to your own lines is still broken after ten minutes and is clearly a slip may you make the smallest possible repair, and you must say so in your result.
- NEVER run: the full test suite (npx tsx tests/run.ts), npx expo export, eas, npm install/uninstall, or any git command that changes state in the real repo (commit, add, checkout, stash, reset, restore, clean, push, merge, rebase, worktree). git log / show / diff / status are fine. A periodic checkpoint commit is made by the session that started you; ignore it.
- Do NOT touch: src/game/version.ts, CHANGELOG.md, STATE.md, AGENTS.md, src/game/news.ts, src/game/seasonPass.ts, app.json, package.json, docs/seasons-3-to-8.md, tools/die-preview/entry.tsx, or anything under hq/. Wiring the season into the calendar is somebody else's step; the two tests that wait for it (seasonRotation "pass-only but on no season" and seasonPass "the pass has the wrong number of dice") are EXPECTED to fail for your die and must be left failing.
- Use the scratch tools the playbook names (${S}/dice-shot.sh and ${S}/dice-tool/), always with USER_TAG set as told below so your bundles never collide with anybody else's. Pictures land in ${S}/proof/dice/.
- NO NEW SOUNDS, and an effect file may not import audio: the Bamboo "tok" and the circus drum-roll in the plan are left out. Player-facing words are American English ("armor"), short and plain, no long dashes. No emoji anywhere. Nothing scary: some players are five.
- David, who owns the game, deleted a season die the day it shipped because, in his words, he had "no idea what that even is". The test of a die is whether somebody who has not been told its name can say what it is from the picture at phone size. He has also said three times this week that he does not want anything to look "made by AI" (generic, evenly spaced, symmetrical, the same motif stamped six times) and that he wants things "more 3D". A die should have one clear idea, a pattern that really flows over the edges, and a rolling and a landing effect that can actually be SEEN on both a pale and a dark board at phone size (the playbook notes that two shipped effects are too faint: do not repeat that).
- Nothing may hide the colour on a face once the die has landed. That colour is how the game is played.`

const RESUME = (d) => `   THIS DIE WAS STARTED YESTERDAY AND ITS BUILDER WAS CUT OFF PARTWAY, with no report. It had written the die in a private copy and had already ported it into the working copy, unchecked: its own files (search src/dice and tests for "${d.id}") and its lines in the shared files (\`cd ${REPO} && git grep -n -i ${d.id} -- src tests tools\`). The old private copy is still at ${OLD}/dice-copy-${d.id}. It was made from a different checkout and the tools no longer point at it, so do NOT build, test or render in it; but compare this die's own files there with the ones in the working copy first (diff them) and bring over anything newer that the port missed. The old pictures are in ${OLD}/proof/dice/ (die-${d.id}-*.png): look at them to see how far it got, then render your own. Do NOT start again from nothing unless what is there is unusable. Go down the playbook's checklist and mark what exists, what is half done and what is missing, then take it all the way to "done". Because the die already lives in the working copy and its own files are nobody else's, you may finish it there directly instead of in a private copy; make a fresh private copy as the playbook describes only if you decide to rework it heavily. Hold what the first builder wrote to the same standard as your own work: it was never checked or reviewed, so expect slips, and change whatever is not good enough.
`

const BUILD_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    done: { type: 'boolean', description: 'true only if the die is complete, ported into the real repo, and its own tests pass there (the two expected calendar failures aside)' },
    own_files: { type: 'array', items: { type: 'string' } },
    shared_files_touched: { type: 'array', items: { type: 'string' } },
    technique: { type: 'string', description: 'how the pattern, the rolling effect and the landing effect are made; particle kind numbers used' },
    shell_color_check: { type: 'string', description: 'the body colour and its measured distance to the nearest face colour' },
    tests_run: { type: 'string', description: 'the exact command against the real repo and its pass/fail counts' },
    pictures: { type: 'array', items: { type: 'string' } },
    deviations_from_plan: { type: 'array', items: { type: 'string' } },
    repairs_to_others: { type: 'array', items: { type: 'string' } },
    known_weaknesses: { type: 'array', items: { type: 'string' }, description: 'what you would still improve; be honest' },
    summary: { type: 'string', description: 'at most 80 words' },
  },
  required: ['id', 'done', 'own_files', 'shared_files_touched', 'technique', 'shell_color_check', 'tests_run', 'pictures', 'deviations_from_plan', 'known_weaknesses', 'summary'],
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    verdict: { type: 'string', enum: ['ship', 'fix-then-ship', 'rebuild'] },
    blind_guess: { type: 'string', description: 'what the die looks like to somebody not told its name, written BEFORE reading the plan' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['must-fix', 'should-fix', 'nit'] },
          what: { type: 'string' },
          where: { type: 'string', description: 'file:line, or which picture and where in it' },
          evidence: { type: 'string' },
          suggested_fix: { type: 'string' },
        },
        required: ['severity', 'what', 'where', 'evidence', 'suggested_fix'],
      },
    },
    pictures: { type: 'array', items: { type: 'string' } },
    what_is_good: { type: 'string', description: 'one or two sentences, so the fixer does not break it' },
  },
  required: ['id', 'verdict', 'blind_guess', 'findings', 'pictures', 'what_is_good'],
}

const FIX_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    fixed: { type: 'array', items: { type: 'string' } },
    not_fixed: { type: 'array', items: { type: 'string' }, description: 'finding and the reason' },
    tests_run: { type: 'string' },
    pictures: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string', description: 'at most 60 words' },
  },
  required: ['id', 'fixed', 'not_fixed', 'tests_run', 'pictures', 'summary'],
}

const buildPrompt = (d) => `You are building ONE new season-pass die for the game Dice Battles: Color Rush: the **${d.name}** (skin id \`${d.id}\`), the level ${d.level} ${d.row}-row reward of the season "${d.season}".

1. Read the playbook, ALL of it, before writing anything: ${PB}. It was written yesterday from how the shipped season dice were built, its checklist was proven by building a throwaway die end to end, and it has the anchors, the rules with the test that checks each, the past mistakes, the particle-kind numbers reserved for your die (section 0), and a suggested technique for your die. Follow it step by step.
2. Your specification is the section "### ${d.name}" of ${REPO}/docs/seasons-3-to-8.md: the shell colour, the pattern, what it does while rolling, what it does where it lands, the colour notes and the blurb. David approved that plan. Build what it says; where it cannot be done as written, do the nearest thing that keeps its idea and report the deviation.
${d.resume ? RESUME(d) : ''}3. USER_TAG for every picture command: \`${d.id}\`.
${HOUSE_RULES}

WHAT "DONE" MEANS:
- Every step of the playbook's checklist is complete for \`${d.id}\` in the REAL repo: your own files, the shared lines, the tuning block, the blurb, the pass-tile line, the shelf-card painter, and your own test file registered in tests/run.ts.
- In the real repo \`npx tsc --noEmit\` shows no error in any file you wrote or any line you added, and the dice test files the playbook lists pass with your die in them (run them with the playbook's single-test command, never the full suite), the two expected calendar failures aside.
- You have rendered, and LOOKED AT with the Read tool, every view the playbook's picture tool makes (sheet, close, table, phone, roll, land, rest, and sink) and the effect views on BOTH a pale board and a dark one (the tool takes ARENA=...). Be your own harshest critic. Cover the name and ask what it is. Is the pattern continuous over every edge of the unfolded sheet? Does every side carry the design? Is the shell well clear of all six face colours (Red #cc2533, Blue #043fe0, Green #33cc6b, Yellow #ffe521, Purple #cc79fc, Orange #fc8403), with the measured distance? Can the rolling effect and the landing effect actually be seen at phone size, on pale and on dark? Is every face colour fully visible once landed? Is the shop/shelf card the right way up (the playbook found a shipped die whose card motifs are upside down)? Then improve it and render again. Expect to go round at least three times.
- Leave the standard pictures at ${S}/proof/dice/ (die-${d.id}-sheet.png, -close.png, -table.png, -phone.png, -roll.png, -land.png, -rest.png) rendered from the REAL repo, for the reviewer and for David.

Your final answer goes through the structured output and must be short and honest. If you ran out of road on something, say exactly what and where rather than calling it done.`

const reviewPrompt = (d, built) => `You are the independent REVIEWER of a new season-pass die in Dice Battles: Color Rush, skin id \`${d.id}\`. Another engineer has just built it. You did not build it and you owe it nothing: your job is to find what is wrong with it before the game's owner sees it. Do NOT edit any file in the repository; you report, a fixer acts.

STEP ZERO, BEFORE YOU READ ANYTHING ELSE ABOUT THIS DIE: render it and look. Run the picture tool described in section 5 of ${PB} (read only that section for now) with USER_TAG=review-${d.id} for the views "phone" and "table" of skin \`${d.id}\`, Read the PNGs, and write down in one sentence what this die looks like to somebody who has not been told what it is. That sentence is your "blind_guess". The owner deleted a previous season die the day it shipped because he had "no idea what that even is"; this is the test that would have caught it. Do not look at the plan or the die's name in the docs until you have written it.

Then read: the whole playbook ${PB} (sections 4 "The rules", 6 "Looking at the pictures", 7 "What went wrong before" and 9 especially), and the specification: this die is the **${d.name}** of the season "${d.season}", the section "### ${d.name}" of ${REPO}/docs/seasons-3-to-8.md.

The builder reported: ${JSON.stringify({ done: built.done, own_files: built.own_files, shared_files_touched: built.shared_files_touched, technique: built.technique, shell_color_check: built.shell_color_check, deviations_from_plan: built.deviations_from_plan, known_weaknesses: built.known_weaknesses, summary: built.summary })}
Treat that as claims to check, not as facts.

Do all of this:
1. RENDER YOUR OWN PICTURES of every view the tool makes (sheet, close, table, phone, roll, land, rest, sink), keeping USER_TAG=review-${d.id}, and the roll and land views on BOTH a pale board and a dark one (ARENA=...). If the tool's output names would overwrite the builder's pictures, copy yours aside under a name starting "r-". Render one SHIPPED pass die the same way for comparison (moon, sun or gingerbread). Read every PNG.
2. LOOK like the owner would. Does your blind guess match the plan? Is it one clear idea or a busy texture? Does the pattern really flow over every edge of the unfolded sheet, or do motifs stop at the edges or repeat identically on all six sides? Is it "made by AI" (even spacing, perfect symmetry, the same stamp everywhere) or does it look drawn? Does it hold up beside the shipped die? Can the rolling effect and the landing effect be SEEN at phone size on pale and on dark? Is each face colour completely visible and unmistakable once landed (Red #cc2533, Blue #043fe0, Green #33cc6b, Yellow #ffe521, Purple #cc79fc, Orange #fc8403), with nothing of the effect or the pattern sitting on it or near it in a similar colour? Is the shelf card the right way up?
3. CHECK THE PLAN line by line: shell colour, pattern, rolling, landing, colour notes, blurb (44 characters at most, American spelling). List what is missing or different, and whether the difference is a fair adaptation.
4. CHECK THE RULES in section 4 of the playbook one by one, with the command that checks each; measure the shell's distance from the six face colours yourself with the playbook's tool. Run the dice test files with the playbook's single-test command (never the full suite). The two EXPECTED failures are seasonRotation "pass-only but on no season" and seasonPass "the pass has the wrong number of dice". Confirm the die's own test file exists, is registered in tests/run.ts, and really tests this die.
5. READ THE CODE the builder added (their own files and their lines in the shared files; \`git diff\` and \`git status\` show them, though other builders' work is in the same diff, so filter by the id). Hunt for: anything allocated every frame, textures or geometries or materials created per throw and never cached or disposed, particle kind numbers outside this die's reserved range, effect numbers that are not in src/game/tuning.ts, an audio import in an effect file, an import cycle with patterns.ts, a web-only code path, an emoji, a copy-pasted block still carrying another die's name, a shared line that breaks another die.
6. Other builders are working in this checkout at the same time. A failure in a file or id that is not this die's (anything under src/arena, another die) is theirs: note it in one line and move on.

Report findings with a severity: "must-fix" (breaks a rule or a test, hides or imitates a face colour, cannot be told what it is, or the owner would reject it on sight), "should-fix" (clearly below the shipped dice, or an effect that cannot be seen), "nit". Give evidence a fixer can act on: the picture path and where in it, or file and line, and a concrete suggested fix. Do not pad. Verdict "rebuild" only if it cannot be rescued by fixes.`

const fixPrompt = (d, review) => `You are fixing a new season-pass die in Dice Battles: Color Rush after an independent review: the **${d.name}** (skin id \`${d.id}\`), season "${d.season}".

Read first: the playbook it was built from, ${PB}, and the specification, the section "### ${d.name}" of ${REPO}/docs/seasons-3-to-8.md. Then look at the current pictures in ${S}/proof/dice/ (die-${d.id}-*.png) so you know what you are starting from.

The reviewer's verdict was "${review.verdict}". Shown the die without being told what it is, the reviewer wrote: "${review.blind_guess}". If that is not what the plan says the die is, making it readable is the first job. What the reviewer said is good and must not be broken: ${review.what_is_good}

The findings, most serious first:
${JSON.stringify(review.findings.filter((f) => f.severity !== 'nit'), null, 1)}

Nits, to fix only where it is quick and safe:
${JSON.stringify(review.findings.filter((f) => f.severity === 'nit').map((f) => f.what + ' @ ' + f.where))}

Fix every "must-fix". Fix every "should-fix" unless you can show the reviewer was wrong or the fix would break something that matters more; say which and why. Check each claim against the code or a fresh picture before acting on it: the reviewer can be mistaken. The die already lives in the real repo, so you may edit its own files there directly (they are nobody else's); for shared files use small Edits read immediately before. After fixing, render the standard pictures again from the real repo with USER_TAG=${d.id} (sheet, close, table, phone, roll, land, rest, overwriting the old ones in ${S}/proof/dice/), the effect views on a pale and a dark board, LOOK at each with the Read tool, run \`npx tsc --noEmit\` and the dice test files with the playbook's single-test command, and only then report.
${HOUSE_RULES}`

async function lane(items, laneName) {
  const out = []
  for (const d of items) {
    const rec = { id: d.id, name: d.name, season: d.season, lane: laneName }
    const built = await agent(buildPrompt(d), { label: `build ${d.id}`, phase: 'Build', schema: BUILD_SCHEMA })
    if (!built) {
      rec.status = 'build-failed'
      out.push(rec)
      log(`${d.id}: the builder returned nothing; moving on`)
      continue
    }
    rec.build = { done: built.done, own_files: built.own_files, shared: built.shared_files_touched, technique: built.technique, shell: built.shell_color_check, deviations: built.deviations_from_plan, weaknesses: built.known_weaknesses, repairs: built.repairs_to_others || [], tests: built.tests_run, summary: built.summary }
    log(`${d.id}: built (${built.done ? 'done' : 'NOT done'}). ${built.summary}`)
    const review = await agent(reviewPrompt(d, built), { label: `review ${d.id}`, phase: 'Review', schema: REVIEW_SCHEMA })
    if (!review) {
      rec.status = 'unreviewed'
      out.push(rec)
      log(`${d.id}: the reviewer returned nothing; left unreviewed`)
      continue
    }
    const musts = review.findings.filter((f) => f.severity === 'must-fix').length
    const shoulds = review.findings.filter((f) => f.severity === 'should-fix').length
    rec.review = { verdict: review.verdict, blind_guess: review.blind_guess, must: musts, should: shoulds, nits: review.findings.length - musts - shoulds, findings: review.findings.filter((f) => f.severity !== 'nit').map((f) => `[${f.severity}] ${f.what} @ ${f.where}`) }
    log(`${d.id}: reviewed, ${review.verdict}: ${musts} must-fix, ${shoulds} should-fix. Blind guess: ${review.blind_guess}`)
    if (musts + shoulds === 0) {
      rec.status = 'clean'
      out.push(rec)
      continue
    }
    const fix = await agent(fixPrompt(d, review), { label: `fix ${d.id}`, phase: 'Fix', schema: FIX_SCHEMA })
    if (!fix) {
      rec.status = 'fix-failed'
      out.push(rec)
      continue
    }
    rec.fix = { fixed: fix.fixed, not_fixed: fix.not_fixed, tests: fix.tests_run, summary: fix.summary }
    rec.status = fix.not_fixed.length ? 'fixed-with-leftovers' : 'fixed'
    log(`${d.id}: ${rec.status}. ${fix.summary}`)
    out.push(rec)
  }
  return out
}

const lanes = await parallel([() => lane(LANES[0], 'A'), () => lane(LANES[1], 'B')])
return { dice: lanes.filter(Boolean).flat() }
