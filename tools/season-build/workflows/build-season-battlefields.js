export const meta = {
  name: 'build-season-battlefields',
  description: 'Build the ten unbuilt season-pass battlefields, two lanes, each item built, independently reviewed from pictures, then fixed',
  phases: [
    { title: 'Build', detail: 'one builder per battlefield, following the proven playbook' },
    { title: 'Review', detail: 'an independent reviewer renders its own pictures and tries to find what is wrong' },
    { title: 'Fix', detail: 'a fixer applies the review findings and re-renders' },
  ],
}

const S = '/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons-wt'
const REPO = '/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/season-wt'
const OLD = '/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons'
const PB = `${S}/arena-playbook.md`

const LANES = [
  [
    { id: 'lighthouse', name: 'Lighthouse Point', season: 'Rumble & Rain', level: 6, pitMode: 16, resume: true },
    { id: 'rainforest', name: 'Rainforest Falls', season: 'Rumble & Rain', level: 30, pitMode: 17, resume2: true },
    { id: 'joust', name: 'Jousting Field', season: 'Shield & Scale', level: 6, pitMode: 18 },
    { id: 'dragonpeak', name: "Dragon's Peak", season: 'Shield & Scale', level: 30, pitMode: 19 },
    { id: 'kitehill', name: 'Kite Hill', season: 'Wind & Wings', level: 6, pitMode: 20 },
  ],
  [
    { id: 'butterflyhouse', name: 'Butterfly House', season: 'Wind & Wings', level: 30, pitMode: 21, resume: true },
    { id: 'pandagrove', name: 'Panda Grove', season: 'Bamboo & Blossom', level: 6, pitMode: 22 },
    { id: 'lotuspond', name: 'Lotus Pond', season: 'Bamboo & Blossom', level: 30, pitMode: 23 },
    { id: 'bigtop', name: 'Big Top', season: 'Big Top & Boardwalk', level: 6, pitMode: 24 },
    { id: 'seasidefair', name: 'Seaside Fair', season: 'Big Top & Boardwalk', level: 30, pitMode: 25 },
  ],
]

const HOUSE_RULES = `
HOW THIS SESSION IS RUN (read carefully; these override the playbook only where they say so):
- THE WORKING COPY IS ${REPO}. That folder is what "the repo", "the real repo" and "this checkout" mean everywhere below and in the playbook, and every path in the playbook already points at it. Your shell does NOT start there: it starts in /home/user/Dice-battles-, which is the PUBLISHED game, and an automatic check runs the whole test suite on it at any moment. NEVER edit, create or render anything under /home/user/Dice-battles-/, and never run a typecheck, a test or a picture tool from it. Begin EVERY shell command with \`cd ${REPO} && ...\` (a cd does not carry over to your next command), and give the Read, Edit, Write, Grep and Glob tools full paths that start with ${REPO}/ (or ${S}/ for the tools and the pictures). If you ever find you changed something under /home/user/Dice-battles-/, put it back at once (for a file that already existed: \`git -C /home/user/Dice-battles- checkout -- <that one file>\`, allowed for this purpose only; delete a file you created there) and say so in your result.
- You work in this one working copy. THREE OTHER BUILDERS are working in it right now: one more battlefield builder and two dice builders. The playbook's rules for sharing the checkout are not optional: own files first, a compile-clean skeleton early, small Edits to shared files read immediately before each edit, never Write or reformat a shared file whole, insert at the playbook's stable anchors.
- If a typecheck, bundle or test fails on a file or an id that is not yours, another builder is mid-edit. Do not touch it. Wait a minute and run again. Only if it is still broken after ten minutes and is clearly a slip (a missing comma next to their block) may you make the smallest possible repair, and you must say so in your result.
- NEVER run: the full test suite (npx tsx tests/run.ts), npx expo export, eas, npm install/uninstall, or any git command that changes state (commit, add, checkout, stash, reset, restore, clean, push, merge, rebase, worktree). git log / show / diff / status are fine. A periodic checkpoint commit is made by the session that started you; ignore it.
- Do NOT touch: src/game/version.ts, CHANGELOG.md, STATE.md, AGENTS.md, src/game/news.ts, src/game/seasonPass.ts, app.json, package.json, docs/seasons-3-to-8.md, or anything under hq/. Wiring the season into the calendar is somebody else's step; the one test that waits for it (seasonRotation, "pass-only but on no season") is EXPECTED to fail for your item and must be left failing.
- Use the scratch tools the playbook names (${S}/arena-shot.sh and friends), always with USER_TAG set as told below, so your bundles never collide with anybody else's. Pictures land in ${S}/proof/.
- No new sounds. Player-facing words are American English, short and plain, no long dashes, nothing scary (some players are five), nothing tied to one religion. No emoji anywhere.
- David, who owns the game, has said three times this week that he does not want anything to look "made by AI": he means generic, symmetrical, evenly spaced, everything the same size and the same roundness, flat boxes standing in for things. He wants it to look like a person designed a specific place. He also asked for things to be "more 3D". A battlefield should have one clear idea you can name from the picture in two seconds, a landmark, uneven hand-placed props, and small specific details from that place.
- The game camera decides. Where the plan and the camera disagree (tall landmarks at the far end are cropped, scenery cannot react to the dice), follow section 7 of the playbook: fit the landmark to what the camera shows, and make "reacts when a die lands" a timed cycle.`

