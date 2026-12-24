/**
 * Every knob that affects how the dice FEEL, in one place.
 *
 * This file is the iteration surface for the dice-feel milestone: tweak,
 * reload in Expo Go, re-roll. Units are world units (1 die ≈ 0.9 units).
 * Gravity is deliberately much stronger than 9.82 — at dice scale, real
 * gravity feels floaty; snappy arcade gravity is what makes rolls read as
 * quick and physical.
 */
export const TUNING = {
  /** World-units size of a die cube. */
  dieSize: 0.9,

  /** Stronger-than-real gravity for snappy, weighty tumbles. */
  gravity: -34,

  physics: {
    /** Fixed physics timestep (s). */
    timeStep: 1 / 60,
    /** Max catch-up substeps per frame. */
    maxSubSteps: 4,
    dieMass: 1,
    /**
     * Low damping and a lively bounce: these are what make a roll look
     * like real dice. Raising them shortens rolls but the dice read as
     * tumbling through syrup, which is exactly how this drifted away from
     * feeling natural. Feel wins over the extra fraction of a second.
     */
    linearDamping: 0.08,
    angularDamping: 0.1,
    /** Die vs tray contact. */
    trayFriction: 0.24,
    trayRestitution: 0.42,
    /** Die vs die contact. */
    dieFriction: 0.1,
    dieRestitution: 0.5,
    sleepSpeedLimit: 0.3,
    sleepTimeLimit: 0.35,
  },

  tray: {
    /**
     * Inner playable area (x = width, z = depth toward the player).
     * Portrait-shaped on purpose: phone screens are tall and narrow, and the
     * camera auto-fits the whole arena (see src/demo/cameraFit.ts), so the
     * closer the arena's footprint matches a phone aspect, the bigger
     * everything renders.
     */
    innerWidth: 4.6,
    innerDepth: 9.2,
    wallHeight: 1.4,
    wallThickness: 0.5,
    /** Invisible ceiling so wild flicks never leave the camera view. */
    ceilingHeight: 6.5,
  },

  /** The jail pen attached behind the far castle wall where prisoners wait. */
  prison: {
    /** Pen width (x). Prisoners line up across it. */
    innerWidth: 4.4,
    /** Pen depth (z), extending away from the far wall. */
    depth: 1.6,
    /**
     * Height of the stone platform the pen sits on. Raised so the whole
     * prisoner figure is visible over the castle's far wall from the
     * near-top-down camera — at ground level the wall hid their bodies.
     */
    platformHeight: 1.15,
    /** Iron bar height around the pen. */
    barHeight: 1.15,
  },

  /**
   * The throw is the original one: the dice are picked up from wherever
   * they lie and tossed, and a flick sends them with the speed and
   * direction of your hand.
   *
   * Later versions launched every throw from a fixed spot at the player's
   * edge and metered its power. That is tidier and it is not how throwing
   * dice feels — the tidiness is what made it feel mechanical.
   */
  throw: {
    /** Tap: upward pop range. */
    tapUpMin: 7.5,
    tapUpMax: 10.5,
    /** Tap: random sideways scatter. */
    tapLateral: 3.2,
    /** Flick: gesture velocity (pt/ms) -> world velocity multiplier. */
    flickScale: 9,
    /** Flick: max horizontal world speed. */
    flickMaxSpeed: 14,
    /** Flick: fixed upward pop added to any flick. */
    flickUp: 6.5,
    /** Gesture speed (pt/ms) above which a release counts as a flick. */
    flickThreshold: 0.35,
    /**
     * A GRAZE is not a throw. A touch that lasted under `minTouchMs` AND
     * moved under `minTouchPx` is the back of a finger brushing the
     * screen on the way past — the second touch of a swipe made twice
     * too fast — and rolls nothing. Marc, 5 Nov 2026: "If someone swipes
     * twice too fast and doesn't even really touch it the second time it
     * automatically rolls the second time but it shouldn't." Both have to
     * hold: a fast flick is short but travels, and a deliberate press
     * stays put but lasts. The one exception is the first touch of a
     * round on an idle board, which is a tap however light (aim.ts,
     * isGraze; DiceDemoScreen.tsx, onPanResponderRelease).
     *
     * 60 ms is about four frames; a meant tap, even a child's, holds the
     * glass longer than that. 6 pt is under the width of a fingertip's
     * wobble, so a still finger qualifies and a flick never does.
     */
    minTouchMs: 60,
    minTouchPx: 6,
    /** Tumble: random angular speed per axis (rad/s). */
    spinMin: 8,
    spinMax: 24,
  },

  settle: {
    /** Both dice slower than this (linear + angular) counts as still. */
    speedThreshold: 0.28,
    /**
     * Frames of stillness before a roll is called. Short because the dice
     * are FROZEN the moment a roll is called, so the face read can never go
     * stale — that safety used to cost a full extra second of waiting.
     */
    stillFrames: 5,
    /**
     * A roll is called as soon as the dice are still, and they are FROZEN
     * at that instant so the face cannot change afterwards. That freeze is
     * what makes an early call safe, and it costs nothing in feel.
     *
     * There is no artificial damping here any more: bleeding velocity off
     * a rolling die to end the roll sooner is felt immediately as the dice
     * being grabbed.
     */
    maxRollMs: 2200,
    /** Absolute backstop if a die is somehow still moving at maxRollMs. */
    hardMaxRollMs: 3200,
    /**
     * The floor under every roll: dice must actually ROLL for this long
     * before a result may be read off them.
     *
     * This was the 24 Aug 2026 answer to David's "you're able to just spam
     * as fast as you can and get every color in only a matter of seconds",
     * and on 25 Aug he reported the same bug again: "they should have to
     * fully land for it to count as getting the color."
     *
     * He was right, and the suite had the proof in it the whole time —
     * hurried rolls measured median 650ms AND p95 650ms, exactly this
     * number, on every single roll. That is not what a floor looks like.
     * It was the DURATION of a spammed roll: the hurried path fired on the
     * first frame past the floor, so dice needing ~1500ms to come to rest
     * were read at 650 and snapped onto a face in mid-air. Trading one
     * frame for 650ms made the exploit slower, not gone.
     *
     * So the hurried early-exit is deleted (see `shouldCallRoll`) and a
     * roll now ends when the dice are at REST. This number goes back to
     * being what it claims to be: cover for a feather-light throw that
     * could satisfy `stillFrames` almost immediately. In ordinary play
     * nothing reaches it — the dice are still tumbling at 650ms.
     */
    minRollMs: 650,
    /*
      `queuedThrowDelayMs` (130) and `hurriedThrowDelayMs` (34) used to
      sit here: the pause after the dice landed before a tap that had
      arrived mid-roll was thrown by itself. Tapping early used to end the
      roll in flight (the bug above), then only shorten that pause, and
      since 5 Nov 2026 it does nothing at all — Marc: "If someone swipes
      twice too fast and doesn't even really touch it the second time it
      automatically rolls the second time but it shouldn't." A touch
      during a roll is ignored (DiceScene.tsx, throwAll), so there is no
      pause to tune. `hurriedSpeed` and `hurriedFlatness` went the same
      way earlier, when `isReadable` was deleted.
    */
    /**
     * Flat enough that the top face is unambiguous. 1 is square, 0.707 is
     * balanced on an edge, 0.577 on a corner.
     *
     * A die that has stopped is NOT automatically flat, which is easy to
     * assume and wrong: simulated rolls find dice resting motionless at
     * 0.62 — about 52 degrees, wedged against a wall or perched on an
     * obstacle. Stopped and flat are two different questions.
     *
     * NOTHING READS THIS SINCE 10 Sep 2026. Anything below the bar used
     * to be turned square before the result was shown, and David asked
     * for that to stop: "when a dice lands too close to the wall and
     * doesn't land flat, it teleports down to be flat, but don't make it
     * do that, just make it count whatever's on top". The number is kept
     * because putting the righting back is one line in DiceScene and
     * this is the line it would need.
     */
    flatEnough: 0.999,
  },

  haptics: {
    /**
     * Min impact velocity along contact normal to fire a tick + click.
     * Kept high so only meaty hits register — the full throw recording
     * already carries the roll sound; accents should be occasional.
     */
    collisionMinImpact: 3.0,
    /** Min ms between collision haptic ticks / click accents. */
    collisionCooldownMs: 130,
    /**
     * Min impact for the soft tap and squash when a die glances off the
     * bump (DiceScene). Lower than a full tick: the bump is the thing you
     * are trying to roll around, so touching it at all is worth a nudge.
     */
    moundMinImpact: 1.0,
  },

  /**
   * The Fire dice (src/dice/diceFire.ts): flames while they roll, and a
   * burst of steam when one goes under in the moat.
   *
   * David, 29 Sep 2026, after a preview page: "make a pair of dice that
   * are on fire ... and if it lands in the water, then it shows the fire
   * going out and smoke coming up."
   *
   * Everything here is looks, never rules. The fire has no body in the
   * physics world and nothing in settle.ts can see it, so no number on
   * this block can change what a roll counts.
   */
  fire: {
    /** Particle budget for flames and sparks, both dice together. */
    hotParticles: 700,
    /** Particle budget for smoke, steam and splash droplets. */
    softParticles: 520,
    /** Flames born per second per die at full heat, while tumbling. */
    flameRateMoving: 110,
    /** ...and once the die is still. A resting fire is a lower one. */
    flameRateStill: 90,
    /** Heat a still die burns at, where 1 is a die in flight. */
    stillHeat: 0.85,
    /** Seconds a flame lives, before the heat scales it. */
    flameLife: [0.4, 0.8] as const,
    /** Flame sprite size in world units at birth and at death. */
    flameSize: [0.66, 0.14] as const,
    /**
     * Upward pull on a flame, world units per second squared.
     *
     * Low. At 5.5 a flame had climbed two whole units — two dice
     * heights — before it died, so the fire rose off the die as a column
     * of faint dots and the die itself looked barely lit.
     */
    flameLift: 2,
    /** Upward speed a flame is born with, low and high. */
    flameRise: [0.5, 1.3] as const,
    /** How much of the die's own speed a new flame carries. Low, so the fire trails. */
    inherit: 0.12,
    /** Heat lost per second under water: 1 to out in under half a second. */
    quenchRate: 2.4,
    /** Seconds the pool keeps steaming after a die goes in. */
    steamSeconds: 4,
    /** Seconds a doused die keeps smoking once it is back on the board. */
    smoulderSeconds: 5,
    /** Scorch mark left where a burning die lands, as a width in world units. */
    scorchSize: 1.5,
  },

  /**
   * Scorch and frost left on the ground by the Fire and Ice dice
   * (src/dice/groundMarks.ts). David, 30 Sep 2026: "remove the char
   * after a few seconds".
   */
  marks: {
    /** How many can be on the ground at once; the oldest is reused. */
    capacity: 14,
    /** Seconds a mark stays at full strength... */
    holdSeconds: 2.5,
    /** ...and then takes to fade away. */
    fadeSeconds: 1.8,
  },

  /**
   * The Ice dice (src/dice/diceIce.ts): cold mist while they roll, frost
   * where they land, and a moat that freezes over with the die stuck
   * half out of it.
   *
   * David, 30 Sep 2026: "dice made of ice and when it touches the ground,
   * it freezes the ground around it a little bit and maybe freezes the
   * pond and you see it like half sticking out of the pond frozen."
   *
   * Looks only, like the fire. A die that freezes the pond still sinks
   * and is fished out on the same clock as any other die.
   */
  ice: {
    hotParticles: 360,
    softParticles: 520,
    /** Cold mist per second per die, tumbling and at rest. */
    mistRateMoving: 45,
    mistRateStill: 22,
    /** Sparkles per second per die. */
    glintRate: 7,
    /** Frost patch left where a die lands, as a width in world units. */
    frostSize: 1.35,
    /**
     * How far below the ice the centre of a frozen-in die sits. Zero is
     * exactly half in, half out; a little under reads as sunk in.
     */
    heldDepth: 0.06,
    /** Seconds the freeze takes to spread across the pond. */
    freezeSeconds: 0.35,
    /** Seconds the pond stays frozen, and then takes to thaw. */
    frozenSeconds: 5,
    thawSeconds: 1.5,
  },
  /**
   * The Neon die's light (diceNeon.ts), 20 Oct 2026. Looks only, like
   * Fire and Ice: none of this reaches the physics.
   */
  neon: {
    particles: 420,
    /** World units a die travels between two dots of its trail. */
    trailSpacing: 0.07,
    /** Seconds a trail dot glows before it is gone. */
    trailLife: 0.55,
    /** Dots in the ring of light where a die comes to rest. */
    landingRing: 36,
    /** How fast that ring spreads across the floor, units a second. */
    landingSpeed: 2.6,
    /*
      THE TUBES THEMSELVES move since 1 Nov 2026 (neonGlow.ts). David:
      "make it more interactive with moving details and stuff." A head
      of light chases round each tube, the whole tube breathes, its
      colour drifts, it stutters now and then like a real sign, the
      bends sparkle and the tube flares the moment the die lands. All of
      it on the GPU from one map painted once; none of it on the stickers.
    */
    /** Seconds the head of light takes to go once round the die. */
    pulseLapSeconds: 2.4,
    /** How sharply the light fades behind the head: bigger is a shorter tail (16 is about a third of a side). */
    pulseTail: 16,
    /**
     * How much light the head adds on top of the painted tube. Added in
     * linear light, where a little goes a long way: 1.4 turned the whole
     * tube white in the preview.
     */
    pulseGain: 0.9,
    /** How far out from the middle of a tube the light reaches, in texels. */
    pulseReach: 4,
    /** Seconds of one slow breath, and how far the tube dims and brightens (0.15 is 85% to 115%). */
    breathSeconds: 3.2,
    breathDepth: 0.15,
    /**
     * A real sign's stutter: every `flickerEvery` seconds there is a
     * `flickerChance` chance of one, lasting `flickerSeconds`, dipping
     * the tube to (1 - flickerDepth) three times. Never off, never a
     * strobe: the game is for five-year-olds.
     */
    flickerEvery: 4,
    flickerChance: 0.35,
    flickerSeconds: 0.36,
    flickerDepth: 0.42,
    /** Seconds for the pink to drift toward violet and the cyan toward blue and back, and how far. */
    driftSeconds: 11,
    driftAmount: 0.6,
    /** How near an edge of the die (share of a side) the tube sparkles, and how bright. */
    bendReach: 0.05,
    bendGain: 0.45,
    /** The flare when a die lands: how bright, and seconds to fade. */
    flareGain: 0.8,
    flareSeconds: 0.5,
  },
  /**
   * The Sun dice (diceSun.ts), season 2 of the pass, 21 Oct 2026: motes
   * of light rising off them as they roll, a sunburst where one lands,
   * and a warm pool of light on the floor under one at rest. Looks only,
   * like Fire and Ice: none of this reaches the physics.
   */
  sun: {
    particles: 520,
    /** Motes of light born per second per die, tumbling and at rest. */
    moteRateMoving: 40,
    moteRateStill: 14,
    /** Rays in the sunburst where a die lands, and how fast they fly out. */
    burstRays: 16,
    burstSpeed: 4.5,
    /** How strong the pool of light on the floor is under a resting die. */
    glowOpacity: 0.45,
  },
  /**
   * The Moon dice (diceMoon.ts), season 2: a halo of moonlight round
   * them, stardust trailing behind as they roll, and a ripple of
   * moonlight where one comes to rest. Looks only, like the rest.
   */
  moon: {
    particles: 420,
    /** World units a die travels between two grains of stardust. */
    trailSpacing: 0.1,
    /** Seconds a grain shines before it is gone. */
    trailLife: 0.9,
    /** Grains of stardust per second drifting off a die at rest. */
    driftRate: 6,
    /** Dots in the ripple of moonlight where a die comes to rest, and its speed. */
    rippleDots: 28,
    rippleSpeed: 1.8,
    /** How strong the moonlight on the floor is under a resting die. */
    glowOpacity: 0.22,
  },
  ocean: {
    /*
      THE OCEAN DICE DO SOMETHING since 4 Nov 2026. Marc: "do option c
      with the flowing water and splash" — the sea on the shell flows
      (oceanFlow.ts) and a die that lands throws a splash (diceOcean.ts).
      Of an earlier try: "once the water starts flowing, it's going off
      sync so fix that" — so every side of both dice reads ONE clock,
      wrapped to `flowSeconds`, and the picture repeats exactly once a
      period.
    */
    /** Seconds the sea takes to come round to the same picture: one swell and one chop along. */
    flowSeconds: 1.8,
    /** Particle budget for every droplet, both dice together. */
    particles: 360,
    /** Droplets in the ring thrown out when a die comes to rest. */
    splashDrops: 14,
    /** Droplets off a bounce on the way down, and off each die as it leaves the hand. */
    sprayDrops: 5,
    throwDrops: 8,
    /** Droplets and fine spray when a die goes under in the moat. */
    sinkDrops: 40,
    sinkMist: 12,
    /** A die that comes to rest again sooner than this after a splash only sprays: a wobble is not a second landing. */
    splashAgainSeconds: 0.6,
    /** The wet sheen on the board round a landed die: how strong, how wide (world units), and seconds to dry. */
    sheenOpacity: 0.35,
    sheenSize: 1.3,
    sheenSeconds: 0.5,
  },
  /**
   * The Gingerbread dice (diceGingerbread.ts), season 1 of the pass,
   * Sugar & Snow, 8 Nov 2026: crumbs falling off them as they roll, a
   * puff of icing sugar where one lands, and three crumbs that bounce
   * away. Looks only, like the rest.
   */
  gingerbread: {
    particles: 360,
    /** Crumbs shed per second by a tumbling die. */
    crumbRate: 22,
    /** Grains in the puff of sugar where a die lands. */
    puffCount: 18,
    /** Crumbs that bounce away from the landing. */
    bounceCrumbs: 3,
  },
  /**
   * The Snow Globe dice (diceSnowGlobe.ts), 9 Nov 2026: snow swirling
   * round the glass while a die tumbles, a flurry that rises and
   * settles where one lands, a few flakes drifting down the sides of
   * one at rest, and bubbles off the glass in the moat. Looks only.
   */
  snowglobe: {
    particles: 480,
    /** Flakes a second swirling round a tumbling die. */
    swirlRate: 48,
    /** How far out from the die's centre the swirl reaches, in die halves. */
    swirlReach: 1.45,
    /** Flakes in the flurry where a die lands. */
    flurryCount: 26,
    /** Flakes a second settling down the sides of a die at rest. */
    settleRate: 3,
    /** Bubbles off the glass when a die goes under. */
    bubbles: 9,
  },
  /**
   * The Thunder dice (diceThunder.ts, thunderGlow.ts), built 11 Dec 2026
   * for the season "Rumble & Rain": lightning that crackles along the
   * forks painted on the shell while a die rolls, a small bolt that
   * jumps off it at every strike, one flash on every fork where it
   * lands, and a small grey cloud that puffs out round its foot. Looks
   * only.
   */
  thunder: {
    particles: 200,
    /** Beats a second for each fork: on each one it may be struck. */
    strikesPerSecond: 2.5,
    /** How late into its beat a strike may start, as a share of the beat: uneven gaps crackle, even ones tick. */
    strikeJitter: 0.45,
    /** How far each fork's beats are set apart from the next fork's, in beats. */
    phaseSpread: 9.7,
    /** Seconds the light takes to run from a fork's root to its tips. */
    runSeconds: 0.05,
    /**
     * A struck fork stays full for `strikeHold` seconds and then fades,
     * at `fade` per second: at 12 it is all but gone a quarter of a
     * second after the strike, so the die is dark again before the
     * next one and each is SEEN. (The first build faded over a whole
     * beat, the forks were never dark, and six pictures of a rolling
     * die 0.08 s apart looked the same.)
     */
    strikeHold: 0.07,
    fade: 12,
    /** How quickly the bead of light at the head of a strike dies, per second, and how bright it is. */
    headFade: 40,
    headGain: 0.6,
    /** How fast a struck fork shimmers as it fades, in radians a second. */
    shimmer: 38,
    /** How many of a rolling die's beats are strikes, 0 to 1: the misses make it crackle rather than tick. */
    rollChance: 0.62,
    /** The same for a die at rest, and how bright those strikes are: a rare, faint flicker. */
    idleChance: 0.035,
    idleGain: 0.4,
    /** Seconds for the crackle to come up when a die starts rolling, and to die away when it stops. */
    riseSeconds: 0.12,
    calmSeconds: 0.5,
    /**
     * What a strike does to the shell: how much electric-blue light it
     * throws on the sky round its fork (out to FORK_REACH texels,
     * paintThunder.ts), how much white-blue close beside the line, how
     * much brighter it makes the cloud inside that light, and how white
     * it turns the fork itself.
     */
    bloomGain: 1.25,
    nearGain: 1.1,
    cloudStrike: 1.2,
    coreGain: 0.97,
    /**
     * A struck fork is FATTER than the quiet line painted under it: its
     * white heart takes in the nearest of its own light as well, from
     * where that light is `coreFrom` strong to where it is `coreTo`
     * (it is 1 on the middle of the line).
     */
    coreFrom: 0.38,
    coreTo: 0.62,
    /** The same for the landing flash, where every fork is alight at once: only a little fatter, so each stays a line. */
    flashFrom: 0.6,
    flashTo: 0.8,
    /**
     * The flash where a die lands: seconds to fade, how bright a second
     * die coming down while it fades may bring it back up to (1 would
     * be a second flash; this is the first one held a little longer),
     * the glow it puts close round every fork, how far it lifts the
     * dark sky, and how much brighter it makes the cloud at its peak.
     * The SKY STAYS DARK through it: with the cloud at 0.9 and the
     * forks' light spread wide, the die was a white cube for a third
     * of a second, "a block of ice in fog".
     */
    flareSeconds: 0.6,
    flareJoin: 0.55,
    flashGlow: 0.8,
    cloudLift: 0.02,
    cloudFlash: 0.5,
    /**
     * How pale the paint has to be before the shader takes it for
     * cloud, from "not at all" to "wholly": its brightness as the
     * shader sees it (0 black, 1 white). The dark sky is under 0.06,
     * the darker grey of the cloud 0.09 and its paler grey 0.2 and up.
     * And the white-blue the landing flash adds to cloud besides
     * brightening it, so its darkest grey lifts too.
     */
    cloudFrom: 0.05,
    cloudTo: 0.2,
    cloudWash: 0.04,
    /**
     * The bolt a rolling die throws each time one of its forks is
     * struck: how long it is at its longest and how wide, in world
     * units (a die is 0.9 across), how far it dips toward the floor
     * for every unit it runs outward, and the seconds it lasts.
     */
    boltLength: 1.25,
    boltWidth: 0.5,
    boltDip: 0.32,
    boltSeconds: 0.14,
    /** Sparks where that bolt ends, and how big one is when new. */
    sparks: 4,
    sparkSize: 0.15,
    /**
     * The grey cloud round the foot of a die that lands: how many puffs
     * it comes out in, the billows in each (a dark underside with a
     * pale crown on it), and how big the biggest billow is when new, in
     * world units. SMALL: the first one was a ring of sixteen balls
     * twice as wide as the die.
     */
    puffClumps: 3,
    puffBillows: 4,
    puffSize: 0.58,
    /**
     * How far a billow's pale crown sits toward the light from the
     * middle of its dark underside, in billow sizes. The crown is
     * nearly as big as the underside, so the dark shows as a shadow
     * down one side of the cloud and not as a ring round every billow
     * (which made each one a pebble).
     */
    crownLean: 0.13,
    /** Small billows of the same cloud left drifting where a die goes under. */
    sinkPuffs: 7,
  },
  /**
   * The Butterfly dice (diceButterfly.ts), the free-row die of the
   * season "Wind & Wings", 11 Dec 2026: a shimmer of wing dust off a
   * tumbling die, a puff of it where one lands, and two butterflies
   * that lift off the die there, flutter up and away, and fade. Looks
   * only, like the rest.
   */
  butterfly: {
    particles: 440,
    /** Grains of wing dust a second off a tumbling die. */
    dustRate: 170,
    /** The speed, in world units a second, at which a die sheds its full share of dust; slower, less. */
    dustFullSpeed: 2.5,
    /**
     * A die with its middle this near to where it lies at rest sheds only
     * from round its flanks, low, so that dust is never above its top. A
     * die tumbling along the floor on an edge or a corner rides up to
     * 0.33 high, so this is a little more.
     */
    dustSkirt: 0.4,
    /** Seconds for dust to be gone from over the top face of a die that has stopped: before the roll is called, five frames on. */
    dustClear: 0.07,
    /** How long the dust of a die that has all but stopped lasts, as a share of a fast die's: the shimmer is gone when the roll is read. */
    dustSlowLife: 0.45,
    /** Grains in the puff of dust round a die where it lands. */
    puffCount: 22,
    /** Butterflies that lift off each die where it lands. */
    flyers: 2,
    /** Seconds between one butterfly leaving a die and the next: they go one after the other. */
    flyerBeat: 0.3,
    /** How far a butterfly keeps from every other one in the air as it picks its way, in world units (a butterfly is 0.57 across). */
    flyerApart: 1.0,
    /** The length of a flying butterfly's forewing, in world units (a die is 0.9 across). Its wings span nearly twice that. */
    wing: 0.3,
    /** Seconds a butterfly flies before it has faded away. */
    flightSeconds: 1.65,
    /** How fast it leaves the die, in world units a second. */
    flightSpeed: 1.25,
    /** How high it climbs above where it left, in world units. */
    flightClimb: 1.5,
    /** Wing beats a second. */
    wingBeat: 6.5,
    /** Grains of dust that float off when a die goes under. */
    farewell: 8,
  },
  /**
   * The Bamboo dice (diceBamboo.ts), the level 12 Gold die of the season
   * "Bamboo & Blossom", 11 Dec 2026: a few bamboo leaves spinning off
   * behind a tumbling die, a handful kicked up where one lands, and a
   * ring of leaves that settles round one where it comes to rest. Looks
   * only, like the rest.
   */
  bamboo: {
    /** Leaves there are to draw with, for both dice together: a fixed handful, the oldest used again. */
    leaves: 44,
    /** The length of a leaf, in world units (a die is 0.9 across). */
    leafLength: 0.5,
    /** Leaves a second spinning off a die tumbling at full speed. */
    shedRate: 7,
    /** The speed, in world units a second, at which a die sheds its full share of leaves; slower, fewer. */
    shedFullSpeed: 3,
    /** Seconds a leaf that has spun off stays in the air before it has faded. */
    shedSeconds: 0.85,
    /** A die with its middle this near to where it lies at rest sheds low, from its trailing flank, so no leaf is thrown above its top. */
    shedSkirt: 0.4,
    /** Leaves kicked up round a die where it lands. */
    burstCount: 5,
    /** Leaves in the ring that settles round a die where it comes to rest. */
    ringCount: 8,
    /** How far out the ring lies, nearest and furthest, in die halves from the middle of the die. */
    ringNear: 1.65,
    ringFar: 2.15,
    /** Seconds a leaf takes to come down into the ring. */
    ringSettle: 0.55,
    /** Seconds the ring lies there, and seconds it takes to fade. */
    ringHold: 1.9,
    ringFade: 0.6,
    /** Leaves left floating where a die goes under. */
    farewell: 3,
  },
  /**
   * The Raindrop dice (diceRaindrop.ts), the free-row die of the season
   * "Rumble & Rain", 11 Dec 2026: a fine spray of drops flicked off a
   * tumbling die, and where one lands a ring of ripples that spreads out
   * on the floor, a crown of small drops thrown out low, and two big
   * drops that bounce up. Looks only, like the rest.
   */
  raindrop: {
    particles: 460,
    /** Drops a second flicked off a tumbling die at full speed. */
    sprayRate: 88,
    /** The speed, in world units a second, at which a die sheds its full share of spray; slower, less. */
    sprayFullSpeed: 2.5,
    /** How hard a drop is flicked out from the shell, in world units a second. */
    sprayKick: 2.7,
    /** A die with its middle this near to the floor sheds only from round its flanks, low, so no spray is above its top. */
    sprayLow: 0.4,
    /** The longest a drop of spray lasts, in seconds; it is gone sooner if it reaches the floor. */
    sprayLife: 0.55,
    /** Seconds for spray to be gone from over the top face of a die that has stopped: before the roll is called, five frames on. */
    sprayClear: 0.07,
    /** Rings of ripples that spread from where a die lands, one after another. */
    ripples: 3,
    /** Seconds between one ring leaving and the next. */
    rippleBeat: 0.13,
    /** Seconds a ring takes to spread and fade. */
    rippleSeconds: 0.9,
    /** How far a ring spreads, in world units from the middle of the die (a die is 0.9 across). */
    rippleReach: 1.6,
    /**
     * The rings there are to lay, used in turn. One die landing can have eight
     * out or waiting at once (three where it lands, one where it comes to
     * rest, and a small one for each of the two hops of its two big drops), so two dice
     * that land together need sixteen: with fewer, a ring still spreading on
     * the floor was taken for the next one and jumped (tests/diceRaindrop.test.ts).
     */
    rings: 16,
    /** Drops in the crown thrown out low round a die where it lands. */
    crown: 12,
    /** Big drops that bounce up off the floor where a die lands. */
    hops: 2,
    /** How fast a big drop leaves the floor, up, in world units a second. */
    hopSpeed: 2.5,
    /** How big a big drop is, in world units across. */
    hopSize: 0.23,
    /** Gravity on a drop, in world units a second a second. */
    gravity: 9,
    /** Drops thrown up when a die goes under. */
    farewell: 8,
  },
  /**
   * The Lotus dice (diceLotus.ts), "Bamboo & Blossom", 11 Dec 2026: a
   * few petals drifting off a tumbling die, and where it lands a lotus
   * that blooms open on the floor beside it, lies there and fades. Looks
   * only.
   */
  lotus: {
    /**
     * Petals there are to drift with, for both dice together: a fixed handful, the oldest used again.
     * Two dice thrown hard have up to 34 out at once; at 30, three a throw were cut off while still plain to see.
     */
    petals: 40,
    /** The length of a drifting petal, in world units (a die is 0.9 across). */
    petalLength: 0.38,
    /** Petals a second drifting off a die tumbling at full speed. */
    shedRate: 9,
    /** The speed, in world units a second, at which a die sheds its full share of petals; slower, fewer. */
    shedFullSpeed: 3,
    /** Seconds a petal that has drifted off stays in the air before it has faded. */
    shedSeconds: 1.5,
    /** A die with its middle this near to where it lies at rest sheds low, so no petal is thrown above its top. */
    shedSkirt: 0.4,
    /** Petals kicked up round a die where it lands. */
    burstCount: 5,
    /** Flowers that can be out at once for each die. */
    blooms: 2,
    /** The length of the biggest petal of a flower, in world units: the flower is about twice this across. */
    bloomLength: 0.46,
    /** Seconds a flower takes to open, seconds it lies open, and seconds it takes to fade. */
    bloomOpen: 0.5,
    bloomHold: 1.7,
    bloomFade: 0.7,
    /** A flower this near to a die that has come to rest is the one beside it: no other is opened. */
    bloomKeep: 1.5,
    /** Petals left floating where a die goes under. */
    farewell: 3,
  },
  /**
   * The Knight dice (diceKnight.ts, knightGlow.ts), built 13 Dec 2026
   * for the season "Shield & Scale": polished steel that catches the
   * light in flashes while a die rolls, each flash with a glint that
   * stands off the die for a moment; where it lands, a small spark of
   * gold struck off the floor at its foot, and a shine that runs once
   * round its gold belt. Looks only.
   */
  knight: {
    particles: 96,
    /** Beats a second: on each one the steel may catch the light. */
    glintsPerSecond: 3.2,
    /** How late into its beat a flash may start, as a share of the beat: uneven gaps are light, even ones a lighthouse. */
    glintJitter: 0.4,
    /** The share of beats on which a ROLLING die catches the light. */
    rollChance: 0.85,
    /** The share of beats on which a die AT REST does, and how strongly (1 is a rolling die's flash). */
    idleChance: 0.07,
    idleGain: 0.3,
    /** Seconds a flash takes to cross the die from one corner to the other. */
    sweepSeconds: 0.3,
    /** How wide the streak of light is, as a share of the die. */
    sweepWidth: 0.13,
    /** How much light a flash adds to the steel: to all of it, and more to the bright backs of the plates. */
    steelLift: 0.1,
    steelGain: 0.75,
    /** How far the middle of the streak is turned to white on polished steel. */
    steelCore: 0.8,
    /** How pale the paint has to be to count as polished: from none to all. */
    polishFrom: 0.1,
    polishTo: 0.45,
    /** Seconds for the flashes to come up when a die starts to roll, and to die away when it stops. */
    riseSeconds: 0.1,
    calmSeconds: 0.45,
    /** Seconds the shine takes to run once round the belt where a die lands. */
    lapSeconds: 0.8,
    /** How bright the head of the shine is, the tail behind it, and the lift of the whole belt while it runs. */
    shineGain: 1.15,
    shineTail: 0.5,
    beltLift: 0.22,
    /** A second die landing after this share of the lap sends the shine round again, so it has one of its own. */
    lapAgain: 0.4,
    /** Seconds a glint stands off a rolling die, and how big it is across, in world units (a die is 0.9). */
    glintSeconds: 0.26,
    glintSize: 0.95,
    /** Seconds the gold spark shows at the foot of a die that has landed, and how big it is across. */
    sparkSeconds: 0.34,
    sparkSize: 0.8,
    /** Flecks of gold thrown off the floor with it, and how big a fleck is. */
    flecks: 11,
    fleckSize: 0.085,
    /** Flecks of gold that drift off when a die goes under. */
    sinkFlecks: 8,
  },
  /**
   * The Dragon dice (diceDragon.ts, dragonGlow.ts), built 13 Dec 2026
   * for the season "Shield & Scale": scales that shift between emerald
   * and teal as a die turns, two thin wisps of smoke trailing behind it
   * while it rolls, and where it lands a smoke ring round its foot and
   * one shimmer rippling over the scales from corner to corner. Smoke,
   * never fire. Looks only.
   */
  dragon: {
    particles: 520,
    /** How far round the colours a scale goes between facing the eye and lying edge on to it, in radians. */
    viewTurn: 4.4,
    /** How far apart the scales are set from each other in the same colours, in radians. */
    ownTurn: 2.4,
    /** How fast the colours drift on a die at rest, in radians a second: slow, a hide breathing. */
    restTurn: 0.4,
    /** How much faster they drift while a die rolls, in radians a second. */
    rollTurn: 5,
    /** Seconds for the drift to quicken when a die starts rolling, and to slow again when it stops. */
    riseSeconds: 0.15,
    calmSeconds: 0.9,
    /** How far a scale is pushed between emerald and teal, 0 (the paint as it is) to 1. */
    hueGain: 0.95,
    /** A scale at its most emerald: the share of its painted red, green and blue that is kept. A deep forest green. */
    emeraldRed: 0.85,
    emeraldGreen: 0.9,
    emeraldBlue: 0.5,
    /** A scale at its most teal: the share of its red and green kept, and of its green added as blue. */
    tealRed: 0.65,
    tealGreen: 0.92,
    tealBlue: 0.32,
    /** The glint along the keel and tip of a scale leaning hard to teal. */
    glintGain: 0.16,
    /** Seconds the ripple of a landing takes from one corner of the die to the opposite one. */
    rippleSeconds: 0.8,
    /** How wide the band of the ripple is, as a share of the way across the die. */
    rippleWidth: 0.12,
    /** How far the ripple lifts the keel and tip of a scale toward pale mint, and the rest of it. */
    rippleGain: 0.75,
    rippleWash: 0.14,
    /** A second die landing winds the ripple back to this much left to run, and no further. */
    rippleJoin: 0.7,
    /** How far a die goes between one puff of a wisp and the next, in board units: an even thread at any speed. */
    wispGap: 0.07,
    /** Puffs a second from each wisp of a die that tumbles on the spot. */
    wispIdleRate: 9,
    /** The most puffs a wisp is given in one frame, however far the die jumped. */
    wispMostAFrame: 4,
    /** How far each wisp starts to one side of the die's path, and how far behind its middle, in die halves. */
    wispApart: 0.5,
    wispBehind: 1.15,
    /** How a wisp wavers from side to side as it is laid: how many radians a board unit, and how far, in board units. */
    wispWaver: 5.5,
    wispSway: 0.07,
    /** How big a puff of a wisp is when it is laid, in board units (a die is 0.9), and how long it lasts. */
    wispSize: 0.15,
    wispSeconds: 0.5,
    /** Seconds for smoke to be gone from over the top face of a die that has stopped: before the roll is called, five frames on. */
    wispClear: 0.07,
    /** Puffs in the smoke ring of one landing: enough to run together into one ring. */
    ringPuffs: 34,
    /** How big each is when the ring leaves the die, and how far out from its middle it starts, in die halves. */
    ringSize: 0.4,
    ringStart: 1.6,
    /** How fast the ring rolls outward, in board units a second, and how long it lasts. */
    ringSpeed: 1.25,
    ringSeconds: 0.85,
    /** How far the pale crown of a puff sits toward the light from its dark underside, in puff sizes. */
    crownLean: 0.13,
    /** Puffs off a die that goes under. */
    sinkPuffs: 7,
  },
  /**
   * The Kite dice (diceKite.ts), the level 12 Gold die of the season
   * "Wind & Wings", 13 Dec 2026: three ribbon tails that stream out
   * behind a die as it rolls and flutter, a gust of air on the floor
   * where it lands, and the ribbons let go with a flick where it comes
   * to rest. Looks only.
   */
  kite: {
    /** The pool of blown dust, for both dice: a gust uses fourteen puffs. */
    particles: 72,
    /** Ribbons to a die. */
    ribbons: 3,
    /** Points along one ribbon: the more, the smoother it bends. */
    ribbonJoints: 12,
    /** How long a ribbon is once it is drawn out, in world units (a die is 0.9 across). */
    ribbonLength: 1.25,
    /** How wide a ribbon's strip is: its bows are this wide, the ribbon between them about a third of it. */
    ribbonWidth: 0.2,
    /** How far behind the middle of the die the ribbons are tied, in die halves. */
    ribbonBehind: 1.12,
    /** How far apart the three are tied, in die halves: all but one knot. */
    ribbonSpread: 0.07,
    /** How hard each outer ribbon is drawn aside from straight behind the die, in ribbon links a link: the three fan out, wider as the die slows. */
    ribbonFan: 2.2,
    /** How long the two outer ribbons are, as a share of the middle one. */
    ribbonShorter: 0.8,
    /** How quickly the knot comes round behind a die that has changed its way: so much of the angle each second. */
    ribbonTurn: 10,
    /** How quickly a towed ribbon comes round to streaming straight out behind its die: so much of the way each second. */
    ribbonStream: 7,
    /** How far a towed ribbon droops, as a share of its own length. */
    ribbonSag: 0.18,
    /** How far the free end of a ribbon swings each way as it flutters. */
    flutter: 0.11,
    /** How fast it flutters, in radians a second. */
    flutterRate: 19,
    /** Seconds from a die coming to rest to its ribbons being gone. */
    settleSeconds: 0.8,
    /** How fast a ribbon that has been let go falls, in world units a second. */
    settleFall: 2.6,
    /** The flick as they are let go: how far it throws the ribbon aside, and how long it takes to run down it. */
    flick: 0.13,
    flickSeconds: 0.3,
    /** Seconds the ribbons lie where a die went under. */
    floatSeconds: 1.0,
    /** How far out from the die the gust spreads, in world units. */
    gustReach: 1.55,
    /** Seconds a gust lasts. */
    gustSeconds: 0.6,
    /** How far round a gust turns as it spreads, in radians. */
    gustSpin: 1.3,
    /** Seconds between the gust's two rings. */
    gustBeat: 0.07,
    /** Puffs of dust a gust blows out. */
    gustDust: 14,
    /** Seconds dust over the top of a die that has stopped is given to go. */
    dustClear: 0.07,
  },
  /**
   * The Big Top dice (diceCircus.ts), built 13 Dec 2026 for the season
   * "Big Top & Boardwalk": a trail of confetti behind a die while it
   * rolls, and a confetti pop where it lands. Three papers, rose, aqua
   * and sky. Silent. Looks only.
   */
  circus: {
    particles: 360,
    /** How far a die goes between one piece of the trail and the next, in board units: as thick at any speed. */
    trailGap: 0.08,
    /** Pieces a second off a die that tumbles on the spot. */
    trailIdleRate: 14,
    /** The most pieces the trail is given in one frame, however far the die jumped. */
    trailMostAFrame: 3,
    /** How far behind the middle of the die the trail starts, and how far to each side it spreads, in die halves. */
    trailBehind: 1.15,
    trailSpread: 0.9,
    /** How big a piece of the trail is, in board units (a die is 0.9), and how long it lasts. */
    trailSize: 0.18,
    trailSeconds: 0.8,
    /** How fast a piece of the trail comes to fall: paper, so slowly. */
    flutterFall: 2.6,
    /** Pieces in the pop where a die lands. */
    popCount: 44,
    /** How far out from the middle of the die the pop starts, in die halves: outside its foot. */
    popStart: 1.3,
    /** How fast the pop is thrown outward and upward, in board units a second, and what pulls it down again. */
    popSpeed: 2.3,
    popRise: 3.4,
    popFall: 6.5,
    /** How big a piece of the pop is, and how long it lasts: long enough to come down and lie on the floor a moment. */
    popSize: 0.21,
    popSeconds: 1.4,
    /** How strong the pop is for a die that slid to a stop and never landed: low, below its top. */
    popAtRest: 0.3,
    /** Seconds for paper to be gone from over the top face of a die that has stopped: before the roll is called, five frames on. */
    clearSeconds: 0.07,
    /** Pieces that drift off when a die goes under. */
    sinkPieces: 9,
  },
  /**
   * The Carousel dice (diceCarousel.ts, carouselGlow.ts), built 13 Dec
   * 2026 for the season "Big Top & Boardwalk": the ring of light bulbs
   * round every color chases while a die rolls and all light at once,
   * twinkling, where it lands; a string of lit bulbs hangs in the air
   * behind it, and a ring of them opens round its foot. Silent. Looks
   * only.
   */
  carousel: {
    /** The pool: an ordinary throw of two dice has well under two hundred sprites alight at once. */
    particles: 280,
    /** Whole cycles of the chase a second (four bulbs lit in turn is one cycle): while a die rolls, and while the dice lie still. */
    rollCycles: 2.2,
    idleCycles: 0.35,
    /** How bright the chase is while the dice lie still, as a share of a rolling die's. */
    idleGain: 0.6,
    /** Seconds for the chase to quicken when a die starts to roll, and to idle again when the dice stop. */
    riseSeconds: 0.12,
    calmSeconds: 0.5,
    /** A bulb's turn, as shares of a cycle: how long it takes to come up, how long until it starts to go, and how long going. */
    chaseRise: 0.08,
    chaseHold: 0.27,
    chaseFall: 0.18,
    /** How much darker than its paint the glass of a bulb is while it is not lit: while a die rolls, and while the dice lie still. */
    darkGlass: 0.72,
    darkAtRest: 0.38,
    /** How much of its light a lit bulb throws on the paint round it. */
    thrownGain: 0.8,
    /** Seconds every bulb stays lit where a die lands, and the share of that over which they fade at the end. */
    flareSeconds: 1.4,
    flareTail: 0.4,
    /** What a second die landing holds the lights up to, of a whole lighting-up. */
    flareJoin: 0.7,
    /** The twinkle of a bulb lit by a landing: how fast (radians a second), and how far it dips. Never off. */
    twinkleRate: 15,
    twinkleDepth: 0.4,
    /** How far behind the die its string of lights is towed, in die halves: clear of the die. */
    trailLine: 1.5,
    /** How far apart the bulbs of the string hang, in board units (a die is 0.9), and the most hung in one frame. */
    trailGap: 0.26,
    trailMostAFrame: 3,
    /** How long a bulb of the string hangs, in seconds. */
    trailSeconds: 0.9,
    /** How big a bulb is, in board units, and how much of that is its white heart. */
    bulbSize: 0.24,
    heartShare: 0.72,
    /** Bulbs in the ring where a die lands. */
    ringCount: 12,
    /** How far out from the middle of the die the ring starts, in die halves: outside its foot. And how high off the floor. */
    ringStart: 1.5,
    ringHeight: 0.12,
    /** How fast the ring opens, in board units a second, and what slows it. */
    ringSpeed: 1.5,
    ringDrag: 2.6,
    /** How big a bulb of the ring is, and how long the ring lasts. */
    ringSize: 0.26,
    ringSeconds: 0.9,
    /** How strong the ring is for a die that slid to a stop and never landed. */
    ringAtRest: 0.3,
    /** Seconds for a bulb to be gone from over the top face of a die that has stopped: before the roll is called, five frames on. */
    clearSeconds: 0.07,
    /** Bulbs that drift off when a die goes under. */
    sinkBulbs: 6,
  },
  /**
   * The Penguin dice (dicePenguin.ts), a coin-shop dice of 14 Dec 2026:
   * a light frost. A little snow off a tumbling dice with a glint in it
   * now and then, a small puff and a few chips of ice where one lands,
   * nothing at rest. Kept small: it is a shop dice. Looks only.
   */
  penguin: {
    particles: 220,
    /** Flakes of snow a second off a tumbling dice. */
    snowRate: 26,
    /** Glints a second among them. */
    glintRate: 7,
    /** How far out from the dice's center the snow is born, in dice halves. */
    reach: 1.35,
    /** Flakes in the puff where a dice lands. */
    puffCount: 26,
    /** Chips of ice thrown out low where a dice lands. */
    chipCount: 14,
    /**
     * How many times the Snow Globe's flake a flake and a chip are. White
     * snow on the castle's pale flagstones was close to nothing at phone
     * size, so these are few and big rather than many and fine.
     */
    snowSize: 1.5,
    /** Seconds for snow to be gone from over the top face of a dice that has stopped: before the roll is called, five frames on. */
    clearSeconds: 0.07,
    /** Glints off the ice when a dice goes under. */
    farewell: 6,
  },
  /**
   * The Ice Cream dice (diceIceCream.ts), a coin-shop dice of 14 Dec
   * 2026: sprinkles. A few shaken off a tumbling dice, a scatter of them
   * thrown out low around its foot where one lands, nothing at rest.
   * Kept small: it is a shop dice. Looks only.
   */
  icecream: {
    particles: 200,
    /** Sprinkles a second off a tumbling dice. */
    shakeRate: 22,
    /** How far out from the dice's center a sprinkle is shaken off, in dice halves. */
    reach: 1.4,
    /** Sprinkles in the scatter where a dice lands. */
    scatterCount: 34,
    /** How fast the scatter is thrown outward, and upward, in board units a second: low, never as high as the top of a dice. */
    scatterSpeed: 1.9,
    scatterRise: 2.1,
    /** What pulls a sprinkle down again. */
    fall: 6.5,
    /** How long a sprinkle of the scatter lasts: long enough to come down and lie on the floor a moment. */
    scatterSeconds: 1.2,
    /** How big a sprinkle is, in board units (a dice is 0.9): big enough to see on a phone. */
    size: 0.15,
    /** Seconds for a sprinkle to be gone from over the top face of a dice that has stopped: before the roll is called, five frames on. */
    clearSeconds: 0.07,
    /** Sprinkles that float off when a dice goes under. */
    farewell: 6,
  },
  /**
   * The Fireworks dice (diceFireworks.ts), the New Year's holiday dice
   * of 14 Dec 2026: a small burst of gold, silver, pink and teal sparks
   * thrown out low around its foot where one lands, and nothing in the
   * air or at rest. Kept smaller than the Ice Cream's. And since 15 Dec
   * 2026 the bursts painted on its shell brighten and fade in turn
   * (fireworksGlow.ts). Looks only.
   */
  fireworks: {
    particles: 160,
    /** Sparks in the burst where a dice lands. */
    burstCount: 30,
    /** How fast the burst is thrown outward, and upward, in board units a second: low, never as high as the top of a dice. */
    burstSpeed: 2.3,
    burstRise: 1.7,
    /** What pulls a spark down again. */
    fall: 4.5,
    /** How long a spark lasts: it arcs over and is gone. */
    burstSeconds: 0.75,
    /** How big a spark is, in board units (a dice is 0.9): big enough to see on a phone. */
    size: 0.15,
    /** Seconds for a spark to be gone from over the top face of a dice that has stopped: before the roll is called, five frames on. */
    clearSeconds: 0.07,
    /** Sparks that float off when a dice goes under. */
    farewell: 6,
    /**
     * The painted bursts brighten and fade in turn (fireworksGlow.ts),
     * "lit from within". Whole rounds a second (every burst has one turn
     * a round): while the dice lie still, and while one rolls.
     */
    glowIdleCycles: 0.16,
    glowRollCycles: 0.8,
    /** How bright a burst's added light is between its turns, of its brightest: while the dice lie still, and while one rolls. */
    glowIdle: 0.3,
    glowRoll: 0.7,
    /** A burst's turn, as shares of a round: how long it takes to come up, how long until it starts to go, and how long going. Up fast and away slowly, as a shell is. */
    glowRise: 0.1,
    glowHold: 0.18,
    glowFall: 0.5,
    /** How much light the glow adds at a burst's brightest, over the paint. */
    glowGain: 1.15,
    /** Seconds for the round to quicken when a dice starts to roll, and to idle again when the dice stop. */
    glowRiseSeconds: 0.15,
    glowCalmSeconds: 0.8,
    /** The finale where a dice lands: every burst at its brightest at once, for this long, fading over the last share of it. One a throw. */
    flareSeconds: 1.3,
    flareTail: 0.6,
    /** What a second dice landing holds the finale up to. */
    flareJoin: 0.7,
  },
  /**
   * The Rocket dice (diceRocket.ts), a coin-shop dice of 14 Dec 2026:
   * exhaust. A thin trail of amber sparks and a little smoke behind a
   * tumbling dice, a puff of exhaust blown out low around its foot where
   * one lands, nothing at rest. Kept small: it is a shop dice. Looks only.
   */
  rocket: {
    particles: 200,
    /** Sparks a second off a tumbling dice. */
    sparkRate: 40,
    /** Wisps of smoke a second among them. */
    smokeRate: 12,
    /** How far out from the dice's center the trail is born, in dice halves. */
    reach: 1.35,
    /** How big a spark is, in board units (a dice is 0.9): big enough to see on a phone. */
    sparkSize: 0.14,
    /** How big a wisp of the trail grows. */
    wispSize: 0.26,
    /** Puffs of exhaust around the foot of a dice where it lands, and how fast they are blown outward. */
    puffCount: 28,
    puffSpeed: 1.5,
    /** How big a puff is when it is born, and how big it grows: lower than a dice is tall. */
    puffStart: 0.27,
    puffSize: 0.54,
    /** Sparks thrown out low where a dice lands, how high they are tossed, and what pulls them down. */
    sparkCount: 14,
    sparkRise: 2.0,
    fall: 6.5,
    /** Seconds for exhaust to be gone from over the top face of a dice that has stopped: before the roll is called, five frames on. */
    clearSeconds: 0.07,
    /** Wisps of steam when a dice goes under. */
    farewell: 6,
  },
  /**
   * The Coral dice (diceCoral.ts), August 2027, the season "Reef & Deep":
   * bubbles streaming off a tumbling die, and a puff of sand with a ring
   * of rising bubbles where one lands. Looks only.
   */
  coral: {
    particles: 420,
    /** Bubbles a second shed by a tumbling die. */
    shedRate: 34,
    /** Grains in the puff of sand where a die lands. */
    sandCount: 16,
    /** Bubbles in the ring that rises where a die lands. */
    ringBubbles: 9,
  },
  /**
   * The Jellyfish dice (diceJellyfish.ts), August 2027, the season "Reef &
   * Deep": motes of living light drifting off a tumbling die, a pulse of
   * light and a few rising motes where one lands. Looks only.
   */
  jellyfish: {
    particles: 420,
    /** Motes a second shed by a tumbling die. */
    shedRate: 30,
    /** Motes that rise where a die lands. */
    moteCount: 12,
  },
  clockwork: {
    particles: 420,
    /** Brass sparks a second shed by a tumbling die. */
    shedRate: 30,
    /** Sparks that fly where a die lands. */
    moteCount: 12,
  },
  chalk: {
    particles: 420,
    /** Puffs of chalk dust a second shed by a tumbling die. */
    shedRate: 30,
    /** Puffs of dust that rise where a die lands. */
    moteCount: 14,
  },
  scarecrow: {
    particles: 420,
    /** Wisps of straw a second shed by a tumbling die. */
    shedRate: 30,
    /** Wisps that fly up where a die lands. */
    moteCount: 14,
  },
  ghost: {
    particles: 420,
    /** Wisps of light a second shed by a tumbling die. */
    shedRate: 30,
    /** Wisps that rise where a die lands. */
    moteCount: 14,
  },
  nugget: {
    particles: 420,
    /** Glints of gold a second shed by a tumbling die. */
    shedRate: 30,
    /** Glints that fly up where a die lands. */
    moteCount: 14,
  },
  sheriff: {
    particles: 420,
    /** Puffs of trail dust a second shed by a tumbling die. */
    shedRate: 30,
    /** Puffs that rise where a die lands. */
    moteCount: 14,
  },
  knit: {
    particles: 420,
    /** Wisps of fluff a second shed by a tumbling die. */
    shedRate: 30,
    /** Wisps that puff up where a die lands. */
    moteCount: 14,
  },
  snowman: {
    particles: 420,
    /** Flakes of snow a second shed by a tumbling die. */
    shedRate: 30,
    /** Flakes that puff up where a die lands. */
    moteCount: 14,
  },
  /**
   * The target spot (src/game/targetSpot.ts), TestFlight only for now.
   * David, 8 Dec 2026: "Build the target spot idea just for TestFlight".
   * A die that comes to rest with its centre inside the ring is wild.
   */
  /**
   * The dice behind the home screen (src/game/menuScenes.ts). Looks only.
   */
  menuScene: {
    /**
     * How much bigger the dice are drawn behind the home screen. The
     * battle camera fits the whole courtyard, which makes a die about a
     * tenth of the screen wide: right for throwing, small for a picture.
     */
    scale: 1.5,
    /** How far down the screen the board is slid, as a share of its height. */
    viewDown: 0.085,
    /** The scene's middle stays within this far of the centre line. */
    halfWidth: 0.3,
    /** Nearest the jail, and nearest the player, the middle may sit. The
     *  home menu covers the board from about z = -1 towards the player. */
    farZ: -3.85,
    nearZ: -3.4,
    /** Kept between a die's middle and the hill or the pond. */
    dieRoom: 1.0,
    tries: 40,
  },

  targetSpot: {
    /** Ring radius on the floor. A die is 0.9 across. */
    radius: 0.62,
    /** Keep the whole ring this far inside the walls. */
    wallMargin: 0.35,
    /** Nearest the ring's centre may be to the dice's starting line. */
    farthestZ: 0.9,
    /** Clear space kept round the mound and the moat. */
    hazardMargin: 0.25,
    /** How many random spots to try before taking the roomiest. */
    tries: 40,
    /** Seconds per glow pulse. */
    pulseSeconds: 1.4,
  },
} as const;

/**
 * HOW LONG A BATTLE LASTS: two and a half minutes.
 *
 * David, 1 Nov 2026: "Add a two minute thirty second timer and if the
 * game doesn't finish by then it is a tie if the score is tied, or a win
 * for whoever is winning at that moment."
 *
 * The clock starts when the round does (after "BATTLE!"), not when Play
 * is pressed, so the matchmaking reveal and the countdown cost nobody
 * any time. The rules that read it are in src/game/battleTimer.ts. The
 * friendly-battle server keeps its own copy of this number
 * (hq/src/lib/battleClock.ts, which cannot import from the game), and
 * tests/battleTimer.test.ts fails if the two ever disagree.
 */
export const BATTLE_TIME_MS = 150_000;

/**
 * The last stretch of the clock, which turns red and ticks once a second
 * so nobody is surprised when it runs out. Ten seconds: long enough to
 * notice and roll once or twice more, short enough not to nag.
 */
export const BATTLE_FINAL_MS = 10_000;

/**
 * How long "Time's up!" stays on its own before the result replaces it.
 * Long enough to read and to understand why the battle stopped; short
 * enough that nobody wonders whether the game has frozen.
 */
export const TIME_UP_PAUSE_MS = 1_600;