const RESUME = (a) => `   THIS BATTLEFIELD WAS STARTED YESTERDAY AND ITS BUILDER WAS CUT OFF PARTWAY, with no report. What it wrote is in the working copy already: its own files (search src/arena, assets/arenas and tests for "${a.id}") and its blocks in the shared files (\`cd ${REPO} && git grep -n -i ${a.id} -- src tests tools\`). Its last pictures are in ${OLD}/proof/ (arena-${a.id}-*.png): look at them to see how far it got, but they are old, so render your own before judging anything. Do NOT start again from nothing unless what is there is unusable. First go down the playbook's checklist and mark what exists, what is half done and what is missing; make the typecheck clean for this id; then carry on from there and take it all the way to "done". Hold what the first builder wrote to the same standard as your own work: it was never checked or reviewed, so expect slips, and change whatever is not good enough.
`

const RESUME2 = (a) => `   THIS BATTLEFIELD WAS ALREADY BEING BUILT WHEN THE PREVIOUS BUILDER WAS STOPPED (its usage limit ran out partway through), with no report. What it wrote is in the working copy already: its own files (search src/arena, assets/arenas and tests for "${a.id}") and its blocks in the shared files (\`cd ${REPO} && git grep -n -i ${a.id} -- src tests tools\`), and its pictures are in ${S}/proof/ (arena-${a.id}-*.png). Do NOT start again from nothing unless what is there is unusable. First go down the playbook's checklist and mark what exists, what is half done and what is missing; make the typecheck clean for this id; then carry on from there and take it all the way to "done". Hold what the first builder wrote to the same standard as your own work: it was never checked or reviewed, so expect slips, and change whatever is not good enough.
`

const BUILD_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    done: { type: 'boolean', description: 'true only if every checklist step is complete and your own tests pass (the expected seasonRotation failure aside)' },
    own_files: { type: 'array', items: { type: 'string' } },
    shared_files_touched: { type: 'array', items: { type: 'string' } },
    new_names: { type: 'string', description: 'structure, jail kind, mound kind, pit kind, prop kinds, pit shader mode used' },
    tests_run: { type: 'string', description: 'the exact command and its pass/fail counts' },
    pictures: { type: 'array', items: { type: 'string' }, description: 'absolute paths of the final pictures' },
    deviations_from_plan: { type: 'array', items: { type: 'string' } },
    repairs_to_others: { type: 'array', items: { type: 'string' } },
    known_weaknesses: { type: 'array', items: { type: 'string' }, description: 'what you would still improve; be honest' },
    summary: { type: 'string', description: 'at most 80 words' },
  },
  required: ['id', 'done', 'own_files', 'shared_files_touched', 'tests_run', 'pictures', 'deviations_from_plan', 'known_weaknesses', 'summary'],
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    verdict: { type: 'string', enum: ['ship', 'fix-then-ship', 'rebuild'] },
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
  required: ['id', 'verdict', 'findings', 'pictures', 'what_is_good'],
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

const buildPrompt = (a) => `You are building ONE new season-pass battlefield for the game Dice Battles: Color Rush: **${a.name}** (arena id \`${a.id}\`), the level ${a.level} Gold reward of the season "${a.season}".

1. Read the playbook, ALL of it, before writing anything: ${PB}. It was written yesterday from how the last season was built, every command in it was run and proven, and it has the checklist, the anchors, the rules with the test that checks each, the past mistakes and the size guide. Follow it step by step.
2. Your specification is the section "### ${a.name} · battlefield" of ${REPO}/docs/seasons-3-to-8.md: the look (floor, walls, towers, jail, retreat) with its colours, the props, the life file, the two hazards with the exact message, the lighting and the blurb. David approved that plan. Build what it says; where it cannot be done as written, do the nearest thing that keeps its idea and report the deviation.
${a.resume ? RESUME(a) : a.resume2 ? RESUME2(a) : ''}3. USER_TAG for every picture command: \`${a.id}\`. If, and only if, no existing pit shader mode can draw your pit and you add a new entry to PIT_MODES, its number must be exactly ${a.pitMode} (numbers are reserved per battlefield so two builders cannot pick the same one).
${HOUSE_RULES}

WHAT "DONE" MEANS:
- Every step of the playbook's checklist is complete for \`${a.id}\`, including the shop picture and your own test file tests/${a.id}.test.ts registered in tests/run.ts.
- \`npx tsc --noEmit\` shows no error in any file you wrote or any block you added.
- The test files the playbook lists for a battlefield pass with your id added (run them with the playbook's single-test command, not the full suite), the expected seasonRotation failure aside.
- You have rendered, and LOOKED AT with the Read tool, at least: the game-camera view, the "full" view with hazards and prisoners, the top-down view, a close view of the pit, of the mound and of the jail, the home-screen view, and the shop picture. Look hard and be your own harshest critic: does it read as ${a.name} in two seconds at phone size? Is the landmark in frame? Is the floor bright and plain enough that the six face colours (Red #cc2533, Blue #043fe0, Green #33cc6b, Yellow #ffe521, Purple #cc79fc, Orange #fc8403) and the dice read true on it? Are the strips beside the walls clear for the life? Is anything a flat grey box, or evenly spaced like a grid? Then improve it and render again. Expect to go round at least three times; the first render of every shipped board was not good enough.
- Leave the standard pictures at ${S}/proof/arena-${a.id}-game.png, -full.png, -top.png, -pit.png, -mound.png, -jail.png, -menu.png (use those tags) for the reviewer and for David.

Your final answer goes through the structured output and must be short and honest. If you ran out of road on something, say exactly what and where rather than calling it done.`

const reviewPrompt = (a, built) => `You are the independent REVIEWER of a new season-pass battlefield in Dice Battles: Color Rush: **${a.name}** (arena id \`${a.id}\`), season "${a.season}". Another engineer has just built it. You did not build it and you owe it nothing: your job is to find what is wrong with it before the game's owner sees it. Do NOT edit any file in the repository; you report, a fixer acts.

Read first: the playbook the builder followed, ${PB} (sections 4 "The rules", 6 "What went wrong before", 7 and 9 especially), and the specification, the section "### ${a.name} · battlefield" of ${REPO}/docs/seasons-3-to-8.md.

The builder reported: ${JSON.stringify({ done: built.done, own_files: built.own_files, shared_files_touched: built.shared_files_touched, new_names: built.new_names, deviations_from_plan: built.deviations_from_plan, known_weaknesses: built.known_weaknesses, summary: built.summary })}
Treat that as claims to check, not as facts.

Do all of this:
1. RENDER YOUR OWN PICTURES with USER_TAG=review-${a.id} and picture tags that start with "r-" (so you do not overwrite the builder's): the game camera, "full" with hazards and prisoners, top-down, close on pit, mound and jail, the home-screen view, and at least one extra angle of your own choosing. Also render one SHIPPED board the same way for comparison (twinklemarket or gingerbread) and look at both side by side. Read every PNG.
2. LOOK like the owner would. He has said repeatedly he does not want anything to look "made by AI": generic, symmetrical, evenly spaced, same-sized, flat boxes standing in for things; and he wants things "more 3D". Ask: can you name this place in two seconds from the game-camera picture at phone size? Is the plan's landmark visible in frame? Does it look as finished as the shipped board beside it? Are the props specific to this place and hand-placed? Is the floor bright and plain enough for the six face colours (Red #cc2533, Blue #043fe0, Green #33cc6b, Yellow #ffe521, Purple #cc79fc, Orange #fc8403) and the dice to read true? Does any large area of wall, floor or prop sit close to one of those six colours? Are the strips beside the walls clear? Is the jail readable as a jail, the pit as a hole you fall in, the mound as a bump? Is anything floating, clipping through something, z-fighting, or cut off by the camera?
3. CHECK THE PLAN line by line: floor, walls, towers, jail, retreat, each prop, each item of life, both hazards and the exact message text, lighting, blurb (44 characters at most). List what is missing or different, and whether the difference is a fair adaptation.
4. CHECK THE RULES in section 4 of the playbook one by one, with the command that checks each. Run the battlefield test files with the playbook's single-test command (never the full suite). The one EXPECTED failure is seasonRotation "pass-only but on no season". Confirm tests/${a.id}.test.ts exists, is registered in tests/run.ts, and actually tests this board rather than passing trivially.
5. READ THE CODE the builder added (their own files and their blocks in the shared files; \`git diff\` and \`git status\` show them, though other builders' work is in the same diff, so filter by the id and the new names). Hunt for: anything allocated every frame (new THREE.Vector3/Color/Matrix in a frame callback), textures or geometries created per render and never cached or disposed (this exact bug shipped once: see the playbook), life that keeps the frame loop awake against the rules, magic physics numbers outside src/game/tuning.ts, a web-only code path, an emoji, British spelling in player text, a copy-pasted block that still carries another board's name, a shared file left damaged for the other boards (run the playbook's wall audit and the shape tests for the shipped boards too).
6. Other builders are working in this checkout at the same time. A failure in a file or id that is not this battlefield's is theirs: note it in one line and move on.

Report findings with a severity: "must-fix" (breaks a rule or a test, looks broken, or the owner would reject it on sight), "should-fix" (clearly below the shipped boards), "nit". Give evidence a fixer can act on: the picture path and where in it, or file and line, and a concrete suggested fix. Do not pad: a short list of real problems beats a long list of maybes. Verdict "rebuild" only if it cannot be rescued by fixes.`

const fixPrompt = (a, review) => `You are fixing a new season-pass battlefield in Dice Battles: Color Rush after an independent review: **${a.name}** (arena id \`${a.id}\`), season "${a.season}".

Read first: the playbook it was built from, ${PB}, and the specification, the section "### ${a.name} · battlefield" of ${REPO}/docs/seasons-3-to-8.md. Then look at the current pictures in ${S}/proof/ (arena-${a.id}-*.png) so you know what you are starting from.

The reviewer's verdict was "${review.verdict}". What the reviewer said is good and must not be broken: ${review.what_is_good}

The findings, most serious first:
${JSON.stringify(review.findings.filter((f) => f.severity !== 'nit'), null, 1)}

Nits, to fix only where it is quick and safe:
${JSON.stringify(review.findings.filter((f) => f.severity === 'nit').map((f) => f.what + ' @ ' + f.where))}

Fix every "must-fix". Fix every "should-fix" unless you can show the reviewer was wrong or the fix would break something that matters more; say which and why. Check each claim against the code or a fresh picture before acting on it: the reviewer can be mistaken. After fixing, render the standard pictures again with USER_TAG=${a.id} and the tags game, full, top, pit, mound, jail, menu (overwriting the old ones in ${S}/proof/), LOOK at each with the Read tool, run \`npx tsc --noEmit\` and the battlefield test files with the playbook's single-test command, and only then report. If the pit needs a new PIT_MODES entry its number must be exactly ${a.pitMode}.
${HOUSE_RULES}`

async function lane(items, laneName) {
  const out = []
  for (const a of items) {
    const rec = { id: a.id, name: a.name, season: a.season, lane: laneName }
    const built = await agent(buildPrompt(a), { label: `build ${a.id}`, phase: 'Build', schema: BUILD_SCHEMA })
    if (!built) {
      rec.status = 'build-failed'
      out.push(rec)
      log(`${a.id}: the builder returned nothing; moving on`)
      continue
    }
    rec.build = { done: built.done, own_files: built.own_files, shared: built.shared_files_touched, names: built.new_names, deviations: built.deviations_from_plan, weaknesses: built.known_weaknesses, repairs: built.repairs_to_others || [], tests: built.tests_run, summary: built.summary }
    log(`${a.id}: built (${built.done ? 'done' : 'NOT done'}). ${built.summary}`)
    const review = await agent(reviewPrompt(a, built), { label: `review ${a.id}`, phase: 'Review', schema: REVIEW_SCHEMA })
    if (!review) {
      rec.status = 'unreviewed'
      out.push(rec)
      log(`${a.id}: the reviewer returned nothing; left unreviewed`)
      continue
    }
    const musts = review.findings.filter((f) => f.severity === 'must-fix').length
    const shoulds = review.findings.filter((f) => f.severity === 'should-fix').length
    rec.review = { verdict: review.verdict, must: musts, should: shoulds, nits: review.findings.length - musts - shoulds, findings: review.findings.filter((f) => f.severity !== 'nit').map((f) => `[${f.severity}] ${f.what} @ ${f.where}`) }
    log(`${a.id}: reviewed, ${review.verdict}: ${musts} must-fix, ${shoulds} should-fix`)
    if (musts + shoulds === 0) {
      rec.status = 'clean'
      out.push(rec)
      continue
    }
    const fix = await agent(fixPrompt(a, review), { label: `fix ${a.id}`, phase: 'Fix', schema: FIX_SCHEMA })
    if (!fix) {
      rec.status = 'fix-failed'
      out.push(rec)
      continue
    }
    rec.fix = { fixed: fix.fixed, not_fixed: fix.not_fixed, tests: fix.tests_run, summary: fix.summary }
    rec.status = fix.not_fixed.length ? 'fixed-with-leftovers' : 'fixed'
    log(`${a.id}: ${rec.status}. ${fix.summary}`)
    out.push(rec)
  }
  return out
}

const lanes = await parallel([() => lane(LANES[0], 'A'), () => lane(LANES[1], 'B')])
return { battlefields: lanes.filter(Boolean).flat() }
