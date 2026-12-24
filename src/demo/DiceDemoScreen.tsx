import { Canvas } from '@react-three/fiber/native';
import * as Haptics from 'expo-haptics';
import type { WebGLRenderer } from 'three';
import { BoardShot, captureBoard, rememberView } from '../share/boardShot';
import { composeWinCard } from '../share/composeCard';
import { readyForReset } from '../share/glReset';
import { cardLines, ShareResult } from '../share/shareCard';
import { shareCardFile } from '../share/shareWin';
import { discardShareFiles } from '../share/tempFiles';
import { ShareSheetState, ShareWinSheet } from './ShareWinSheet';
import { MoreFromStudio } from './MoreFromStudio';
import { StatusBar } from 'expo-status-bar';
import { paidSkinWhere } from '../game/products';
import { withRotation } from '../game/cupRotation';
import { arenaBlurb, dieBlurb } from '../game/itemBlurbs';
import { scoreboardFit } from '../game/scoreboardFit';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  GestureResponderEvent,
} from 'react-native';
import { Text } from '../ui/Text';
import { ArenaId, ARENAS } from '../arena/arenas';
import { obstacleLook } from '../arena/obstacleLooks';
import { beginRound, seedFromText } from '../arena/roundClock';
import {
  activeArena,
  activeSkin,
  ARENA_UNLOCKS,
  equipArena,
  equipSkin,
  ARENA_ORDER,
  isArenaUnlocked,
  keepPassArenas,
  keepRaisedRungs,
  refundRetiredDice,
  isSkinUnlocked,
  getLoadout,
  loadLoadout,
  ARENA_PRICES,
  PAID_ARENAS,
  PRIZE_ARENAS,
  arenaKey,
  coinShopItemIds,
} from '../game/loadout';
import { countCue, initAnnouncer, playCue, stopAnnouncer, VoiceCue } from '../audio/announcer';
import {
  AudioSettings,
  getAudioSettings,
  loadAudioSettings,
} from '../audio/settings';
import {
  initSounds,
  playCheer,
  playClick,
  playEquip,
  playFanfare,
  playPurchase,
  playThrow,
  setBattleMusicClock,
  setMusicIntensity,
  setMusicScene,
} from '../audio/sounds';
import {
  AI_DIFFICULTIES,
  AiDifficultyId,
  AiOpponent,
  pickOpponent,
  rollAiDice,
} from '../game/ai';
import {
  EMPTY_LAYOUT,
  generateObstacleLayout,
  obstacleHint,
  ObstacleLayout,
} from '../game/obstacles';
import { sync as syncGameCenter } from '../game/gameCenter';
import {
  applyMatchResult,
  notePlayed,
  setTrophies as writeTrophies,
  getProgress,
  markCheated,
  loadProgress,
  nextTier,
  setUnlockAll as persistUnlockAll,
  TIERS,
  tierLabel,
  TROPHY_STAKES,
  setTournamentState,
  setSeasonState,
  setQuestState,
} from '../game/progress';
import { chooseQuest, countQuestBattle, questDoneWords, QuestState } from '../game/quests';
import { ColorDef, PRISONER_COLORS, PrisonerColorId } from '../game/colors';
import {
  laneOf,
  opponentColors,
  makeUnits,
  MODE_ORDER,
  MODES,
  ModeId,
  PrisonerUnit,
  Station,
} from '../game/modes';
import { TUNING } from '../game/tuning';
import { adStatus, initAds, noteGameFinished, showAdIfDue } from '../game/ads';
import { hasEntitlement,
  goldPassUnlocked, hasGoldPass, initPurchases, noteTesterModeChanged, onPurchaseGranted, onPurchasesChanged } from '../game/purchases';
import { lookupCode } from '../game/secretCodes';
import {
  equippedDieKeys,
  prioritiseShelfPictures,
  shelfPaintOrder,
  warmAllDieFaces,
  warmDicePreviews,
} from '../dice/warmPreviews';
import { previewJobs, previewPainted, previewScene } from '../dice/previewLoad';
import { tierItem } from '../game/tierItem';
import { runLaunchWarm } from '../dice/launchWarm';
import { loadShelfPictures, saveShelfPictures } from '../dice/shelfStore';
import { loadKeptTextures, saveKeptTextures } from '../dice/keptTextures';
import { backgroundSliceMs, fromList, LOAD_SLICE_MS, pausedForPopup, runSliced } from '../dice/slicedPaint';
import { launchSettled, onLaunchChange, reportStep } from '../game/launchReady';
import { inventoryDice } from '../game/inventoryRules';
import { warmAllArenaTextures } from '../arena/warmArenas';
import { useAppActive } from '../game/useAppActive';
import { oneFromWinning } from '../game/musicIntensity';
import { GLASS, GROUND_TITLE, MIN_TAP, SHAPE, THEME, TYPE } from '../ui/theme';
import { GAME_VERSION } from '../game/version';
import { FLIGHT_SECONDS } from '../game/flight';
import { flickFromGesture, isGraze, TouchSample, velocityFromSamples } from '../game/aim';
import {
  awardCoins,
  buyWithCoins,
  getWallet,
  setCoins as writeCoins,
  clearPurchases,
  loadWallet,
} from '../game/currency';
import { DEFAULT_SKIN_ID, RETIRED_DICE_REFUNDS, skinById, STORE_SKINS } from '../game/diceSkins';
import { DiceScene, SceneControls } from './DiceScene';
import { InventoryScreen } from './InventoryScreen';
import { LeaderboardScreen } from './LeaderboardScreen';
import { FriendsScreen } from './FriendsScreen';
import { codeFromLink } from '../game/inviteLink';
import { DICE_SKINS } from '../game/diceSkins';
import { Identity, loadIdentity } from '../game/playerIdentity';
import {
  answerChallenge,
  askRematch,
  fetchChallenges,
  pulseBattle,
  sameChallenges,
  sendChallenge,
  type BattleHandle,
  type ChallengeState,
} from '../game/battlesApi';
import {
  BATTLE_SYNC_MS,
  CHALLENGE_POLL_MS,
  OUTGOING_POLL_MS,
  POPUP_MS,
  coloursAdded,
  localWaitOver,
  noShowLine,
  rivalProgressCallout,
  sameColours,
  secondsLeft,
  topChallenge,
  type Challenge,
} from '../game/friendlyBattle';
import {
  REMATCH_MISSES,
  REMATCH_WINDOW_MS,
  isRematchOf,
  rematchButtonLabel,
  whyRematchGone,
} from '../game/rematch';
import { ChallengeBanner } from './ChallengeBanner';
import { StoreScreen } from './StoreScreen';
import { TwoPlayerScreen } from './TwoPlayerScreen';
import { VolumeSliders } from './VolumeSlider';
import { BattleMenu } from './BattleMenu';
import { MenuIcon } from '../ui/Icon';
import {
  BattleMenuKind,
  leaveWords,
  menuNote,
  menuShowsIn,
  menuTitle,
  pausesBattle,
  runsALossEnds,
  whereLine,
} from '../game/battleMenu';
import { BugReportModal } from '../debug/BugReportModal';
import { MatchmakingOverlay } from './MatchmakingOverlay';
import { opponentDisplayName } from '../game/onlineMatch';
import { joinWaitOver } from '../game/matchFlow';
import {
  battleKindOf,
  FRIENDLY_RESULT_LINE,
  paysNothing,
  PRACTICE_RESULT_LINE,
  stakesFor,
} from '../game/stakes';
import { plainServerError } from '../game/serverWords';
import { useResultGuard } from './resultGuard';
import { FORFEIT_LINE, forgetMatch, rememberMatch, settleUnfinishedMatch } from '../game/pendingMatch';
import { FriendlyWaitOverlay } from './FriendlyWaitOverlay';
import { rangeLabel } from '../game/rewards';
import { StatsHud } from './StatsHud';
import { BottomNav, useBottomNavHeight, Tab } from './BottomNav';
import { useBottomInset, useHudFrame } from '../game/safeArea';
import { NewsScreen, WhatsNew } from './NewsScreen';
import { NEWS, NewsItem } from '../game/news';
import { loadLastSeenVersion, markNewsSeen, whatsNewToShow } from '../game/whatsNew';
import { Popup } from './Popup';
import { TopButtons } from './TopButtons';
import { ItemPreviewBar } from './ItemPreviewBar';
import { TutorialScreen } from './TutorialScreen';
import { MODE_ICONS } from '../ui/modeIcons';
import { askToBeTold, pushState, refreshToken, type PushState } from '../game/push';
import { reviewUrlFor } from '../game/review';
import { maybeAskForReview } from '../game/askForReview';
import { ShapesIcon } from '../ui/Icon';
import { OpponentDots } from './OpponentDots';
import { BattleClock } from './BattleClock';
import {
  battleScores,
  clockLeft,
  FRIENDLY_VERDICT_WAIT_MS,
  friendlyVerdict,
  newClock,
  clockElapsed,
  pauseClock,
  runClock,
  syncClock,
  timeUpOutcome,
  type BattleOutcome,
  type ClockState,
} from '../game/battleTimer';
import { TIME_UP_PAUSE_MS } from '../game/tuning';
import { DailyChestPopup } from './DailyChest';
import { MysteryBoxFlow } from './MysteryBoxes';
import type { BoxId } from '../game/mysteryBox';
import { inTodaysSix, todaysSix } from '../game/dailySix';
import { holidayHow, holidayOnSale } from '../game/holidays';
import { loadChest } from '../game/dailyChest';
import { DifficultyPicker, HomeMenu } from './HomeMenu';
import { pickMenuScene, type MenuScene } from '../game/menuScenes';
import { TierIcon } from './TierIcon';
import { PreviewLoading } from './PreviewLoading';
import { FirstFrame } from './FirstFrame';
import {
  hasSeenTutorial,
  loadTutorialSeen,
  markTutorialSeen,
} from '../game/tutorial';
import {
  collectSnapshot,
  flushCloudSave,
  isFreshSnapshot,
  restoreOnLaunch,
  watchCloudSave,
} from '../game/cloudSave';
import {
  declineAccounts,
  rememberAccount,
  watchForAccounts,
  type CarriedAccount,
} from '../game/icloudAccount';
import { AccountPickPopup } from './AccountPickPopup';
import {
  previewAction,
  PreviewTarget,
} from '../game/itemPreview';
import { TournamentScreen } from './TournamentScreen';
import {
  TournamentDef,
  TournamentState,
  fetchTournaments,
  scorableTournaments,
  scoreBattle,
  todayStamp,
  TOURNAMENTS,
} from '../game/tournament';
import { payPrize } from '../game/prizes';
import {
  addXp,
  asPrize,
  battleXp,
  claimGold,
  goldRewardFor,
  levelFor,
  rewardFor,
  passInfo,
  SeasonState,
} from '../game/seasonPass';
import { Reward, RewardPopup } from './RewardPopup';
import { applyTarget, pickTargetSpot, type FloorPoint, type TargetSpot } from '../game/targetSpot';
import { isTestFlightBuild } from '../game/testflight';
import { pictureOfItem } from './ItemIcon';
import {
  isColorblindMode,
  loadColorblindMode,
  setColorblindMode,
} from '../game/colorblind';

/**
 * Classic mode vs one AI opponent.
 *
 * Round flow: pick screen -> "ARM YOUR DICE!" -> "BATTLE!" -> race. The
 * player rolls real physics dice (flick to throw, tap for a straight roll);
 * a new throw is LOCKED until the dice settle, so every roll is binding.
 * The AI rolls fair virtual dice on a timer (difficulty = speed).
 */

/**
 * How many shelf pictures of each shelf the loading screen waits for:
 * the cards a phone shows before any scrolling (three across, three
 * down). The rest are painted straight after, behind the home screen.
 */
const SHELF_FIRST_SCREEN = 9;

/** Longest a preview waits for its board before showing its name anyway. */
const PREVIEW_DRAW_WAIT_MS = 2500;

type Phase =
  | 'pick'
  | 'matching'
  | 'arm'
  | 'go'
  | 'battle'
  /*
    The clock has run out: "Time's up!" is on screen, nothing more can be
    rolled or rescued, and the result follows (battleTimer.ts). Its own
    phase so every guard that already says "only during 'battle'" — the
    opponent's rolls, the player's settles, the throw itself — stops
    everything at 0:00 without being told about the clock.
  */
  | 'timeup'
  | 'won'
  | 'lost'
  | 'tie';

/**
 * One line saying which step the adverts stopped at.
 *
 * Only ever drawn in family tester mode. The wording is deliberately
 * plain rather than technical — the person reading it is holding a phone
 * and wants to know whether to tell somebody, not to debug an SDK.
 */
function AdStatusLine() {
  const status = adStatus();
  const WHY: Record<ReturnType<typeof adStatus>['stage'], string> = {
    'not-started': 'not started yet',
    'bought-out': 'switched off — ads removed (bought, or tester mode)',
    'no-sdk': 'not in this build — needs a new build from Apple',
    'no-consent': 'consent not granted, so no ad may be asked for',
    'init-failed': 'the ad service would not start (often no connection)',
    ready: 'ready',
  };
  return (
    <Text style={styles.settingsStats}>
      Ads: {WHY[status.stage]}
      {status.problem ? `\nWhy: ${status.problem}` : ''}
      {'\n'}
      {status.gamesFinished} games played · next ad in {status.untilNext} ·{' '}
      {status.loaded ? 'one waiting' : 'none waiting'}
      {'\n'}
      {status.unit === 'test' ? 'test ads (tester mode)' : 'real ads'} · asked Google {status.requested}{' '}
      {status.requested === 1 ? 'time' : 'times'} since opening
    </Text>
  );
}

export function DiceDemoScreen() {
  const [audioPrefs, setAudioPrefs] = useState<AudioSettings>(getAudioSettings());
  // Whether the phone is actually showing the game — see useAppActive.
  const appActive = useAppActive();
  const activeRef = useRef(appActive);
  activeRef.current = appActive;

  // Both live: a folding phone changes the home-indicator inset, and
  // therefore the bar's height, without the app relaunching.
  const bottomInset = useBottomInset();
  // The top band, from the measured safe area (safeArea.ts). `shift` is 0
  // on every iPhone with a status bar across the top.
  const hud = useHudFrame();
  const navHeight = useBottomNavHeight();
  // The scoreboard's own width, measured, so it can keep clear of the
  // menu button and shrink to fit (scoreboardFit.ts).
  const { width: screenWidth } = useWindowDimensions();
  const [scoreboardNatural, setScoreboardNatural] = useState(0);
  const scoreFit = scoreboardFit({
    screenWidth,
    natural: scoreboardNatural,
    hudLeft: hud.left,
    hudRight: hud.right,
  });

  useEffect(() => {
    initSounds();
    // The loading screen waits for the players to exist (launchReady.ts).
    reportStep('sounds');
    initAnnouncer();
    // Nothing is drawn until the saved loadout and progress are in hand:
    // rendering first would show the default castle for a frame before
    // swapping to the battlefield the player actually left equipped.
    Promise.all([
      loadAudioSettings(),
      loadLoadout(),
      loadProgress(),
      loadWallet(),
      loadColorblindMode(),
      loadTutorialSeen(),
      loadLastSeenVersion(),
      // The shelf pictures and the equipped die kept from the last
      // launch of this version (shelfStore.ts, keptTextures.ts), so the
      // loading screen need not paint them again.
      loadShelfPictures(),
      loadKeptTextures(),
      // When the free chest was last opened (dailyChest.ts).
      loadChest(),
    ])
      .then(async ([audio, saved, progress, purse, cb, tutorialSeen, lastSeenVersion]) => {
        /*
          THE REINSTALL (cloudSave.ts). Marc, 5 Nov 2026: "When I delete
          the game and redownload it, it completely resets my account,
          friends, friend code, trophies, coins, and everything."

          When this launch got its identity back from the keychain, or
          the saved game is simply empty, the server's copy of the
          progress goes in HERE, before any of it is read below — waiting
          at most RESTORE_WAIT_MS behind the loading screen, identity
          included (loadIdentity shares one read with the effect further
          down), and trying again next launch if that was not enough.
        */
        const restored = await restoreOnLaunch(loadIdentity());
        if (restored === 'restored') {
          audio = getAudioSettings();
          saved = getLoadout();
          progress = getProgress();
          purse = getWallet();
          cb = isColorblindMode();
          tutorialSeen = hasSeenTutorial();
          setRewards((queue) => [
            ...queue,
            {
              picture: { kind: 'trophy' as const },
              name: 'Your progress is back!',
              kicker: 'WELCOME BACK',
              note:
                'Your trophies, coins and items are back, just like you left them. ' +
                'To get back anything you paid for, tap Restore purchases at the bottom of the Shop.',
            },
          ]);
        }
        setAudioPrefs(audio);
        setLoadout(saved);
        setWallet(purse);
        setTrophies(progress.trophies);
        setWins(progress.wins);
        setModeWins(progress.modeWins);
        setPlayed(progress.played);
        setModePlayed(progress.modePlayed);
        setUnlockAll(!!progress.unlockAll);
        setColorblind(cb);
        /*
          Every cup streak, exactly as saved.

          Deliberately NOT filtered against the tournament list the way
          the old bracket run was. A tournament can be retired from the
          server and brought back, and a player whose streak was tidied
          away in between would be handed a prize they had already won.
          A state for a tournament nobody can see costs one unread row.
        */
        setCupStates(progress.tournaments ?? {});
        setSeason(progress.season);
        setQuest(progress.quest);
        /*
          Snowy Hollow and Volcano Rim left the trophy ladder for the
          season pass. Whoever had already earned one keeps it — handed
          over here, once, now that the save and the wallet are both in.
        */
        // Bubblegum Dice moved up the ladder; whoever had it keeps it.
        // Quietly: nothing changes for them, so there is nothing to say.
        if (keepRaisedRungs().length > 0) setWallet({ ...getWallet() });
        /*
          The Baseball dice is retired (Marc, 4 Nov 2026): admin mode only
          from now on. Anybody who had bought it gets the 480 coins back
          and is told so once, here, the launch it happens.
        */
        const refunded = refundRetiredDice();
        if (refunded.length > 0) {
          setWallet({ ...getWallet() });
          setRewards((queue) => [
            ...queue,
            ...refunded.map((id) => ({
              picture: { kind: 'coins' as const },
              name: `${skinById(id).name} dice`,
              kicker: 'COINS BACK',
              note:
                `We took the ${skinById(id).name} dice out of the game, so you got your ` +
                `${RETIRED_DICE_REFUNDS[id].toLocaleString()} coins back.`,
            })),
          ]);
        }
        const kept = keepPassArenas();
        if (kept.length > 0) {
          setWallet({ ...getWallet() });
          setRewards((queue) => [
            ...queue,
            ...kept.map((id) => ({
              picture: { kind: 'arena' as const, id },
              name: ARENAS[id].name,
              kicker: 'STILL YOURS',
              note:
                'This battlefield is a season pass reward now. You already ' +
                'earned it, so you get to keep it.',
            })),
          ]);
        }
        // First launch opens the tutorial on its own. Never again after
        // that — it stays behind the ❓ for whoever picks the phone up in
        // six months and has no idea what any of this is.
        if (!tutorialSeen) setPopup('howto');
        /*
          WHAT'S NEW (whatsNew.ts). Marc, 5 Nov 2026: "major updates
          should be a pop up when you open the app for the first time
          since the update came out." Never on the same launch as the
          tutorial, which wins; the version is still recorded, so the
          tutorial's player is not told about it next time either. The
          post waits here and opens once the loading screen has lifted
          (the effect beside `launched`); any launch that shows nothing
          records the version now, so the NEXT big update still shows.
          A phone with no version recorded but the tutorial seen has
          played before this record existed: a returning player, told.
        */
        const big = tutorialSeen ? whatsNewToShow(lastSeenVersion, GAME_VERSION, NEWS, tutorialSeen) : null;
        if (big) setWhatsNewPost(big);
        else markNewsSeen(GAME_VERSION);
      })
      .catch(() => {
        // Defaults are fine if storage is unavailable.
      })
      .finally(() => {
        reportStep('saved');
        setHydrated(true);
      });

    /*
      Ads start themselves up in the background, deliberately outside the
      chain above: initAds gathers consent, which in the EU puts Google's
      own form on screen, and reaches the network to fetch the first
      interstitial. Neither may hold up the first frame of the game, and
      neither can fail in a way the player sees — see src/game/ads.ts.
    */
    /*
      Entitlements BEFORE ads, and both outside the chain above.

      initPurchases reads what this phone has already bought, which is
      what initAds then checks before starting the SDK at all — so
      somebody who paid to remove ads never even loads one. Neither
      may hold up the first frame, and neither can fail in a way the
      player sees.
    */
    initPurchases()
      // Anything bought on another phone, or approved by a parent while
      // the game was closed, pays its Gold levels the moment it is known.
      .then(() => claimGoldLevels())
      .finally(() => initAds());

    /*
      THE CUP LIST, FETCHED AT LAUNCH rather than when the Cups tab is
      opened.

      Tempting to do it the way the News tab does — fetch on the screen
      that shows it — and wrong here, because finishRound scores every
      battle against this list. A cup that only existed once you had
      looked at it would quietly not count the three wins you had
      already played, and you would open the tab to find yourself at
      nought with no explanation. The battles have to count from the
      moment the game starts, so the list has to be here from the moment
      the game starts.

      Outside the chain above, and it cannot fail: fetchTournaments
      never rejects and falls back to the four bundled cups plus
      whatever was last read.
    */
    fetchTournaments().then(setCups);

    /*
      Where this phone stands on notifications, and a silent
      re-registration if it has already said yes.

      NEVER PROMPTS — see push.ts. iOS rotates a push token whenever it
      likes, so a device that registered once and never again quietly
      stops being told anything; this is the cheap re-register that
      stops that. On every binary in existence today it resolves to
      'unavailable' and does nothing at all.
    */
    void pushState().then(setPush);
  }, []);


  const controlsRef = useRef<SceneControls | null>(null);
  const [phase, setPhase] = useState<Phase>('pick');
  // Play again, Home and the difficulty chips wait a beat (resultGuard.ts).
  const resultGuard = useResultGuard(phase === 'won' || phase === 'lost' || phase === 'tie');
  /*
    SHARE YOUR WIN (Marc, 5 Nov 2026). The board's renderer, kept from
    the Canvas so a win can photograph the board the moment it happens
    (src/share/boardShot.ts), and the picture that came back. `winShot`
    is only ever set by a WON battle, which is what keeps the share
    button off every loss and tie: there is nothing to show. The card
    itself is made when the player opens the sheet, not before, and is
    remembered so a second look does not make it twice.
  */
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const [winShot, setWinShot] = useState<BoardShot | null>(null);
  const [shareSheet, setShareSheet] = useState<ShareSheetState | null>(null);
  const cardUriRef = useRef<string | null>(null);
  const forgetWinShot = useCallback(() => {
    setWinShot(null);
    setShareSheet(null);
    cardUriRef.current = null;
    discardShareFiles();
  }, []);
  const [difficulty, setDifficulty] = useState<AiDifficultyId>('easy');
  const [mode, setMode] = useState<ModeId>('classic');
  const [opponent, setOpponent] = useState<AiOpponent>(() => pickOpponent());
  const [twoPlayer, setTwoPlayer] = useState(false);
  const [loadout, setLoadout] = useState(getLoadout());
  /*
    Whether the background painting of every die has reached its last
    stage, and so may be restarted when the player is back on the menu.
    See shouldWarmFaces.
  */
  const facesWarmableRef = useRef(false);

  const [tab, setTab] = useState<Tab>('play');
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const [showFriends, setShowFriends] = useState(false);
  /*
    A friend code that arrived from a link somebody tapped.

    Caught HERE rather than in the Friends screen, because a link has to
    work when the Friends screen is not on: the game might be mid-roll,
    or not running at all — a cold launch from a tapped link is the
    common case, not the rare one. So this opens Friends and hands the
    code over, and FriendsScreen does the asking.
  */
  const [invite, setInvite] = useState<string | null>(null);
  /*
    Who this player is, for the Friends page. Read once on mount and
    never awaited by anything that draws: loadIdentity talks to Game
    Center, which shows a system sheet the first time, and a menu that
    waited on that would appear to hang.
  */
  const [me, setMe] = useState<Identity | null>(null);
  const meRef = useRef<Identity | null>(null);
  meRef.current = me;

  /*
    LINKS COMING IN — "papershipstudio.com/add/K7M2-9XPQ", tapped.

    Two ways one arrives and both are handled, because missing either
    one breaks half the cases:

      · getInitialURL — the game was NOT running. iOS launches it and
        the URL is waiting when the first screen mounts. This is what a
        text message to somebody who has the game but had it closed
        actually does, so it is the common path, not the fallback.
      · the 'url' event — the game WAS running, in the background. No
        launch happens and nothing is waiting to be read; the URL is
        delivered as an event or not at all.

    NONE OF THIS WORKS ON A BINARY BUILT BEFORE THIS CHANGE, and that is
    fine rather than a problem to solve in JavaScript. A URL only reaches
    an app because Info.plist claims the scheme and the entitlement
    claims the domain, and both are baked in by the build. On an older
    install `getInitialURL` answers null for ever, no event ever fires,
    and the link opens the web page instead — which is exactly what the
    web page is for.

    `Linking` is React Native's own module, not an Expo package, so
    there is no native import here that could throw on a binary without
    it. That is deliberate: see AGENTS.md on `runtimeVersion`. This
    whole file still ships over the air.
  */
  useEffect(() => {
    let alive = true;
    const take = (url: string | null) => {
      if (!alive || !url) return;
      const code = codeFromLink(url);
      if (!code) return;
      /*
        Opened, not just queued. A link is somebody asking for the
        friends screen, and arriving at the dice with an invisible
        question pending would be a worse surprise than the panel.
      */
      setInvite(code);
      setShowFriends(true);
    };
    /*
      `getInitialURL` can reject on some platforms. A rejection here
      would be an unhandled promise on the very first frame of a cold
      launch, so it is caught and dropped: no link is a normal launch.
    */
    void Linking.getInitialURL()
      .then(take)
      .catch(() => {});
    const subscription = Linking.addEventListener('url', (event) => take(event.url));
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  /*
    FRIENDLY BATTLES — a live game against somebody on your friends list.

    David, 11 Sep 2026, and then: "you challenge someone who's on right
    now. It should be live only." So this is never restored from storage
    and never survives a relaunch: if the app was closed, the battle is
    over, which is the honest meaning of live.
  */
  const [challenges, setChallenges] = useState<ChallengeState>({
    incoming: [],
    outgoing: null,
    battle: null,
  });
  /*
    My challenge is out, so the answer can come any second: the poll
    reads this when it schedules its next ask (OUTGOING_POLL_MS), rather
    than restarting itself every time the challenge state changes.
  */
  const outgoingRef = useRef<ChallengeState['outgoing']>(null);
  outgoingRef.current = challenges.outgoing;
  /* For quitToMenu, which declines a rematch ask on the way out. */
  const incomingRef = useRef<Challenge[]>([]);
  incomingRef.current = challenges.incoming;
  /*
    A live battle against another phone: a FRIEND who was challenged, or
    since 4 Nov 2026 a stranger the matchmaking queue paired us with
    (`kind: 'match'`, onlineMatch.ts). Both are played over the same live
    route; they differ in what they pay and in what a no-show means.
  */
  const [friendly, setFriendly] = useState<
    { battleId: string; opponentId: string; opponentName: string; kind: 'friend' | 'match' } | null
  >(null);
  const friendlyRef = useRef<typeof friendly>(null);
  friendlyRef.current = friendly;
  /*
    The opponent the queue found never arrived, and a rival is starting
    in their place: the next MatchmakingOverlay goes straight to the bot
    with no second search. Read when that overlay mounts, cleared when
    the countdown begins or the player leaves.
  */
  const skipSearchRef = useRef(false);
  /*
    PRACTICE (Marc, 4 Nov 2026): "a button in settings that lets you play
    a bot as practice and those battles don't count for anything". Set by
    the Settings button's start, kept through "Play again", and cleared
    by any other start or by going back to the menu. finishRound reads
    the ref, through stakes.ts, to pay nothing.
  */
  const [practice, setPractice] = useState(false);
  const practiceRef = useRef(false);
  practiceRef.current = practice;
  /*
    THE BATTLE MENU (BattleMenu.tsx, battleMenu.ts). Marc, 2 Nov 2026:
    "when you're in a battle and want to exit a game it should be a
    button that's three lines and it should take you to a small menu
    overlayed on the game playing."

    Open against the computer, it pauses the battle EXACTLY the way the
    phone going in a pocket does: `battleLive` stands in for `appActive`
    in the two places that pause for a pocket — the rival's rolls and the
    clock — so the two pauses cannot differ. Against a friend nothing
    pauses (pausesBattle), because the other phone does not.

    NOT WHILE YOUR OWN DICE ARE IN THE AIR (10 Dec 2026). The menu used to
    stop the rival and the clock at once while a throw already made went
    on tumbling and was counted, so throw, menu, resume, throw won every
    battle without the rival rolling once. Now the pause waits for the
    dice to land: the clock and the rival run until they have.
  */
  const [rolling, setRolling] = useState(false);
  const [battleMenu, setBattleMenu] = useState(false);
  const battleMenuRef = useRef(false);
  /** What was left of the rival's wait when the battle last stopped. */
  const aiWaitRef = useRef<number | null>(null);
  /** Set by Leave battle for the one finishRound that follows it. */
  const walkedOutRef = useRef(false);
  battleMenuRef.current = battleMenu;
  const menuKind: BattleMenuKind = friendly ? 'friend' : practice ? 'practice' : 'computer';
  const battleLive = appActive && !(battleMenu && pausesBattle(menuKind) && !rolling);
  /*
    THE WAITING ROOM (friendlyBattle.ts, JOIN_WAIT_MS). David, 1 Nov
    2026: "Fix the versus against friends because it doesn't connect".
    `friendReady` is the server's `started`, first seen on the live beat
    while the friend's card is up; the waiting overlay reads it and only
    then starts the countdown, so both phones go together.
    `friendWaitSinceRef` is when this phone began waiting, for its own
    safety net if the server's "they never came" cannot get through.
  */
  const [friendReady, setFriendReady] = useState(false);
  const friendWaitSinceRef = useRef(0);
  /*
    THE BATTLE JUST FINISHED, if it was against a person, so it can be
    played again WITH them (rematch.ts). Marc, 5 Nov 2026: "it should
    have to wait for the other player too in order to be able to play
    again, because right now it plays again against your friend but
    they're not playing really."

    Set by finishRound and cleared by whatever leaves the result screen.
    While it is set, the result screen's button is "Play again with
    Marc", and the challenge poll keeps running there so their answer —
    or their own ask — can arrive. `rematchWait` is the room this phone
    sits in after asking: the invite id once the server has answered,
    `gone` once there is nobody left to wait for, and how long the bar
    has to fill (the rest of the ten minutes).
  */
  const [rematch, setRematch] = useState<{
    battleId: string;
    opponentId: string;
    opponentName: string;
    kind: 'friend' | 'match';
    endedAt: number;
  } | null>(null);
  const rematchRef = useRef<typeof rematch>(null);
  rematchRef.current = rematch;
  const [rematchWait, setRematchWait] = useState<{
    inviteId: string | null;
    gone: boolean;
    waitMs: number;
  } | null>(null);
  const rematchWaitRef = useRef<typeof rematchWait>(null);
  rematchWaitRef.current = rematchWait;
  /** Polls in a row that did not list my rematch invite (REMATCH_MISSES). */
  const rematchMissesRef = useRef(0);
  const clearRematch = useCallback(() => {
    setRematch(null);
    rematchRef.current = null;
    setRematchWait(null);
    rematchWaitRef.current = null;
    rematchMissesRef.current = 0;
  }, []);
  /** The challenge the banner is showing, and when to slide it away. */
  const [banner, setBanner] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  /** Ids already shown, so a banner is not re-shown every poll. */
  const bannerSeen = useRef(new Set<string>());
  /*
    The poll is declared above `startFriendly` and has to call it. A ref
    rather than reordering three hundred lines of hooks, and rather than
    putting the poll below — where it would be further from the state it
    fills in than from the one thing it calls.
  */
  const startFriendlyRef = useRef<
    ((battle: BattleHandle, opponentName: string, kind?: 'friend' | 'match') => void) | null
  >(null);
  /* The same for friendNoShow, which hands a stranger's no-show to matchNoShow below. */
  const matchNoShowRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    let alive = true;
    loadIdentity()
      .then((identity) => {
        if (alive) setMe(identity);
      })
      .catch(() => {
        // loadIdentity never rejects, but a caller assuming that is how
        // an unhandled rejection gets shipped.
      });
    return () => {
      alive = false;
    };
  }, []);

  /*
    Re-register this device's push address once an identity exists.

    Separate from the effect above because it needs `me`, which is read
    asynchronously — and it must not prompt for anything, so it is safe
    to fire on every launch. iOS rotates a push token whenever it likes,
    and a token nobody re-registered is a phone that quietly stops being
    told anything. Does nothing at all while the notifications module is
    switched off, which is every binary today.
  */
  useEffect(() => {
    if (!me) return;
    void refreshToken(me);
  }, [me]);
  /*
    ASKING WHETHER ANYBODY WANTS A BATTLE.

    App-wide rather than inside the Friends panel, because the banner has
    to be able to slide in over whatever the player is doing — that is
    what David asked for. It stops the moment the phone is in a pocket,
    and it stops during a friendly battle, where the live sync below is
    already talking to the same server every second.

    Stopped during an ordinary battle too: somebody mid-round does not
    want a popup over their dice, and a challenge that expires unseen
    while they finish is exactly what "live only" means.
  */
  useEffect(() => {
    if (!me || !appActive) return;
    if (friendly) return;
    /*
      And on the RESULT SCREEN of a live battle (rematch.ts), since
      5 Nov 2026: that is where the other player's rematch ask, or their
      answer to mine, has to arrive. The poll is still off during a
      battle and on every other result screen.
    */
    const resultOfLive = rematch !== null && (phase === 'won' || phase === 'lost' || phase === 'tie');
    if (phase !== 'pick' && !resultOfLive) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const state = await fetchChallenges(me);
      if (!alive) return;
      /*
        Only when something changed. fetchChallenges builds a new object
        every time, and replacing state with an identical one re-renders
        this whole screen and its 3D scene every five seconds for nothing.
      */
      setChallenges((current) => (sameChallenges(current, state) ? current : state));
      /*
        The other half of accepting. Whoever SENT the challenge never
        taps anything — a battle simply appears in their answer here, and
        they drop into it. That is why the server hands back the room on
        this call rather than only to the accepter. The same for a
        rematch: whoever asked finds the room here once the other player
        says yes, and plays it as the kind the server says it is.
      */
      if (state.battle) {
        startFriendlyRef.current?.(
          state.battle,
          state.battle.opponentName ?? 'Your friend',
          state.battle.kind ?? 'friend',
        );
        return;
      }
      /*
        MY REMATCH ASK IS OUT: is there still somebody to wait for? The
        invite missing from the answer twice running, their phone gone
        quiet, or the ten minutes up (whyRematchGone), and the room says
        "Marc has gone" instead of waiting on. Not while the ask itself
        is still in flight, when there is no invite to look for yet.
      */
      const again = rematchRef.current;
      const wait = rematchWaitRef.current;
      if (again && wait?.inviteId && !wait.gone) {
        const why = whyRematchGone(state.outgoing, wait.inviteId, again.endedAt, Date.now());
        rematchMissesRef.current = why === 'missing' ? rematchMissesRef.current + 1 : 0;
        if (why && (why !== 'missing' || rematchMissesRef.current >= REMATCH_MISSES)) {
          const over = { ...wait, gone: true };
          setRematchWait(over);
          rematchWaitRef.current = over;
        }
      }
      const top = topChallenge(state.incoming);
      if (top && !bannerSeen.current.has(top.id)) {
        bannerSeen.current.add(top.id);
        setBanner(top.id);
      }
      /*
        Every second and a half while my challenge is out, since 1 Nov
        2026: the friend who sent it used to find out on the next
        five-second ask, arriving up to eight seconds after the friend
        who accepted (David: "it doesn't connect"). The same while a
        rematch ask is out.
      */
      const waitingOnThem =
        state.outgoing !== null || outgoingRef.current !== null || rematchWaitRef.current !== null;
      timer = setTimeout(ask, waitingOnThem ? OUTGOING_POLL_MS : CHALLENGE_POLL_MS);
    };
    timer = setTimeout(ask, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [me, appActive, friendly, phase, rematch]);

  /*
    The countdown on the banner, and the banner's own short life.

    A rematch ask for the battle on THIS result screen stays up until it
    is answered (rematch.ts): the person it is for is sitting right
    there looking at the result, and six seconds is a popup, not an
    invitation. It still goes the moment the invite does.
  */
  const bannerStays =
    banner !== null &&
    rematch !== null &&
    challenges.incoming.some((c) => c.id === banner && isRematchOf(c, rematch.battleId));
  useEffect(() => {
    if (!banner) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    const gone = bannerStays ? null : setTimeout(() => setBanner(null), POPUP_MS);
    return () => {
      clearInterval(tick);
      if (gone) clearTimeout(gone);
    };
  }, [banner, bannerStays]);

  /*
    Settings and News open OVER whatever you were doing rather than
    replacing it, so they are their own bit of state — not a sixth and
    seventh value of `tab`. Only one can be open at a time; there is
    nowhere to open the second from while the first is covering the screen.
  */
  // The ad status line for anybody, shown by holding the version line in
  // Settings (David, 5 Nov 2026: AdMob had received no requests at all).
  const [showAdStatus, setShowAdStatus] = useState(false);
  const [popup, setPopup] = useState<'settings' | 'news' | 'howto' | 'whatsnew' | null>(null);
  // A big update's post, waiting for the loading screen to lift.
  const [whatsNewPost, setWhatsNewPost] = useState<NewsItem | null>(null);
  // Read by the background painters before every slice (pausedForPopup).
  const popupRef = useRef<typeof popup>(null);
  popupRef.current = popup;
  // The cup being played, if any. A round started from a cup reports back
  // to it when it finishes.
  /*
    Every tournament this player has touched, and the list of tournaments
    itself — which is fetched, so it starts as the four bundled ones and
    is replaced when the server answers. See src/game/tournament.ts.
  */
  const [cupStates, setCupStates] = useState<Record<string, TournamentState>>({});
  const [cups, setCups] = useState<TournamentDef[]>(TOURNAMENTS);

  const [wallet, setWallet] = useState(getWallet());
  /** The free chest's own screen is up (DailyChest.tsx). */
  const [chestUp, setChestUp] = useState(false);
  /** A Mystery Box's sheet is up, and which box (MysteryBoxes.tsx). */
  const [boxUp, setBoxUp] = useState<BoxId | null>(null);
  const [hydrated, setHydrated] = useState(false);
  // Players this phone's iCloud knows, offered to a new iPhone (icloudAccount.ts).
  const [accountOffer, setAccountOffer] = useState<CarriedAccount[] | null>(null);
  /*
    AN ONLINE BATTLE WALKED OUT OF BY CLOSING THE APP (pendingMatch.ts).
    Marc, 4 Nov 2026: "if i forfeit an online match, do I lose trophies?
    If i don't then make sure I do". Once the saved progress is in (so
    the loss lands on the real trophies, not the defaults) and there is
    an identity to ask the server with.
  */
  useEffect(() => {
    if (!me || !hydrated) return;
    let alive = true;
    void settleUnfinishedMatch(me).then((result) => {
      if (!alive || !result) return;
      setTrophies(result.trophies);
      showCallout(FORFEIT_LINE);
    });
    return () => {
      alive = false;
    };
  }, [me, hydrated]);
  /*
    THE BACKUP (cloudSave.ts). Once the saved game is in and there is an
    identity to keep it under, every change to it goes up to the server
    a little after it is made — and whatever is waiting goes the moment
    the app leaves the screen, because a phone in a pocket may be closed
    before the timer fires.
  */
  useEffect(() => {
    if (!me || !hydrated) return;
    return watchCloudSave(me);
  }, [me, hydrated]);
  useEffect(() => {
    if (!appActive) void flushCloudSave();
  }, [appActive]);
  /*
    THE NEW IPHONE (icloudAccount.ts). David, 5 Nov 2026: "I want players
    to be able to save their progress no matter what." The server backup
    above follows the account; the account is kept in the player's own
    iCloud too, written whenever the game is opened or left once it has
    been played. On a new phone that has not been played, "Is this you?"
    offers the accounts iCloud knows; choosing one restarts the game on
    it and the restore above brings the progress back from the server.
    Nothing at all on a build without the iCloud module (18 and earlier).
  */
  useEffect(() => {
    if (!me || !hydrated) return;
    rememberAccount(me, getProgress().trophies, isFreshSnapshot(collectSnapshot()));
    if (!appActive) return;
    return watchForAccounts(me, () => isFreshSnapshot(collectSnapshot()), setAccountOffer);
  }, [me, hydrated, appActive]);
  /*
    THE LOADING SCREEN. The family, 3 Nov 2026: "i want the speed fixes
    now. like make sure the game is fully loaded before showing the home
    screen". The title card stays up (App.tsx) until this screen has
    reported every step in launchReady.ts; `launched` turns true when it
    lifts — ready, or the cap reached — and the background painting that
    is NOT worth waiting for starts after that, on the menu only.

    `boardMayMount` holds the 3D board back until the die in the
    player's hand and the battlefield under it are painted. The board is
    behind solid paper on every menu, so nobody sees it wait; mounting it
    first used to paint both in one block of up to two seconds on a
    desktop, the moment the game appeared.
  */
  const [launched, setLaunched] = useState(launchSettled);
  const launchedRef = useRef(launched);
  launchedRef.current = launched;
  const [boardMayMount, setBoardMayMount] = useState(launchSettled);
  useEffect(
    () =>
      onLaunchChange(() => {
        if (!launchSettled()) return;
        setLaunched(true);
        // The cap was reached with the pictures unfinished: mount anyway,
        // painting what is left on the spot, as it was before.
        setBoardMayMount(true);
      }),
    [],
  );

  /*
    Every shelf picture is painted. Last, and biggest: opening a die to
    look at it paints its six sides in the frame the preview is trying
    to appear in, which is the lag David reported on 10 Sep 2026.
    Painting them all is some thirteen seconds of desktop work, so it
    goes behind everything that makes a tab open at all, in slices, on
    the menu only (shouldWarmFaces).
  */
  function shelfDone() {
    // Kept for the next launch of this version (shelfStore.ts), once the
    // frame is past.
    setTimeout(() => void saveShelfPictures(), 0);
    facesWarmableRef.current = true;
    // The battlefields alongside the dice, not after them: their
    // floors are painted in short slices (warmArenas.ts), so the
    // two share the idle time and every board is warm within the
    // first minute instead of after the last die.
    warmArenas();
    warmAllDieFaces((run) => setTimeout(run, 0), shouldWarmFaces, undefined, shelfBudget);
  }
  /*
    How long a background slice of shelf painting may run: the loading
    screen's under the card, the menu's whenever the board could be on
    screen, and a longer one while the Store or the Inventory is all
    there is to see (slicedPaint.ts, SHELF_SLICE_MS). Read before every
    slice, so it follows the tab as it changes.
  */
  function shelfBudget(): number {
    return backgroundSliceMs({
      launched: launchSettled(),
      shelfOnly:
        activeRef.current &&
        phaseRef.current === 'pick' &&
        previewRef.current === null &&
        (tabRef.current === 'store' || tabRef.current === 'inventory'),
    });
  }
  /*
    Whether the shelf may keep painting: on screen, and not behind a
    popup once the card has lifted (slicedPaint.ts, pausedForPopup). Marc,
    5 Nov 2026: the first-launch tutorial's Next was slow because every
    tap waited behind a slice of this.
  */
  function shelfMayContinue(): boolean {
    return (
      activeRef.current &&
      !pausedForPopup({ launched: launchSettled(), popupOpen: popupRef.current !== null })
    );
  }
  /*
    The die in your hand and the ladder's next die, which the home screen
    shows as well as the shelves: painted before any other shelf picture.
  */
  function homeDiceIds(trophiesNow: number): (string | null)[] {
    const next = nextTier(trophiesNow);
    const item = next ? tierItem(next) : null;
    return [activeSkin(trophiesNow).id, item?.kind === 'die' ? item.skin.id : null];
  }
  /*
    Paint, under the title card, what the home screen and its tabs need
    on the first touch — the die in your hand, the battlefield, the first
    screenful of each shelf — then build the Store and the Inventory so
    the first tap on either has nothing left to do but show them. See
    src/dice/launchWarm.ts for the order and why.

    The rest of the shelf carries on straight after, at the menu's pace
    (the budget drops the moment the card lifts), and stops while the game
    is in a pocket. The die faces and the other battlefields come last,
    on the menu only — painting them all is over a minute's work on a
    phone and nobody can open a preview before its shelf exists.
  */
  useEffect(() => {
    if (!hydrated) return;
    const trophiesNow = getProgress().trophies;
    const shelfIds = shelfPaintOrder(
      homeDiceIds(trophiesNow),
      [
        // The Shop's first screen is today's six since 14 Dec 2026, not
        // the nine cheapest dice of a shelf that is gone.
        ...todaysSix().filter((item) => item.kind === 'dice').map((item) => skinById(item.id)),
        ...inventoryDice(trophiesNow).slice(0, SHELF_FIRST_SCREEN),
      ].map((skin) => skin.id),
    );
    const handle = runLaunchWarm({
      skin: activeSkin(trophiesNow),
      arenaId: activeArena(trophiesNow),
      shelfIds,
      budget: shelfBudget,
      report: reportStep,
      onBoard: () => setBoardMayMount(true),
      onPictures: () => {
        // One page per commit, so neither lands on top of the other.
        setBuiltHeavyTabs((seen) => ({ ...seen, store: true }));
        setTimeout(() => setBuiltHeavyTabs((seen) => ({ ...seen, inventory: true })), 0);
      },
      shelfMayContinue,
      onShelfDone: shelfDone,
    });
    return () => handle.cancel();
  }, [hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
    The shelf stops while the game is in a pocket, and while a popup is
    open; coming back, or closing it, picks it up where it left off. (A
    call while it is running, or after it has finished, does nothing.)
    Not before the loading screen has reached the shelf (boardMayMount),
    so the die and the floor go first.
  */
  useEffect(() => {
    if (!hydrated || !appActive || !boardMayMount || popup !== null) return;
    warmDicePreviews((run) => setTimeout(run, 0), shelfMayContinue, shelfDone, shelfBudget);
  }, [hydrated, appActive, boardMayMount, popup]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    A shelf tab opening puts ITS cards at the front of the queue, top to
    bottom, behind the die in hand and the ladder's next die. Marc, 5 Nov
    2026: "When I load the game and go to shop and inventory many dice
    icons are not showing at first." With everything unlocked there are
    sixty pictures, all painted again after every update, and they used
    to be painted in whatever order the hidden cards happened to mount.
  */
  useEffect(() => {
    if (!hydrated || (tab !== 'store' && tab !== 'inventory')) return;
    const trophiesNow = getProgress().trophies;
    // The Shop shows today's six now; their dice go first, then the rest
    // (the sliding strip of a Mystery Box can show any of them).
    const six = todaysSix().filter((item) => item.kind === 'dice').map((item) => skinById(item.id));
    const shelf = tab === 'store' ? [...six, ...STORE_SKINS] : inventoryDice(trophiesNow);
    prioritiseShelfPictures(shelfPaintOrder(homeDiceIds(trophiesNow), shelf.map((skin) => skin.id)));
  }, [hydrated, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    The die faces wait for the card to lift (shouldWarmFaces), so when it
    does, start them if the shelf is already done.
  */
  useEffect(() => {
    if (!launched) return;
    // The die in hand, kept for the next launch (keptTextures.ts) — after
    // the card has lifted, never while it waits. Written only if it was
    // painted this time.
    setTimeout(() => void saveKeptTextures(equippedDieKeys(activeSkin(getProgress().trophies))), 0);
    if (!facesWarmableRef.current) return;
    shelfDone();
  }, [launched]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    A big update's post opens after the saved game is in AND the loading
    screen has lifted, never under the title card or in the first frame,
    and only over nothing: a popup already open keeps the screen.
  */
  useEffect(() => {
    if (!hydrated || !launched || !whatsNewPost) return;
    setPopup((open) => open ?? 'whatsnew');
  }, [hydrated, launched, whatsNewPost]);
  /** The post has been read, or the News tab opened: either counts as told. */
  function newsSeen() {
    markNewsSeen(GAME_VERSION);
    setWhatsNewPost(null);
  }
  const [unlockAll, setUnlockAll] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeFeedback, setCodeFeedback] = useState<string | null>(null);
  /*
    Getting the code box out from under the keyboard.

    The box sits low in the Settings page, so on a phone the keyboard
    covered the very thing being typed into. Two halves to the fix: the
    panel shrinks by the keyboard's height (KeyboardAvoidingView below),
    and the page scrolls the box into what is left of the view.

    The scroll waits for `keyboardDidShow` rather than firing on focus,
    because at focus the keyboard has not finished animating and its height
    is not yet known — scrolling then lands in the wrong place, and by a
    different amount depending on whether the autocorrect bar is showing.
  */
  const settingsScrollRef = useRef<ScrollView | null>(null);
  const codeRowY = useRef(0);
  const codeFocused = useRef(false);
  // The grown-up check under "More from Paper Ship Studio" has an answer
  // box too, higher up the page; it gets the same treatment.
  const studioRowY = useRef(0);
  const studioFocused = useRef(false);

  const revealCodeBox = useCallback(() => {
    if (studioFocused.current) {
      settingsScrollRef.current?.scrollTo({
        y: Math.max(0, studioRowY.current - 24),
        animated: true,
      });
      return;
    }
    if (!codeFocused.current) return;
    // A little above the box, so it does not sit flush against the
    // keyboard with its label cut off.
    settingsScrollRef.current?.scrollTo({
      y: Math.max(0, codeRowY.current - 24),
      animated: true,
    });
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', revealCodeBox);
    return () => shown.remove();
  }, [revealCodeBox]);
  // Rewards queue rather than replace each other: crossing two tiers in one
  // battle used to show only the second one.
  const [rewards, setRewards] = useState<Reward[]>([]);

  const [colorblind, setColorblind] = useState(false);
  /*
    Whether this phone has asked to be told about updates. 'unavailable'
    on every binary today — the notifications module is switched off
    until a build exists (src/game/pushSdk.ts) — and the Settings row
    hides itself entirely while it is.
  */
  const [push, setPush] = useState<PushState>('unavailable');
  /**
   * The item being tried on, if any. Nothing about the loadout changes
   * while this is set — the board simply shows the previewed item instead
   * of the equipped one until the preview closes.
   */
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  /**
   * The same value, for the throw gesture to read.
   *
   * The PanResponder is built once and closes over its first render, so it
   * cannot see `preview` changing. It has to, because the preview bar is
   * deliberately see-through in the middle: without this, a stray tap on
   * the open part of a preview fell straight through to the gesture layer
   * and started a real battle behind it.
   */
  const previewRef = useRef<PreviewTarget | null>(null);
  const [showBugReport, setShowBugReport] = useState(false);
  const [rolledFaces, setRolledFaces] = useState<ColorDef[] | null>(null);
  const [units, setUnits] = useState<PrisonerUnit[]>(() =>
    makeUnits('classic', PRISONER_COLORS, null, null),
  );
  const [warColors, setWarColors] = useState<{ player: ColorDef; ai: ColorDef } | null>(null);
  const [aiFreed, setAiFreed] = useState<PrisonerColorId[]>([]);
  const [shakeSignal, setShakeSignal] = useState(0);
  const [callout, setCallout] = useState<{ key: number; text: string } | null>(null);
  /*
    What the last matched pair actually DID. Two faces landing the same
    is not the same thing as somebody getting out: in Ultimate it can
    send one back, in Skirmish the other side may already have taken it,
    and in Color War it may not be your colour at all. The HUD used to
    shout "RED RESCUED!" for every one of those.
  */
  const [matchNote, setMatchNote] = useState<{ text: string; good: boolean } | null>(
    null,
  );
  const [layout, setLayout] = useState<ObstacleLayout>(EMPTY_LAYOUT);
  /*
    The target spot (src/game/targetSpot.ts): TestFlight only, and only
    against the computer — never in a battle with a person, whose phone
    may be an App Store one without it. Null everywhere else, which is
    the game exactly as it was.
  */
  const [targetSpot, setTargetSpotState] = useState<TargetSpot | null>(null);
  const targetRef = useRef<TargetSpot | null>(null);
  const layoutRef = useRef<ObstacleLayout>(EMPTY_LAYOUT);
  layoutRef.current = layout;
  const setTargetSpot = useCallback((spot: TargetSpot | null) => {
    targetRef.current = spot;
    setTargetSpotState(spot);
  }, []);
  const [round, setRound] = useState(0);
  const [trophies, setTrophies] = useState(0);
  const [wins, setWins] = useState({ easy: 0, medium: 0, hard: 0 });
  const [modeWins, setModeWins] = useState<Record<ModeId, number>>({
    classic: 0,
    ultimate: 0,
    skirmish: 0,
    colorwar: 0,
  });
  // Battles finished, won or not — the other half of every counter on
  // the Records page. See Progress.played.
  const [played, setPlayed] = useState({ easy: 0, medium: 0, hard: 0 });
  const [modePlayed, setModePlayed] = useState<Record<ModeId, number>>({
    classic: 0,
    ultimate: 0,
    skirmish: 0,
    colorwar: 0,
  });
  const [lastDelta, setLastDelta] = useState<number | null>(null);
  const [lastCoins, setLastCoins] = useState(0);
  /**
   * The season pass (src/game/seasonPass.ts): where this player stands,
   * and the experience the last battle earned, for the result screen.
   */
  const [season, setSeason] = useState<SeasonState | undefined>(undefined);
  const [lastXp, setLastXp] = useState(0);
  /** Today's quest for the pass (src/game/quests.ts), once one is chosen. */
  const [quest, setQuest] = useState<QuestState | undefined>(undefined);
  /** Whether this phone owns this season's Gold Pass (seasonPass.ts). */
  /** Moves on each time Cups' "Get the Gold Pass" sends the player to the Store. */
  const [goldFocus, setGoldFocus] = useState(0);
  const [goldOwned, setGoldOwned] = useState(false);

  /**
   * Pay the Gold row of the season pass up to the level reached.
   *
   * Called after every battle, when anything is bought or put back in the
   * Store, and once purchases have loaded at launch. Does nothing for a
   * player without the Gold Pass, and `claimGold` remembers what it has
   * paid, so calling it again is always safe.
   */
  const claimGoldLevels = () => {
    // Tester mode lends the Gold Pass (purchases.ts), so the row pays
    // without a purchase on record.
    const owned = goldPassUnlocked();
    setGoldOwned(owned);
    if (!owned) return;
    const claimed = claimGold(getProgress().season);
    if (claimed.reached.length === 0) return;
    // Coins and dice the Gold row hands to somebody who did not buy it are
    // free items like the coin codes, so they take the save off the shared
    // board the same way (and out of the Collector count they would feed).
    if (!hasGoldPass()) markCheated();
    setSeasonState(claimed.state);
    setSeason(claimed.state);
    for (const level of claimed.reached) {
      const paid = payPrize(asPrize(goldRewardFor(level)));
      const what = paid.item
        ? `You got the ${paid.item.name}!`
        : paid.insteadOf
          ? `You already had the ${paid.insteadOf.name}, so you got ${paid.coins} coins instead.`
          : `${paid.coins} coins.`;
      setRewards((queue) => [
        ...queue,
        {
          picture: paid.item ? pictureOfItem(paid.item) : { kind: 'coins' as const },
          name: `Gold level ${level}!`,
          kicker: 'GOLD PASS',
          note: `${what} See the whole pass in the Cups tab.`,
        },
      ]);
      if (paid.item) playFanfare();
    }
    setWallet({ ...getWallet() });
  };
  /*
    Purchases that land outside the Store screen — a parent approving an
    Ask to Buy, a replayed transaction, StoreKit connecting after launch
    — grant their coins and Gold Pass while nothing here is looking, so
    the purse and the Gold card would stay stale until the next battle.
    Tell this screen to look again, the same way the Store's own
    `onBought` does.
  */
  useEffect(
    () =>
      onPurchasesChanged(() => {
        setWallet({ ...getWallet() });
        claimGoldLevels();
      }),
    [],
  );
  /*
    And the sound of it landing — a coin pack, the Gold Pass, No More
    Ads, a starter pack — once per purchase, wherever it was bought and
    whenever it arrives. Marc: "give a little nice synthesized excitement
    when they purchase something". A Restore never fires this.
  */
  useEffect(() => onPurchaseGranted(playPurchase), []);
  const [aiFlash, setAiFlash] = useState(false);
  const [playerFlash, setPlayerFlash] = useState(false);

  // Refs mirroring state that gesture/timer callbacks need synchronously.
  const phaseRef = useRef<Phase>('pick');
  // Whether the dice are mid-roll, and how many throws this round has
  // had: the release handler reads both to tell a graze from a tap.
  const rollingRef = useRef(false);
  const throwsThisRoundRef = useRef(0);
  const difficultyRef = useRef<AiDifficultyId>('easy');
  const arenaIdRef = useRef<ArenaId>('castle');
  const modeRef = useRef<ModeId>('classic');
  const opponentRef = useRef<AiOpponent | null>(null);
  /*
    The tournaments, for finishRound to score a battle against.

    There is no longer any "am I in a cup?" flag, and that is the point.
    A cup used to be something you ENTERED, so a casual game started
    from the home screen could knock you out of one you had paid for —
    which needed a second flag to prevent, which then had to be cleared
    in four places. Now every finished battle is simply offered to every
    tournament, and each one decides for itself whether a battle in that
    mode at that difficulty counts. Nothing can be entered, so nothing
    can be entered by accident.
  */
  const cupsRef = useRef<TournamentDef[]>(TOURNAMENTS);
  const cupStatesRef = useRef<Record<string, TournamentState>>({});
  const unitsRef = useRef<PrisonerUnit[]>([]);
  const warRef = useRef<{ player: ColorDef; ai: ColorDef } | null>(null);
  const aiFreedRef = useRef<PrisonerColorId[]>([]);
  const countdownTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const calloutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /*
    A battle start that is waiting on an ad, and which start it is.

    startCountdown can wait up to six seconds for an owed ad to load, with
    nothing on screen. `startPendingRef` makes a second tap in that gap do
    nothing; `startEpochRef` lets quitToMenu (or a friendly battle taking
    over) cancel the pending start so it does not begin a battle the
    player has already left.
  */
  const startPendingRef = useRef(false);
  const startEpochRef = useRef(0);
  const lastSplash = useRef(0);
  /** A die of yours fell in this battle, for the "no splash" quest (quests.ts). */
  const splashedRef = useRef(false);
  /*
    THE BATTLE CLOCK (battleTimer.ts). A ref rather than state: the clock
    on the scoreboard reads it four times a second by itself
    (BattleClock.tsx), and state would re-render this whole screen and
    its board every time. `clockEpoch` moves only when a friendly
    battle's server puts the clock right, so the time-up is rescheduled.
  */
  const clockRef = useRef<ClockState>(newClock());
  const [clockEpoch, setClockEpoch] = useState(0);
  const readClock = useCallback(() => clockLeft(clockRef.current, Date.now()), []);
  const timeUpAtRef = useRef(0);

  const setPhaseBoth = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
    // A preview belongs to the home screen. If anything at all moves the
    // game off it, the preview goes too — otherwise its buy button would
    // still be live, and pressable, on top of a battle.
    if (next !== 'pick' && previewRef.current !== null) {
      previewRef.current = null;
      setPreview(null);
    }
    // The free chest's popup and a Mystery Box's sheet belong to the home
    // screen too, and they are CLOSED here, not only hidden. They were
    // drawn only while the phase was 'pick', so a friend's challenge
    // accepted with one up hid it for the battle and put it back over the
    // home screen afterwards. Every way off the home screen comes through
    // this function (quick match, a cup, the tutorial, an online match, a
    // friend battle), so this is the one place. Nothing is lost: the
    // prize is in the save before either show starts (openChest, openBox).
    if (next !== 'pick') {
      setChestUp(false);
      setBoxUp(null);
    }
  }, []);

  /*
    The 336 die-face pictures are painted ONLY while the player is on the
    menu with nothing open over it. They used to carry on through a
    battle, because the only stop condition was "is the app in the
    foreground": a player who tapped Play within the first ten or twenty
    seconds had chunks of up to ~0.8 s of painting land on the same
    thread as the dice physics, which stuttered the throws and slowed the
    clock. warmAllDieFaces already resets itself when it is stopped, so
    pausing here and starting it again on the way back to the menu loses
    nothing. "Nothing open over it" includes a popup since 5 Nov 2026
    (pausedForPopup): the first-launch tutorial sat on top of this.
  */
  const shouldWarmFaces = () =>
    activeRef.current &&
    phaseRef.current === 'pick' &&
    previewRef.current === null &&
    // Not under the loading screen: none of it is needed before home.
    launchedRef.current &&
    !pausedForPopup({ launched: launchedRef.current, popupOpen: popupRef.current !== null });

  /*
    And every battlefield's floor and ground, under the same rule, in
    slices beside the dice. A battlefield preview used to paint them on
    the tap, which is most of the second David saw on 18 Oct 2026 before
    the board appeared; since 21 Oct 2026 a board opened before its turn
    shows a quick stand-in floor and swaps the real one in.
  */
  const warmArenas = () => warmAllArenaTextures((run) => setTimeout(run, 0), shouldWarmFaces);

  useEffect(() => {
    // Not until the earlier stages have finished and handed over to it.
    if (!facesWarmableRef.current) return;
    if (!appActive || phase !== 'pick' || preview !== null || popup !== null) return;
    warmArenas();
    warmAllDieFaces((run) => setTimeout(run, 0), shouldWarmFaces, undefined, shelfBudget);
  }, [appActive, phase, preview, popup]);

  useEffect(() => {
    return () => {
      countdownTimers.current.forEach(clearTimeout);
      flashTimers.current.forEach(clearTimeout);
      if (calloutTimer.current) clearTimeout(calloutTimer.current);
      stopAnnouncer();
      setMusicScene('none');
    };
  }, []);

  const resetRace = useCallback(() => {
    // Color War: draw two distinct fighter colors for this round.
    let war: { player: ColorDef; ai: ColorDef } | null = null;
    if (modeRef.current === 'colorwar') {
      const shuffled = [...PRISONER_COLORS].sort(() => Math.random() - 0.5);
      war = { player: shuffled[0], ai: shuffled[1] };
    }
    warRef.current = war;
    setWarColors(war);
    const fresh = makeUnits(
      modeRef.current,
      PRISONER_COLORS,
      war?.player ?? null,
      war?.ai ?? null,
    );
    unitsRef.current = fresh;
    setUnits(fresh);
    aiFreedRef.current = [];
    setAiFreed([]);
    splashedRef.current = false;
    setRolledFaces(null);
    rollingRef.current = false;
    throwsThisRoundRef.current = 0;
    setRolling(false);
  }, []);

  /*
    THE BOARD IS BUSY: something on it is still moving.

    A battle is mostly waiting. The dice sit on the tray while somebody
    decides to tap, and the board was being redrawn sixty times a second
    to show a picture that had not changed — which on a phone is the
    single most expensive thing this game does. A three-minute Classic
    battle is perhaps a third dice in the air; a nine-minute Ultimate is
    far less.

    So the loop runs while anything moves and stops when nothing does.
    `rolling` covers the dice. This covers the prisoners, whose leaps
    take FLIGHT_SECONDS and are NOT tied to the player's roll — the
    opponent moves figures too, on its own timer, in Skirmish.

    A TIMER rather than a flag the animation clears, deliberately: the
    worst case of an over-long window is a second of wasted drawing,
    and the worst case of a missed clear would be a board frozen
    mid-leap. Every path that starts motion extends the window, and the
    window always ends.
  */
  const [boardBusy, setBoardBusy] = useState(false);
  const boardBusyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markBoardBusy = useCallback(() => {
    setBoardBusy(true);
    if (boardBusyTimer.current) clearTimeout(boardBusyTimer.current);
    boardBusyTimer.current = setTimeout(
      () => setBoardBusy(false),
      FLIGHT_SECONDS * 1000 + 400,
    );
  }, []);
  useEffect(
    () => () => {
      if (boardBusyTimer.current) clearTimeout(boardBusyTimer.current);
    },
    [],
  );

  const moveUnit = useCallback((key: string, station: Station) => {
    // Every prisoner leap in the game goes through here — the player's
    // and the opponent's — which is what makes this the one place the
    // render loop has to be told about.
    markBoardBusy();
    const next = unitsRef.current.map((u) =>
      u.key === key ? { ...u, station } : u,
    );
    unitsRef.current = next;
    setUnits(next);
    return next;
  }, [markBoardBusy]);

  const retreatCount = () =>
    unitsRef.current.filter((u) => u.station.kind === 'retreat').length;
  /**
   * The colours I have freed, for a friendly battle to send.
   *
   * Read off the board rather than kept as a second list, so the number
   * on the other phone is the number of figures standing in my retreat —
   * there is no way for the two to drift.
   */
  const retreatColorIds = () =>
    unitsRef.current
      .filter((u) => u.station.kind === 'retreat')
      .map((u) => u.colorId as string);
  const wallCount = () =>
    unitsRef.current.filter((u) => u.station.kind === 'wall').length;
  const jailCount = () =>
    unitsRef.current.filter((u) => u.station.kind === 'jail').length;
  /**
   * Color War stands both fighters' rescues along the same bottom row —
   * yours on the left three spots, your opponent's on the right three —
   * so counting has to go by COLOUR. retreatCount() would add the two
   * together and hand each side the other's score.
   */
  const warRetreatCount = (colorId: PrisonerColorId): number =>
    unitsRef.current.filter(
      (u) => u.station.kind === 'retreat' && u.colorId === colorId,
    ).length;

  const showCallout = useCallback((text: string, cue?: VoiceCue | null) => {
    setCallout({ key: Date.now(), text });
    if (calloutTimer.current) clearTimeout(calloutTimer.current);
    calloutTimer.current = setTimeout(() => setCallout(null), 2300);
    if (cue) playCue(cue);
  }, []);

  const submitCode = useCallback(() => {
    const typed = codeInput;
    setCodeInput('');
    // The codes are fourteen random characters kept only as hashes, so nothing
    // is compared with a word here: secretCodes.ts hashes what was typed
    // and says what, if anything, it does (David, 1 Nov 2026).
    const action = lookupCode(typed);
    if (action?.kind === 'admin') {
      persistUnlockAll(true);
      setUnlockAll(true);
      // Tester mode also lends everything that costs money: tell the shelf
      // and the Gold card to look again (purchases.ts).
      noteTesterModeChanged();
      setCodeFeedback('Everything unlocked. Have fun testing!');
      playFanfare();
    } else if (action?.kind === 'coins') {
      const coins = writeCoins(action.amount);
      setWallet({ ...getWallet() });
      // No coin emoji here: the game draws its own gold coin now, and
      // this line sitting one tap away from the HUD was the last place
      // still showing the other one.
      setCodeFeedback(`Coins set to ${coins.toLocaleString()}.`);
      playFanfare();
    } else if (action?.kind === 'reset') {
      const removed = clearPurchases(coinShopItemIds());
      setWallet({ ...getWallet() });
      // A wiped skin may still be the equipped one. activeDieBody already
      // falls back, but the Inventory would show "equipped" on a card it
      // also shows as locked, so put the loadout back to the free dice.
      setLoadout({ ...equipSkin(DEFAULT_SKIN_ID) });
      setCodeFeedback(
        removed === 0
          ? "Nothing to clear. You haven't bought anything yet."
          : `${removed} bought ${removed === 1 ? 'item' : 'items'} cleared. Coins kept.`,
      );
      playClick();
    } else if (action?.kind === 'trophies') {
      const result = writeTrophies(action.amount);
      setTrophies(result.trophies);
      // Going down relocks things, so the equipped skin may no longer be
      // owned. activeDieBody falls back on its own, but the Inventory would
      // still print "equipped" on a card it also shows as locked.
      setLoadout({ ...getLoadout() });
      if (result.newUnlocks.length > 0) {
        setRewards((queue) => [
          ...queue,
          ...result.newUnlocks.map((tier) => ({
            picture: { kind: 'tier' as const, id: tier.id },
            name: tier.name,
            kicker: 'NEW REWARD UNLOCKED',
            note: "It's in your Inventory. Use it anytime.",
          })),
        ]);
      }
      setCodeFeedback(`Trophies set to ${result.trophies.toLocaleString()}.`);
      playFanfare();
    } else if (action?.kind === 'lock') {
      persistUnlockAll(false);
      setUnlockAll(false);
      // Back to the real record of what was bought (purchases.ts).
      noteTesterModeChanged();
      setCodeFeedback('Tester mode off. Back to earning things the normal way.');
    } else if (typed.trim()) {
      setCodeFeedback("Hmm, that's not the secret code…");
    }
  }, [codeInput]);

  const handleMoatSink = useCallback(() => {
    const now = Date.now();
    if (phaseRef.current === 'battle') splashedRef.current = true;
    if (now - lastSplash.current < 2500 || phaseRef.current !== 'battle') return;
    lastSplash.current = now;
    // In the words of the battlefield: a pond at the castle, a lake in
    // the jungle, and on the station a die does not sink at all — it
    // falls out through the hatch.
    showCallout(obstacleLook(arenaIdRef.current).words.sink);
  }, [showCallout]);

  const quitToMenu = useCallback(() => {
    countdownTimers.current.forEach(clearTimeout);
    // The win's picture belongs to the result screen being left.
    forgetWinShot();
    /*
      Callout timers too, not only the countdown. They were cleared only
      on unmount, so the list grew for the whole session, and the
      "UNLOCKED" callout set just before leaving still fired on the menu.
    */
    flashTimers.current.forEach(clearTimeout);
    flashTimers.current = [];
    // A start still waiting on an ad must not begin a battle after this.
    startEpochRef.current += 1;
    startPendingRef.current = false;
    /*
      LEAVING A FRIENDLY BATTLE ENDS IT. This used to clear neither
      `friendly` nor its ref, so the live sync kept pulsing from the menu
      (the friend never saw you leave), challenge polling stayed off, and
      the next ordinary battle ran with no AI rolls and paid nothing —
      all because it still believed it was in a friendly. Same wording to
      the server as finishRound's loss path; fire-and-forget, since the
      menu must not wait on a network. Read before resetRace empties the
      board, and harmless a second time because the ref is cleared.
    */
    const leaving = friendlyRef.current;
    if (leaving) {
      const who = meRef.current;
      if (who) {
        void pulseBattle(who, leaving.battleId, retreatColorIds(), { leave: true });
      }
      setFriendly(null);
      friendlyRef.current = null;
    }
    /*
      LEAVING THE RESULT SCREEN ENDS THE REMATCH (rematch.ts). My own
      ask is taken back, and a rematch the other player asked for is
      declined — so their room says "has gone" now rather than in ten
      minutes. Fire-and-forget, as the leave above is; a cancel that
      finds the invite already over is refused and nothing minds.
    */
    const again = rematchRef.current;
    if (again) {
      const who = meRef.current;
      const wait = rematchWaitRef.current;
      if (who && wait?.inviteId) void answerChallenge(who, wait.inviteId, 'cancel');
      const asked = incomingRef.current.find((c) => isRematchOf(c, again.battleId));
      if (who && asked) void answerChallenge(who, asked.id, 'decline');
      if (asked) {
        setChallenges((c) => ({ ...c, incoming: c.incoming.filter((x) => x.id !== asked.id) }));
      }
      setBanner(null);
      clearRematch();
    }
    setFriendReady(false);
    skipSearchRef.current = false;
    practiceRef.current = false;
    setPractice(false);
    stopAnnouncer();
    resetRace();
    setCallout(null);
    setMatchNote(null);
    setPhaseBoth('pick');
    /*
      Leaving the result screen is a moment for an ad, if one is already
      in hand.

      Deliberately NOT the waiting kind. The menu appears immediately
      either way, and this player is already looking at it — an ad
      that turned up six seconds later, over the menu, would be worse
      than none. A due ad that cannot be shown now is kept owed, and the
      next Start battle pays it.
    */
    void showAdIfDue({ wait: false });
  }, [resetRace, setPhaseBoth, clearRematch, forgetWinShot]);

  /*
    THE FRIEND NEVER CAME. The server closes a waiting room nobody joined
    within JOIN_WAIT_MS (or that the friend left), and this phone's own
    safety net does the same if that word cannot get through. Straight
    back to the menu with a line saying so — no result screen, because
    there was no battle — and no `leave`, because the room is already
    closed. A friendly pays nothing and owes no ad, so none is offered.
  */
  const friendNoShow = useCallback(() => {
    const gone = friendlyRef.current;
    if (!gone) return;
    if (gone.kind === 'match') {
      matchNoShowRef.current?.();
      return;
    }
    countdownTimers.current.forEach(clearTimeout);
    flashTimers.current.forEach(clearTimeout);
    flashTimers.current = [];
    startEpochRef.current += 1;
    startPendingRef.current = false;
    setFriendly(null);
    friendlyRef.current = null;
    setFriendReady(false);
    stopAnnouncer();
    resetRace();
    setMatchNote(null);
    setPhaseBoth('pick');
    showCallout(noShowLine(gone.opponentName), 'lookout');
  }, [resetRace, setPhaseBoth, showCallout]);

  const finishRound = useCallback(
    (outcome: 'won' | 'lost' | 'tie') => {
      setPhaseBoth(outcome);
      /*
        THE PICTURE OF THE WIN, taken right here, before anything else
        — the board as it is, dice where they landed, no result screen
        over it yet. Only a win: a loss or a tie takes no picture and so
        offers no sharing. Cheap (a copy of the frame and a native JPEG)
        and fire-and-forget; a capture that fails is simply no button.
      */
      if (outcome === 'won') {
        void captureBoard(rendererRef.current).then((shot) => {
          if (shot && phaseRef.current === 'won') setWinShot(shot);
        });
      }
      /*
        A FRIENDLY BATTLE PAYS NOTHING, as David asked — "a trophyless
        friendly battle". No trophies, no coins, no cup progress, and
        nothing reported to Game Center.

        It also does not count toward the ad every third game.
        Charging somebody an interstitial for playing with their brother
        would be the wrong thing to monetise, and an ad landing between
        two people who are both waiting to play again breaks the one
        thing this mode is for.

        Done first and with a `return`, so none of the paying paths below
        can be reached by accident when a fifth one is added. Practice
        from Settings takes the same return (stakes.ts).
      */
      const playing = friendlyRef.current;
      if (playing) {
        const who = meRef.current;
        if (who) {
          // Tell the server, and only claim to have WON if we did. A
          // loss is already known there — it was their claim.
          void pulseBattle(who, playing.battleId, retreatColorIds(), {
            claimWin: outcome === 'won',
            leave: outcome !== 'won',
          });
        }
        setFriendly(null);
        friendlyRef.current = null;
        // Settled normally, so not a walk-out at the next launch.
        if (playing.kind === 'match') forgetMatch();
        /*
          And it can be played AGAIN, with the same person: the result
          screen's "Play again with Marc" reads this (rematch.ts). The
          ten minutes count from here, this phone's reckoning of the end
          — a moment before the server's, which is the safe side of it.
        */
        const again = {
          battleId: playing.battleId,
          opponentId: playing.opponentId,
          opponentName: playing.opponentName,
          kind: playing.kind,
          endedAt: Date.now(),
        };
        setRematch(again);
        rematchRef.current = again;
        setRematchWait(null);
        rematchWaitRef.current = null;
        rematchMissesRef.current = 0;
      }
      /*
        WHAT THIS BATTLE COUNTS TOWARD comes from one table, stakes.ts
        (Marc, 4 Nov 2026: "the online battle should ... count towards
        everything"). Online and computer battles count for everything,
        the ad tally included — the ad still only ever SHOWS at a start or
        on leaving the result screen (ads.ts), never between two people
        mid-battle. A friendly or a practice battle counts for nothing.
      */
      const stakes = stakesFor(battleKindOf(playing?.kind ?? null, practiceRef.current));
      if (paysNothing(stakes)) {
        setLastDelta(0);
        setLastCoins(0);
        setLastXp(0);
        return;
      }
      // Counted here, at the real end of the game, but NOT shown here —
      // see src/game/ads.ts. An interstitial over the fanfare and the
      // trophy count would bury the reward the player just earned.
      noteGameFinished();
      // Beside it on purpose: this is the one line every finished battle
      // reaches exactly once, ties included — they return early below,
      // before any trophy is moved.
      const record = notePlayed(difficultyRef.current, modeRef.current);
      setPlayed(record.played);
      setModePlayed(record.modePlayed);
      /*
        WALKING OUT PAYS NOTHING (10 Dec 2026). Leave battle is an
        ordinary loss, and a loss pays a few coins and some experience,
        so starting a Hard battle and leaving in the countdown was the
        fastest way in the game to earn both: about ten seconds a go,
        free below the trophy floor. A battle walked out of still costs
        its trophies and ends a cup run and a winning streak; it earns no
        coins and no experience and does not count as a battle played
        for today's quest.
      */
      const walkedOut = walkedOutRef.current;
      walkedOutRef.current = false;
      const coins = walkedOut ? 0 : awardCoins(outcome, difficultyRef.current);
      setWallet({ ...getWallet() });
      setLastCoins(coins);

      /*
        EVERY TOURNAMENT IS OFFERED THIS BATTLE, and each decides for
        itself whether it counts — `advance` compares the battle's mode
        and difficulty against its own and returns the state unchanged if
        they do not match.

        Offering it to all of them rather than to "the one you entered"
        is the whole shape of the rework. It means a Hard Ultimate win
        counts toward the Ultimate Gauntlet whether you started it from
        the Cups tab or from Play, and it means two tournaments asking
        for the same mode and difficulty both move at once. It also means
        there is nothing to enter, nothing to abandon, and no way to
        damage a run you did not know you were in — a loss only ever
        resets a streak, and a streak costs nothing to rebuild.

        Deliberately inside the paid path, below the friendly-battle
        return: a trophyless battle against your brother pays no coins,
        no trophies and no cup progress either.
      */
      /*
        Scored against the cups the Cups tab shows as RUNNING, not
        everything the phone fetched. The feed carries closed cups, cups
        that open next week and cups beyond the two on the tab, and a
        battle used to move all of them and pay prizes for cups the
        player was told were not running.
      */
      const scored = scoreBattle(scorableTournaments(withRotation(cupsRef.current, Date.now()), todayStamp()), cupStatesRef.current, {
        mode: modeRef.current,
        difficulty: difficultyRef.current,
        outcome,
      });
      for (const [id, state] of Object.entries(scored.changed)) {
        setTournamentState(id, state);
      }
      if (Object.keys(scored.changed).length > 0) {
        setCupStates((prev) => ({ ...prev, ...scored.changed }));
      }
      for (const cup of scored.won) {
        /*
          The prize, paid on the spot. `payPrize` does the granting —
          coins, trophies, and the die or battlefield if there is one —
          and hands back what it actually gave, which is not always what
          the card promised: an item already in the cupboard is paid as
          its shelf price in coins instead.
        */
        // The cup's id goes with it: a holiday's cup is the one cup
        // that may hand over a holiday dice (holidayCups.ts).
        const paid = payPrize(cup.prize, undefined, cup.id);
        setWallet({ ...getWallet() });
        setTrophies(getProgress().trophies);
        const won = paid.item
          ? `${paid.coins} coins, ${paid.trophies} trophies and the ${paid.item.name}.`
          : paid.insteadOf
            ? `${paid.coins} coins and ${paid.trophies} trophies. You already had the ${paid.insteadOf.name}, so you got coins for it instead.`
            : `${paid.coins} coins and ${paid.trophies} trophies.`;
        setRewards((queue) => [
          ...queue,
          {
            picture: paid.item ? pictureOfItem(paid.item) : { kind: 'trophy' as const },
            name: `${cup.name} won!`,
            kicker: 'CUP WON',
            note: `${cup.target} in a row. ${won}`,
          },
          // A tier crossed by the trophies just paid unlocks here rather
          // than on the next ordinary win, which would be a reward
          // arriving with no explanation attached to it.
          ...paid.unlocked.map((tier) => ({
            picture: { kind: 'tier' as const, id: tier.id },
            name: tier.name,
            kicker: 'NEW REWARD UNLOCKED',
            note: "It's in your Inventory. Use it anytime.",
          })),
        ]);
        playFanfare();
      }

      /*
        THE SEASON PASS. Every finished battle against the computer earns
        experience — a loss too, a win more, Hard most — and each level
        reached is paid on the spot through `payPrize`, the same road a
        cup prize takes. Inside the paid path, below the friendly-battle
        return, for the same reason the coins are: a friendly battle
        against your brother fills nobody's pass.
      */
      const xp = walkedOut ? 0 : battleXp(outcome, difficultyRef.current);
      /*
        TODAY'S QUEST (quests.ts), counted here for the same reason: below
        the friendly-battle return, so a friendly never moves one. A
        quest this battle finishes adds its experience to the same
        `addXp`, so its levels are paid by the loop below like any other.
      */
      const quested = countQuestBattle(getProgress().quest, {
        outcome,
        difficulty: difficultyRef.current,
        mode: modeRef.current,
        freed: warRef.current ? warRetreatCount(warRef.current.player.id) : retreatCount(),
        splashed: splashedRef.current,
        forfeit: walkedOut,
      });
      if (quested.state && quested.state !== getProgress().quest) {
        setQuestState(quested.state);
        setQuest(quested.state);
      }
      if (quested.finished) {
        const words = questDoneWords(quested.finished);
        setRewards((queue) => [...queue, { picture: { kind: 'trophy' as const }, kicker: "TODAY'S QUEST", ...words }]);
      }
      const climbed = addXp(getProgress().season, xp + quested.xp);
      setSeasonState(climbed.state);
      setSeason(climbed.state);
      setLastXp(xp);
      for (const level of climbed.reached) {
        const reward = rewardFor(level);
        const paid = payPrize(asPrize(reward));
        setWallet({ ...getWallet() });
        setTrophies(getProgress().trophies);
        const what = paid.item
          ? `You got the ${paid.item.name}!`
          : paid.insteadOf
            ? `You already had the ${paid.insteadOf.name}, so you got ${paid.coins} coins instead.`
            : paid.coins > 0
              ? `${paid.coins} coins.`
              : `${paid.trophies} trophies.`;
        setRewards((queue) => [
          ...queue,
          {
            picture: paid.item
              ? pictureOfItem(paid.item)
              : { kind: paid.coins > 0 ? ('coins' as const) : ('trophy' as const) },
            name: `Season level ${level}!`,
            kicker: 'SEASON PASS',
            note: `${what} See the whole pass in the Cups tab.`,
          },
          ...paid.unlocked.map((tier) => ({
            picture: { kind: 'tier' as const, id: tier.id },
            name: tier.name,
            kicker: 'NEW REWARD UNLOCKED',
            note: "It's in your Inventory. Use it anytime.",
          })),
        ]);
        if (paid.item) playFanfare();
      }
      // A Gold Pass holder is paid the Gold row for the same levels.
      claimGoldLevels();

      if (outcome === 'tie') {
        showCallout("It's a tie!", 'tie');
        setLastDelta(0);
        return;
      }
      const result = applyMatchResult(
        outcome === 'won',
        difficultyRef.current,
        modeRef.current,
      );
      setTrophies(result.trophies);
      if (result.newUnlocks.length > 0) {
        setRewards((queue) => [
          ...queue,
          ...result.newUnlocks.map((tier) => ({
            picture: { kind: 'tier' as const, id: tier.id },
            name: tier.name,
            kicker: 'NEW REWARD UNLOCKED',
            note: "It's in your Inventory. Use it anytime.",
          })),
        ]);
      }
      setWins(getProgress().wins);
      setModeWins(getProgress().modeWins);
      setLastDelta(result.delta);
      // Game Center gets the whole picture after every battle, win or
      // lose. Deliberately not awaited: it reaches the network, and the
      // victory fanfare must not wait on Apple to answer.
      syncGameCenter();
      if (outcome === 'won') {
        playFanfare();
        showCallout('Victory!', 'win');
        /*
          Apple's own star sheet, a few seconds after a win, while the
          player is looking at their result (src/game/review.ts decides
          whether; askForReview.ts never throws). Not when a reward pop-up
          is queued, so two things never fight for the screen. A flash
          timer on purpose: "play again" clears these, so it can never
          land on a battle that has started.
        */
        if (result.newUnlocks.length === 0) {
          const won = getProgress().wins;
          const totalWins = won.easy + won.medium + won.hard;
          flashTimers.current.push(
            setTimeout(() => {
              void maybeAskForReview(totalWins);
            }, 3500),
          );
        }
        if (result.newUnlocks.length > 0) {
          const unlock = result.newUnlocks[result.newUnlocks.length - 1];
          flashTimers.current.push(
            setTimeout(
              () => showCallout(`UNLOCKED: ${unlock.name}!`, 'congrats'),
              1900,
            ),
          );
        }
      } else {
        showCallout(`Oh no! ${opponentRef.current?.name ?? 'Your rival'} wins!`, 'lose');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
          () => {},
        );
      }
    },
    [setPhaseBoth, showCallout],
  );

  /**
   * Start of a round: pick the rival, then show who it is for a couple of
   * seconds before the countdown. `beginCountdown` is the old body of this
   * function and runs when the reveal finishes.
   */
  /**
   * Which menu page is showing. A battle always takes the screen back —
   * being three rounds into a cup with the Store open would be nonsense.
   */
  // finishRound runs from a callback created once, so the cups are read
  // through refs rather than captured values.
  cupsRef.current = cups;
  cupStatesRef.current = cupStates;

  /*
    Memoised, because FriendsScreen refreshes whenever it changes.

    Built inline in the JSX, this object was a NEW object on every single
    render of this screen — which meant every render while Friends was
    open re-published the profile, re-fetched the list, and flipped the
    page back to its loading spinner. A tap anywhere was enough.

    COUNTS, never lists. A friend seeing "22 dice sets" is the
    interesting fact; sending which 22 would be a bigger payload saying
    less.
  */
  const friendStats = useMemo(
    () => ({
      trophies,
      wins,
      modeWins,
      diceOwned: DICE_SKINS.filter((s) => isSkinUnlocked(s.id, trophies)).length,
      arenasOwned: ARENA_ORDER.filter((id) => isArenaUnlocked(id, trophies)).length,
      favouriteDie: loadout.skinId,
      favouriteArena: loadout.arenaId,
    }),
    [trophies, wins, modeWins, loadout.skinId, loadout.arenaId],
  );

  const menuTab: Tab | null =
    phase === 'pick' && tab !== 'play' ? tab : null;

  /*
    The Store and the Inventory build about seventy cards each, and
    rebuilding them cost roughly a second EVERY time the tab was opened,
    not just the first (David, 10 Sep 2026). They are now built once and
    then hidden rather than thrown away, so the cost is paid a single
    time. Nothing else on the bar is heavy enough to be worth keeping
    alive, so nothing else is.
  */
  const [builtHeavyTabs, setBuiltHeavyTabs] = useState<Record<string, boolean>>({});
  // Both pages are up: the loading screen's 'pages' step (launchReady.ts).
  useEffect(() => {
    if (builtHeavyTabs.store && builtHeavyTabs.inventory) reportStep('pages');
  }, [builtHeavyTabs]);
  useEffect(() => {
    if (menuTab !== 'store' && menuTab !== 'inventory') return;
    setBuiltHeavyTabs((seen) => (seen[menuTab] ? seen : { ...seen, [menuTab]: true }));
  }, [menuTab]);

  /*
    Is this heavy tab on screen RIGHT NOW?

    The `|| menuTab === id` half is the whole point, and it is not
    redundant with the effect above. David, 10 Sep 2026: "now when you
    click on the store and inventory tabs, it shows the Home Screen for a
    split second before loading in."

    An effect runs AFTER the render it belongs to has been painted. So
    the first tap on Store rendered a frame in which the tab had changed
    but `builtHeavyTabs.store` was still false — nothing to draw, and the
    board showing through where the Store should be — and only the NEXT
    render, triggered by the effect, put the page up. One frame of the
    wrong screen, exactly as described.

    Asking during render instead means the page is in the very first
    frame that knows about the tap. The effect still runs, and still
    matters: it is what keeps the page mounted after you leave, which is
    what made the second visit free in v1.75.0.
  */
  const heavyTabUp = (id: 'store' | 'inventory') => builtHeavyTabs[id] === true || menuTab === id;


  /*
    Close Friends when the player NAVIGATES, not when they are simply
    somewhere other than Ranks.

    This used to read `if (menuTab !== 'leaderboard')`, which was right
    while the only door into Friends was a button on the Ranks page.
    When Friends moved to the corner of the home screen on 10 Sep 2026
    that rule became a trap: the home screen has no menu tab at all, so
    the page opened and this effect shut it in the same breath — one tap,
    nothing happens, no way to tell why.

    Comparing against the PREVIOUS tab keeps what the old rule was
    actually for. Tapping Store while Friends is open still closes it, so
    the highlight and the screen never disagree; opening it from the home
    screen and standing still leaves it open.
  */
  const tabBeforeRef = useRef(menuTab);
  useEffect(() => {
    const moved = tabBeforeRef.current !== menuTab;
    tabBeforeRef.current = menuTab;
    if (moved) setShowFriends(false);
  }, [menuTab]);

  // Leaving Settings clears the code feedback — the Done button used to
  // do this on its way out, and without it "10,000 coins added!" would
  // still be sitting there next time you opened the page.
  useEffect(() => {
    if (popup !== 'settings') setCodeFeedback(null);
  }, [popup]);

  /**
   * Set the board up the way a cup wants it and go and play.
   *
   * A convenience, NOT a gate: this pins the mode and the difficulty and
   * moves to the Play tab, and a battle played that way would count
   * toward the cup whether it started here or not. Nothing is entered
   * and nothing is spent — there is no state to get into, which is why
   * there is no way out of one either.
   */
  const playCup = useCallback((cup: TournamentDef) => {
    setMode(cup.mode);
    modeRef.current = cup.mode;
    setDifficulty(cup.difficulty);
    difficultyRef.current = cup.difficulty;
    setTab('play');
  }, []);

  /*
    `origin` no longer decides anything and is kept only because the
    call sites read better for saying which kind of battle they are
    starting. It used to arm the cup flag — see cupsRef for why there is
    no longer a flag to arm.
  */
  const startCountdown = useCallback((origin: 'casual' | 'again' | 'friendly' | 'practice' = 'casual') => {
    /*
      ONE START AT A TIME. While an owed ad loads, nothing is on screen
      for up to six seconds, and a second tap on Play used to start the
      battle itself; then the first wait ended, reset the race and showed
      the ad over a round in progress. A friendly battle is the exception:
      it is real and happening now, so it cancels a pending start (the
      epoch moves on and that start gives up) rather than being ignored.
    */
    if (origin === 'friendly') {
      startEpochRef.current += 1;
    } else if (startPendingRef.current) {
      return;
    }
    startPendingRef.current = true;
    // A new battle: the last win's picture is done with.
    forgetWinShot();
    // Practice from Settings; "Play again" keeps whatever the last one was.
    if (origin !== 'again') {
      practiceRef.current = origin === 'practice';
      setPractice(origin === 'practice');
    }
    const epoch = startEpochRef.current;
    const startedFrom = phaseRef.current;
    // Timers from the last battle (callouts, flashes) end with it.
    flashTimers.current.forEach(clearTimeout);
    flashTimers.current = [];
    /*
      The battle waits BEHIND the ad, rather than starting under it.

      Same moment as quitToMenu: the player is leaving the result screen,
      this time straight into another battle. showAdIfDue used to be
      fire-and-forget, and the matching overlay, its 1100/1800ms arm and
      go timers and then the AI's roll interval are all ordinary JS
      timers — which do not pause under a native full-screen ad. A
      player who got an interstitial here closed it to find the battle
      already running and the rival ahead of them.

      showAdIfDue resolves immediately when no ad is due, so the ordinary
      path costs one microtask.

      THIS is the one that waits, since 11 Sep 2026 — David: "make sure
      the ad happens when you press play again or start battle". It will
      start the SDK and fetch an ad rather than skipping, for up to
      six seconds, because a pause before a battle starts is a pause
      before a game rather than an interruption of one.
    */
    /*
      NOT before a live friendly battle. The other phone starts at once and
      keeps playing, so an ad here (and the wait for it) meant coming back
      already behind, and finishRound promises no ad lands between two
      people playing. The ad stays owed (adDue is untouched) and the next
      ordinary start pays it.
    */
    const adFirst: Promise<unknown> =
      origin === 'friendly' ? Promise.resolve() : showAdIfDue({ wait: true });
    void adFirst.then(() => {
      // Quit, or taken over by a friendly battle, while the ad was loading.
      if (startEpochRef.current !== epoch) return;
      startPendingRef.current = false;
      // The player has left the screen this start came from.
      if (phaseRef.current !== startedFrom) return;
      // A friendly's opponent is the friend (startFriendly), never a bot.
      if (origin !== 'friendly') {
        const rival = pickOpponent(opponentRef.current ?? undefined);
        opponentRef.current = rival;
        setOpponent(rival);
      }
      resetRace();
      /*
        A full clock for every battle. It stays stopped through the
        reveal and the countdown and only runs from "BATTLE!" (see the
        clock's effect), so they cost nobody any time. Set here rather
        than at "BATTLE!" because a friendly battle's server may already
        have put it right by then.
      */
      clockRef.current = newClock();
      // Fresh obstacle spots every battle.
      setLayout(generateObstacleLayout(difficultyRef.current));
      setRound((r) => r + 1);
      setCallout(null);
      setMatchNote(null);
      setPhaseBoth('matching');
    });
  }, [resetRace, setPhaseBoth, forgetWinShot]);

  const beginCountdown = useCallback(() => {
    skipSearchRef.current = false;
    /*
      An online battle is written down as it starts (pendingMatch.ts), so
      closing the app mid-battle still counts as a loss at the next
      launch. Not in the waiting room: nobody has played yet there.
    */
    const live = friendlyRef.current;
    if (live && live.kind === 'match') {
      rememberMatch({ battleId: live.battleId, mode: modeRef.current, difficulty: difficultyRef.current });
    }
    setTargetSpot(isTestFlightBuild() && !live ? pickTargetSpot(layoutRef.current) : null);
    setPhaseBoth('arm');
    playCue('ready');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    countdownTimers.current.forEach(clearTimeout);
    countdownTimers.current = [
      setTimeout(() => {
        setPhaseBoth('go');
        playCue('go');
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        playThrow();
      }, 1100),
      setTimeout(() => {
        setPhaseBoth('battle');
      }, 1800),
    ];
  }, [setPhaseBoth, setTargetSpot]);

  // The target spot is only ever on the board during a battle.
  useEffect(() => {
    if (phase !== 'arm' && phase !== 'go' && phase !== 'battle' && targetRef.current) {
      setTargetSpot(null);
    }
  }, [phase, setTargetSpot]);

  // Background music, by phase.
  /*
    What the music hears. The home screen and every menu under it are the
    lobby; the countdown and the race are the battle; the result screens
    are silent until the next choice. The music level is not a
    dependency: the player can move that slider mid-battle and the loop
    follows it without being restarted (see syncMusic in sounds.ts) — and
    a pause or an app switch keeps the same phase, so the same track.

    Not while the two-player screen is up: it says what it wants itself,
    and this effect speaks again when it closes, so the lobby comes back.
  */
  useEffect(() => {
    if (twoPlayer) return;
    if (phase === 'pick' || phase === 'matching') {
      // Looking for an opponent is still the lobby. The battle track is as
      // long as the battle and starts with its clock (David, 8 Dec 2026:
      // "Make sure all the songs fit the game length"), so it cannot also
      // play through a search of anything up to fifteen seconds.
      setMusicScene('lobby');
    } else if (phase === 'arm' || phase === 'go' || phase === 'battle') {
      setMusicScene('battle');
    } else {
      setMusicScene('none');
    }
  }, [phase, twoPlayer]);

  /*
    THE BUILD-UP. Marc, 5 Nov 2026: "as there's only like one more player
    to save then it gets a little bit more intense". The rule is in
    src/game/musicIntensity.ts; this reads the counts off the same state
    the scoreboard draws from — the board for my rescues (and in Color War
    the rival's, by colour), `aiFreed` for the computer's or a friend's —
    so every mode and every kind of opponent is covered in one place. Once
    hot the music stays hot for the rest of the battle; a fresh battle
    starts cool (sounds.ts).
  */
  useEffect(() => {
    if (phase !== 'battle') return;
    const freed = (kind: PrisonerUnit['station']['kind'], colorId?: PrisonerColorId) =>
      units.filter(
        (u) => u.station.kind === kind && (colorId === undefined || u.colorId === colorId),
      ).length;
    let mine: number;
    let theirs: number;
    let total: number;
    if (mode === 'colorwar') {
      const war = warRef.current;
      if (!war) return;
      mine = freed('retreat', war.player.id);
      theirs = freed('retreat', war.ai.id);
      total = 3;
    } else if (mode === 'skirmish') {
      // No count wins Skirmish — it ends when the shared jail is empty, so
      // the question is whether one prisoner is left in it.
      total = PRISONER_COLORS.length;
      mine = total - freed('jail');
      theirs = 0;
    } else {
      mine = freed('retreat');
      theirs = aiFreed.length;
      total = PRISONER_COLORS.length;
    }
    if (oneFromWinning(mine, theirs, total)) setMusicIntensity(true);
  }, [phase, mode, units, aiFreed]);

  // The AI opponent: fair virtual rolls on a fixed cadence while battling.
  // What a match DOES depends on the mode.
  useEffect(() => {
    if (phase !== 'battle') {
      // A new battle starts the rival's wait from the top.
      aiWaitRef.current = null;
      return;
    }
    /*
      And not while the phone is in a pocket. A setInterval keeps firing
      through a lock screen, so the opponent used to carry on rolling —
      with haptics, sound and React state — for a battle nobody was
      watching, until the player came back to find they had lost. It
      resumes on return, which is also the fair thing.

      Nor while the battle menu is open (battleLive): the same pause.
    */
    if (!battleLive) return;
    /*
      AND NOT WHEN THE OPPONENT IS A PERSON.

      In a friendly battle the rival's prisoners are moved by the live
      sync, from what their phone reports. Leaving this timer running
      would have a bot rolling dice into the same state, so the two would
      fight over `aiFreedRef` and the score would jump about.
    */
    if (friendlyRef.current) return;
    const { rollIntervalMs } = AI_DIFFICULTIES[difficulty];
    const rivalRolls = () => {
      // The interval outlives the winning roll by a tick: it is cleared
      // in the effect cleanup, which runs after the commit. Without this
      // a tick landing between the player's winning settle and that
      // cleanup can call finishRound a second time, and the AI carries
      // on rolling after the game is over. Same guard as handleSettled.
      if (phaseRef.current !== 'battle') return;
      const roll = rollAiDice();
      const [a, b] = roll;
      if (a.id !== b.id) return;
      const m = modeRef.current;
      const aiPing = () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        setAiFlash(true);
        flashTimers.current.push(setTimeout(() => setAiFlash(false), 650));
      };

      if (m === 'classic' || m === 'ultimate') {
        // AI races its own abstract set of six.
        if (aiFreedRef.current.includes(a.id)) {
          if (m === 'ultimate') {
            // Prisoner exchange bites the AI too!
            const next = aiFreedRef.current.filter((c) => c !== a.id);
            aiFreedRef.current = next;
            setAiFreed(next);
            showCallout(`Ha! ${opponentRef.current?.name}'s ${a.label} was captured again!`);
          }
          return;
        }
        const next = [...aiFreedRef.current, a.id];
        aiFreedRef.current = next;
        setAiFreed(next);
        aiPing();
        const ac = next.length;
        const pc = retreatCount();
        if (ac === PRISONER_COLORS.length) {
          finishRound('lost');
        } else if (ac === PRISONER_COLORS.length - 1) {
          showCallout('They need just ONE more. Hurry!', 'hurry');
        } else if (ac === pc && pc > 0) {
          showCallout(`${opponentRef.current?.name} ties it up ${ac}–${pc}!`, 'lookout');
        } else if (ac === pc + 1) {
          showCallout(`${opponentRef.current?.name} freed ${a.label}. You're falling behind!`, 'lookout');
        } else {
          showCallout(`${opponentRef.current?.name} freed ${a.label}!`, 'lookout');
        }
        return;
      }

      if (m === 'skirmish') {
        // Shared pool: grab the prisoner if it's still in jail.
        const unit = unitsRef.current.find(
          (u) => u.colorId === a.id && u.station.kind === 'jail',
        );
        if (!unit) return;
        moveUnit(unit.key, { kind: 'wall', index: laneOf(unit) });
        aiPing();
        const pc = retreatCount();
        const ac = wallCount();
        if (jailCount() === 0) {
          finishRound(pc > ac ? 'won' : pc < ac ? 'lost' : 'tie');
        } else {
          showCallout(`${opponentRef.current?.name} GRABBED ${a.label}! ${pc}–${ac}`, 'lookout');
        }
        return;
      }

      // Color War: only the AI's own color counts.
      const war = warRef.current;
      if (!war || a.id !== war.ai.id) return;
      const unit = unitsRef.current.find(
        (u) => u.colorId === war.ai.id && u.station.kind === 'jail',
      );
      if (!unit) return;
      // Its own lane, which in Color War is one of the right three
      // (makeUnits gives the opponent's three jail cells 3, 4 and 5).
      moveUnit(unit.key, { kind: 'retreat', index: laneOf(unit) });
      aiPing();
      const ac = warRetreatCount(war.ai.id);
      if (ac >= 3) {
        finishRound('lost');
      } else if (ac === 2) {
        showCallout(`${opponentRef.current?.name} has 2 of 3. Hurry!`, 'hurry');
      } else {
        showCallout(`${opponentRef.current?.name} rescued a ${war.ai.label}!`, 'lookout');
      }
    };
    /*
      THE RIVAL'S WAIT SURVIVES A PAUSE. This was a setInterval started
      afresh every time the battle came back to life, so each Resume
      handed the player a full interval before the rival's next roll, and
      opening and closing the menu often enough meant it never rolled.
      Now what was left of the wait when the battle stopped is what is
      left when it starts again, the way the clock already works.
    */
    let dueAt = Date.now() + (aiWaitRef.current ?? rollIntervalMs);
    aiWaitRef.current = null;
    let id: ReturnType<typeof setTimeout>;
    const arm = () => {
      id = setTimeout(() => {
        dueAt = Date.now() + rollIntervalMs;
        arm();
        rivalRolls();
      }, Math.max(0, dueAt - Date.now()));
    };
    arm();
    return () => {
      clearTimeout(id);
      aiWaitRef.current = Math.max(0, dueAt - Date.now());
    };
  }, [phase, battleLive, difficulty, finishRound, moveUnit, showCallout]);

  /*
    TIME UP. David, 1 Nov 2026: "Add a two minute thirty second timer and
    if the game doesn't finish by then it is a tie if the score is tied,
    or a win for whoever is winning at that moment."

    "Time's up!" first, on its own, so nobody wonders why the battle
    stopped; then the ordinary finishRound, so a win on time is a win
    everywhere a win counts — trophies, coins, the pass, the cups, the
    records — and a tie on time is a tie. The score is taken at the
    moment the clock stops, from the same function the scoreboard
    draws with, so the result is the numbers the player was looking at.
  */
  const enterTimeUp = useCallback(() => {
    timeUpAtRef.current = Date.now();
    setPhaseBoth('timeup');
    showCallout("Time's up!");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  }, [setPhaseBoth, showCallout]);

  /** The result, once "Time's up!" has had its moment. */
  const finishAfterTimeUp = useCallback(
    (outcome: BattleOutcome) => {
      const wait = Math.max(0, timeUpAtRef.current + TIME_UP_PAUSE_MS - Date.now());
      flashTimers.current.push(
        setTimeout(() => {
          if (phaseRef.current === 'timeup') finishRound(outcome);
        }, wait),
      );
    },
    [finishRound],
  );

  const endOnTime = useCallback(() => {
    if (phaseRef.current !== 'battle') return;
    enterTimeUp();
    // A friendly battle is ended by the SERVER, so both phones agree —
    // its verdict arrives on the live beat below.
    if (friendlyRef.current) return;
    const score = battleScores(
      modeRef.current,
      unitsRef.current,
      aiFreedRef.current,
      warRef.current,
    );
    finishAfterTimeUp(timeUpOutcome(score.player, score.ai));
  }, [enterTimeUp, finishAfterTimeUp]);

  /*
    THE CLOCK RUNS EXACTLY WHEN THE OPPONENT DOES: during 'battle', with
    the game on screen. The computer's rolls stop when the phone goes in
    a pocket (the effect above, and useAppActive), so the clock stops
    with them — otherwise a player who took a phone call would come back
    to find the battle decided by a clock that ran while their rival sat
    frozen, and the other way round a clock that stopped while the rival
    kept rolling would hand the rival free time. Paused and resumed
    together, the two always agree.

    In a friendly battle the opponent is a person whose phone keeps
    going, so the server's clock is the real one and it does not stop
    for anybody's pocket; this phone's count is only its estimate
    between beats, and the first beat back puts it right (syncClock).

    The battle menu stops it too, against the computer, through the same
    `battleLive` that stops the rival — so a paused battle is paused on
    both counts and Resume carries on from the same second.
  */
  useEffect(() => {
    if (phase !== 'battle' || !battleLive) return;
    clockRef.current = runClock(clockRef.current, Date.now());
    // The music is as long as the battle: it runs, and stops, with the clock.
    setBattleMusicClock(clockElapsed(clockRef.current, Date.now()));
    const id = setTimeout(endOnTime, clockLeft(clockRef.current, Date.now()));
    return () => {
      clearTimeout(id);
      clockRef.current = pauseClock(clockRef.current, Date.now());
      setBattleMusicClock(null);
    };
  }, [phase, battleLive, clockEpoch, endOnTime]);

  /*
    THE ROUND'S CLOCK, FOR THE SCENERY (src/arena/roundClock.ts). David,
    15 Dec 2026, of the Speedway: "Start the race 15 seconds after the
    round starts." A battlefield's life runs on the renderer's clock,
    which knows nothing of the game and starts again from nought at
    every throw, so the race is given the battle clock instead: how much
    of the two and a half minutes has been used. That stands at nought
    through the search and the countdown, stops with the clock (a
    pocket, the battle menu), and in a battle against another phone is
    the time the server keeps both phones to. The seed is the battle's
    id there, so both phones show the same race with the same winner;
    against the computer it is drawn when the battle is set up. The home
    screen and a preview have no round and the scenery keeps its own time.
  */
  const inRound = phase !== 'pick';
  const sharedBattleId = friendly?.battleId ?? null;
  useEffect(() => {
    if (!inRound) return;
    return beginRound(
      () => clockElapsed(clockRef.current, Date.now()),
      seedFromText(sharedBattleId ?? `computer-${Date.now()}`),
    );
  }, [inRound, round, sharedBattleId]);

  /*
    THE MENU CLOSES WHEN THE BATTLE ENDS UNDER IT — a friend winning, the
    clock running out, or the player's own last throw landing — so the
    result comes up instead of sitting hidden behind a menu for a battle
    that is over. How to play, if it was opened from the menu, goes too.
  */
  useEffect(() => {
    if (menuShowsIn(phase) || !battleMenuRef.current) return;
    setBattleMenu(false);
    setPopup((open) => (open === 'howto' ? null : open));
  }, [phase]);

  /*
    LEAVING, once the menu has asked and been told yes. Marc: "when you
    click leave it should warn you that forfeiting counts as a loss".

    Against the computer it is the ORDINARY LOSS: finishRound('lost'),
    and then the ordinary result screen. Deliberately not a second,
    quieter road to the menu with the loss "applied": finishRound is the
    one place every loss passes through exactly once — trophies, coins,
    the season pass, today's quest, the cups, the records, Game Center
    and the ad count — and the result screen is where the trophies lost
    are shown and where leaving offers the ad. A copy would drift.
    Leaving in the countdown counts too: the rival has been revealed by
    then, and the countdown's own timers are stopped first so they cannot
    start a battle on top of the result.

    Against a friend it is what the old ↺ always did (quitToMenu): the
    server is told this phone left, the friend is given the win, and a
    friendly never moves trophies.
  */
  const leaveBattle = useCallback(() => {
    setBattleMenu(false);
    /*
      An online battle is left like one against the computer — the
      ordinary loss, which also tells the server so the other player
      wins — because it pays like one, and walking out must not be a way
      round losing trophies.
    */
    if (friendlyRef.current && friendlyRef.current.kind === 'friend') {
      quitToMenu();
      return;
    }
    // The battle ended on its own while the question was up.
    if (!menuShowsIn(phaseRef.current)) return;
    countdownTimers.current.forEach(clearTimeout);
    countdownTimers.current = [];
    walkedOutRef.current = true;
    finishRound('lost');
  }, [quitToMenu, finishRound]);

  /*
    A friendly battle whose verdict never comes — the connection dropped
    at the wrong moment — is decided here from the score this phone can
    see, by the same rule, rather than left on "Time's up!" for ever.
    Only counts while the game is on screen and beating.
  */
  useEffect(() => {
    if (phase !== 'timeup' || !friendly || !appActive) return;
    const id = setTimeout(() => {
      if (phaseRef.current !== 'timeup') return;
      finishRound(timeUpOutcome(retreatColorIds().length, aiFreedRef.current.length));
    }, FRIENDLY_VERDICT_WAIT_MS);
    return () => clearTimeout(id);
  }, [phase, friendly, appActive, finishRound]);

  const handleThrow = useCallback(() => {
    markBoardBusy();
    rollingRef.current = true;
    throwsThisRoundRef.current += 1;
    setRolling(true);
    setRolledFaces(null);
  }, [markBoardBusy]);

  /*
    For the target spot: would a match of this colour help the player
    right now? A prisoner of it still in jail — or, in Color War, your own
    colour still in jail. Never an already-freed colour, which in Ultimate
    would send it back.
  */
  const helpsPlayer = useCallback((c: ColorDef) => {
    const m = modeRef.current;
    if (m === 'colorwar') {
      const war = warRef.current;
      if (!war || c.id !== war.player.id) return false;
    }
    return unitsRef.current.some((u) => u.colorId === c.id && u.station.kind === 'jail');
  }, []);
  const neededColors = useCallback(
    () => PRISONER_COLORS.filter((c) => helpsPlayer(c)),
    [helpsPlayer],
  );

  const handleSettled = useCallback(
    (rolled: ColorDef[], resting: FloorPoint[] = []) => {
      /*
        The target spot has its say first (TestFlight only): a die resting
        in the ring is wild, and copies a colour that helps. Then the ring
        moves, so every throw asks for a fresh aim.
      */
      const spot = phaseRef.current === 'battle' ? targetRef.current : null;
      const target = applyTarget(rolled, resting, spot, helpsPlayer, neededColors());
      const faces = target.faces;
      if (spot) setTargetSpot(pickTargetSpot(layoutRef.current, Math.random, spot));
      rollingRef.current = false;
      setRolling(false);
      setRolledFaces(faces);
      setMatchNote(null);
      // Belt and braces: a settle can be followed by a sinking die or a
      // celebration shake, neither of which goes through moveUnit.
      markBoardBusy();
      if (phaseRef.current !== 'battle') return;
      const isMatch = faces.length === 2 && faces[0].id === faces[1].id;
      if (!isMatch) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        return;
      }
      const color = faces[0];
      const m = modeRef.current;

      const celebrate = () => {
        setMatchNote({
          text: target.wild
            ? `TARGET! ${color.label.toUpperCase()} RESCUED!`
            : `${color.label.toUpperCase()} RESCUED!`,
          good: true,
        });
        setShakeSignal((s2) => s2 + 1);
        setPlayerFlash(true);
        flashTimers.current.push(setTimeout(() => setPlayerFlash(false), 650));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => {},
        );
        playCheer();
      };

      if (m === 'classic' || m === 'ultimate') {
        const jailUnit = unitsRef.current.find(
          (u) => u.colorId === color.id && u.station.kind === 'jail',
        );
        if (!jailUnit) {
          if (m === 'ultimate') {
            // Prisoner exchange: an already-rescued color goes BACK to jail.
            const freedUnit = unitsRef.current.find(
              (u) => u.colorId === color.id && u.station.kind === 'retreat',
            );
            if (freedUnit) {
              moveUnit(freedUnit.key, { kind: 'jail', index: freedUnit.jailIndex });
              setMatchNote({
                text: `${color.label.toUpperCase()} SENT BACK!`,
                good: false,
              });
              showCallout(`Oh no! ${color.label} was captured again!`, 'wrong');
              Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Warning,
              ).catch(() => {});
            }
          } else {
            setMatchNote({
              text: `${color.label.toUpperCase()} IS ALREADY OUT`,
              good: false,
            });
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          }
          return;
        }
        // Its own lane — the pad straight down the board from its cell,
        // painted this colour. See laneOf() for why it is not a count.
        moveUnit(jailUnit.key, { kind: 'retreat', index: laneOf(jailUnit) });
        celebrate();
        const n = retreatCount();
        const ac = aiFreedRef.current.length;
        if (n === PRISONER_COLORS.length) {
          finishRound('won');
        } else if (n === PRISONER_COLORS.length - 1) {
          showCallout(`${color.label} rescued! One more to win!`, 'gogogo');
        } else if (n === ac && ac > 0) {
          showCallout(`${color.label} rescued! You're tied ${n}–${ac}!`, countCue(n));
        } else if (n === ac + 1) {
          showCallout(`${color.label} rescued! You take the lead!`, countCue(n));
        } else {
          showCallout(`${color.label} rescued!`, countCue(n));
        }
        return;
      }

      if (m === 'skirmish') {
        const unit = unitsRef.current.find(
          (u) => u.colorId === color.id && u.station.kind === 'jail',
        );
        if (!unit) {
          setMatchNote({
            text: `${color.label.toUpperCase()} IS ALREADY OUT`,
            good: false,
          });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          return;
        }
        moveUnit(unit.key, { kind: 'retreat', index: laneOf(unit) });
        celebrate();
        const pc = retreatCount();
        const ac = wallCount();
        if (jailCount() === 0) {
          finishRound(pc > ac ? 'won' : pc < ac ? 'lost' : 'tie');
        } else {
          showCallout(`You grabbed ${color.label}! ${pc}–${ac}`, countCue(pc));
        }
        return;
      }

      // Color War: only YOUR color counts.
      const war = warRef.current;
      if (!war) return;
      if (color.id !== war.player.id) {
        setMatchNote({
          text: `${color.label.toUpperCase()} IS NOT YOUR COLOR`,
          good: false,
        });
        showCallout(
          color.id === war.ai.id
            ? `That's your opponent's color. Hands off!`
            : `${color.label} isn't your color!`,
        );
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        return;
      }
      const unit = unitsRef.current.find(
        (u) => u.colorId === war.player.id && u.station.kind === 'jail',
      );
      if (!unit) return;
      // Its own lane, which in Color War is one of the left three
      // (makeUnits gives your three jail cells 0, 1 and 2).
      moveUnit(unit.key, { kind: 'retreat', index: laneOf(unit) });
      celebrate();
      const n = warRetreatCount(war.player.id);
      if (n >= 3) {
        finishRound('won');
      } else if (n === 2) {
        showCallout(`Two down! One more ${war.player.label}!`, 'gogogo');
      } else {
        showCallout(`${war.player.label} rescued!`, countCue(n));
      }
    },
    [finishRound, moveUnit, showCallout, helpsPlayer, neededColors, setTargetSpot],
  );

  // Touch samples for the release velocity. PanResponder's own vx/vy is a
  // whole-gesture average and dies to nearly zero if the finger hesitates
  // before lifting, which turned real flicks into taps.
  const samples = useRef<TouchSample[]>([]);
  const sample = (event: GestureResponderEvent) => {
    const { pageX, pageY, timestamp } = event.nativeEvent;
    samples.current.push({ x: pageX, y: pageY, t: timestamp });
    // A tenth of a second of history is all the tail needs.
    if (samples.current.length > 12) samples.current.shift();
  };
  /*
    When the finger went down, so the release knows how long the whole
    touch lasted (the samples keep only the tail). A touch that was both
    very short and very still is a graze — the second touch of a swipe
    made twice too fast — and throws nothing, unless the board is idle
    and it is the first touch of the round, which is a tap however light.
    Marc, 5 Nov 2026 (aim.ts, isGraze; the bars are in tuning.ts).
  */
  const touchedAt = useRef(0);

  const panResponder = useRef(
    PanResponder.create({
      // Refused outright rather than ignored in the handlers: a claimed
      // gesture is one the board owns, and owning a touch that belongs to
      // the preview is how a tap on an open preview started a battle.
      onStartShouldSetPanResponder: () => previewRef.current === null,
      onMoveShouldSetPanResponder: () => previewRef.current === null,
      // Once the throw gesture is claimed, nothing may take it away
      // mid-flick — a stolen gesture never reaches release and the dice
      // simply never move.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        samples.current = [];
        sample(event);
        touchedAt.current = event.nativeEvent.timestamp;
        if (previewRef.current !== null) return;
        /*
          NOTHING on the home screen. A touch here used to start a battle
          ("tap anywhere to play"), which was harmless while a solid page
          covered the board and nobody could reach it. Since v1.184.0 the
          home screen IS the board, and David, 9 Dec 2026: "Whenever I
          click on the background of the Home Screen it tries to load me
          into a battle but I don't want that." The BATTLE! button starts
          a battle; the picture behind it does not.
        */
        // battle: the throw waits for release, so a flick can carry the
        // player's own direction and speed into the dice. arm/go: inputs
        // locked during the ritual. won/lost/tie: the buttons decide.
      },
      // Lifting the finger throws: a fast gesture is a flick, carrying its
      // direction and speed into the dice; a slow one is a tap and rolls
      // them gently forward.
      onPanResponderMove: sample,
      onPanResponderRelease: (event, gesture) => {
        sample(event);
        // Not through the battle menu, which is drawn over the board.
        if (phaseRef.current !== 'battle' || battleMenuRef.current) return;
        // A graze throws nothing, except as the round's first tap on an
        // idle board (see touchedAt above).
        const deliberateTap = !rollingRef.current && throwsThisRoundRef.current === 0;
        if (!deliberateTap && isGraze(samples.current, event.nativeEvent.timestamp - touchedAt.current)) {
          samples.current = [];
          return;
        }
        const velocity = velocityFromSamples(samples.current);
        controlsRef.current?.throwAll(
          flickFromGesture(gesture, { velocity }) ?? undefined,
        );
        samples.current = [];
      },
    }),
  ).current;

  // Equipped in the Inventory, falling back if it is no longer unlocked
  // (which happens when family tester mode is switched back off).
  const arenaId: ArenaId = activeArena(trophies);
  // The splash callout fires from a callback created on the first render,
  // so it reads the battlefield from a ref rather than from the value
  // above — otherwise a die falling in the lake would always be announced
  // as the castle's pond.
  useEffect(() => {
    arenaIdRef.current = arenaId;
  }, [arenaId]);
  const equippedSkin = activeSkin(trophies);
  /*
    Whether the previewed item's pictures are painted, so the board can
    draw it without painting anything itself (previewLoad.ts). Marc, 5
    Nov 2026: tapping a die or a battlefield froze the screen for about a
    second, half way between the shelf and the preview, while the board
    painted the item in the middle of drawing it. An item that is not
    painted yet opens the preview's own screen at once and is painted in
    slices (the effect below); the board takes it when that is done.
  */
  const previewKey = preview ? `${preview.kind}:${preview.id}` : null;
  const [paintedFor, setPaintedFor] = useState<string | null>(null);
  const painted = useMemo(
    () => preview === null || paintedFor === previewKey || previewPainted(preview),
    [previewKey, paintedFor], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // What the board was last given, so switching between previews keeps
  // the last item on the board while the next one is painted.
  const onBoardRef = useRef<PreviewTarget | null>(null);
  const opening = previewScene(preview, painted, onBoardRef.current);
  onBoardRef.current = opening.show;
  const previewLoading = opening.loading;
  /*
    This preview showed its own screen while it was painted, so it keeps
    it — name, button, spinner — until the board has drawn the item,
    rather than going back to the shelf for those frames (holdShelf).
  */
  const previewOwnScreen = previewLoading || (preview !== null && paintedFor === previewKey);
  useEffect(() => {
    if (preview === null || !previewLoading) return;
    const key = previewKey;
    // The player is waiting and nothing else is moving: the loading
    // screen's budget. A job that fails is dropped and painted by the
    // board on the spot, as before any of this existed.
    const run = runSliced(fromList(previewJobs(preview)), {
      budget: () => LOAD_SLICE_MS,
      onDone: () => setPaintedFor(key),
    });
    return () => run.cancel();
  }, [previewKey, previewLoading]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (preview === null) setPaintedFor(null);
  }, [preview]);
  // What the board actually draws. While a preview is open that is the
  // previewed item, which is the whole trick: there is no second scene and
  // no painted mock-up, so the preview cannot disagree with the game.
  // Only once its pictures are painted (opening.show), never before.
  const sceneArenaId: ArenaId =
    opening.show?.kind === 'arena' ? opening.show.id : arenaId;
  const sceneSkin =
    opening.show?.kind === 'die' ? skinById(opening.show.id) : equippedSkin;
  const dieBodyColor = sceneSkin.body;

  /*
    Which scene the canvas is actually SHOWING, as opposed to which one it
    has been told to show.
    
    David, 26 Aug 2026: "the arena preview doesn't load fast enough when
    you click on an arena, you can still see the previous arena you
    clicked on for a split second."
    
    It is not a loading problem. The board runs at `frameloop: 'never'`
    while a menu is up, and a GL surface that has stopped rendering keeps
    displaying its last frame. Opening a preview therefore uncovered a
    canvas still holding a picture of the arena previewed BEFORE this one.
    `sceneToken` is what we want drawn; `drawnToken` is what FirstFrame
    has confirmed really was drawn; the gap between them is covered.
  */
  const sceneToken = `${sceneArenaId}|${sceneSkin.id}`;
  /*
    The Fire and Ice dice move between rolls as well as during them —
    flames, mist, marks fading off the ground — and a board at
    `frameloop: 'never'` is a photograph: the flames stop in mid-air. So
    a battle with one of those skins on the table keeps drawing while the
    dice are still. It costs battery, and only for the player who chose a
    die whose whole point is that it moves.
  */
  const burning = sceneSkin.effect !== undefined;
  /*
    WATER KEEPS MOVING between rolls. David, 30 Sep 2026: "I wanna see
    the water moving in all the ponds." A board that has stopped drawing
    freezes it mid-wave, so a battle on a battlefield with water keeps
    drawing while the dice are still — at twenty frames a second on
    demand (see WaterClock) rather than the full sixty, because water is
    slow and the battery is not free. Menus and result screens still
    stop the board entirely.

    EVERY BOARD, since the 18 Oct 2026 redesign. Each battlefield now has
    something alive besides water — lava bubbling, a beacon blinking,
    braziers and torches, fireflies, a force field, a breathing clam —
    and on a board with no water all of it froze between rolls, which
    the redesign's own reviewers flagged on every board without water.
    Same twenty frames a second, same "battle only" rule; the name stays
    for the WaterClock prop it feeds.
  */
  const waterIdle = appActive && phase === 'battle';
  /*
    THE HOME SCREEN IS THE BOARD, since 8 Dec 2026. David: "Make the
    background be whatever dice and arena you have selected and make a
    couple different scenes or positions that the dice can be in."

    So the board draws behind the Battle tab: the equipped battlefield,
    the equipped dice, set out in one of a handful of arrangements
    (src/game/menuScenes.ts), a new one each time you come back to the
    tab or home from a battle. It draws the way it does between rolls,
    twenty frames a second on demand, so the water and the torches move
    and the phone is not asked for sixty. Every other tab is a solid
    page, and the board stops again behind those.
  */
  const homeBoard = phase === 'pick' && preview === null && tab === 'play';
  const homeIdle = appActive && homeBoard;
  const [menuScene, setMenuScene] = useState<MenuScene | null>(null);
  useEffect(() => {
    if (!homeBoard) return;
    setMenuScene((last) => pickMenuScene(layout, Math.random, last?.id ?? null));
  }, [homeBoard, layout]);
  // Held through the other tabs too (the board is hidden there), and
  // dropped for a preview or a battle, which want the dice on their spots.
  const menuPose = phase === 'pick' && preview === null ? menuScene?.dice ?? null : null;
  const [drawnToken, setDrawnToken] = useState('');
  /*
    The board's first frames, drawn under the title card: the shaders
    compiled and the pictures sent to the graphics chip now, rather than
    in the first second of the first battle. The loading screen's
    'scene' step.
  */
  const sceneWarming = !launched && boardMayMount && drawnToken !== sceneToken;
  useEffect(() => {
    if (boardMayMount && drawnToken === sceneToken) reportStep('scene');
  }, [boardMayMount, drawnToken, sceneToken]);
  const stale = preview !== null && drawnToken !== sceneToken;
  /*
    A board that has still not drawn after this long is let through
    anyway, name and button included, so the player is never left on a
    shelf with no way to close what they opened.
  */
  const [staleTooLong, setStaleTooLong] = useState(false);
  useEffect(() => {
    setStaleTooLong(false);
    if (!stale) return;
    const t = setTimeout(() => setStaleTooLong(true), PREVIEW_DRAW_WAIT_MS);
    return () => clearTimeout(t);
  }, [stale, sceneToken]);
  const waiting = stale && !staleTooLong;

  /*
    Hold the shelf up until the board has really drawn.

    David, 10 Sep 2026: "when you click on an item in the store or
    inventory, for a second it just shows the main color of the arena you
    have selected or are viewing."

    That colour was OURS. The cover below — added on 26 Aug to hide the
    canvas's stale last frame — is painted in the arena's own sky colour,
    on the reasoning that the arena then "fades out into that place". It
    does, when you are already standing in the arena and only the die
    changes. Coming from a shelf full of white cards it is a flat slab of
    sky with nothing in it, and two frames is long enough to read as a
    blank screen.

    So the shelf itself is the cover now. It is already mounted, already
    opaque, and already the thing the player was looking at, so there is
    no visible transition at all until the board is genuinely ready. The
    sky slab stays for the paths that have no shelf up — previewing from
    inside another preview — where fading into the arena is right.
  */
  const holdShelf = waiting && !previewOwnScreen;

  const showPreview = (target: PreviewTarget | null) => {
    previewRef.current = target;
    setPreview(target);
  };

  /**
   * Everything the preview bar needs to draw itself, worked out from the
   * item being looked at. Null when nothing is open.
   *
   * The rules live in game/itemPreview.ts; this only looks up the name,
   * the price and whether it is already yours.
   */
  /*
    Starting a friendly battle. Both phones run this within a second of
    each other — whoever accepted, and whoever sent it and then saw a
    battle appear on the next poll.

    The mode and difficulty come from the SERVER's copy of the challenge,
    not from whatever this phone had selected, so the two games are the
    same game.
  */
  const startFriendly = useCallback(
    (battle: BattleHandle, opponentName: string, kind: 'friend' | 'match' = 'friend') => {
      if (friendlyRef.current) return;
      setBanner(null);
      // A rematch that was being asked for, or offered, is now happening.
      clearRematch();
      setMode(battle.mode);
      modeRef.current = battle.mode;
      setDifficulty(battle.difficulty);
      difficultyRef.current = battle.difficulty;
      /*
        The REF as well as the state, since 1 Nov 2026. Only the state was
        set, and startCountdown then drew a random bot over it, so the
        reveal, every callout and the result named "Lady Luckabelle" —
        David: "it's not actually against each other". The ref is what
        the callouts and "Oh no — Marc wins!" read.
      */
      const friend: AiOpponent = {
        name: opponentName,
        short: opponentName.slice(0, 7).toUpperCase(),
      };
      opponentRef.current = friend;
      setOpponent(friend);
      setFriendReady(false);
      friendWaitSinceRef.current = Date.now();
      setFriendly({
        battleId: battle.id,
        opponentId: battle.opponentId ?? '',
        opponentName,
        kind,
      });
      friendlyRef.current = {
        battleId: battle.id,
        opponentId: battle.opponentId ?? '',
        opponentName,
        kind,
      };
      setTab('play');
      setShowFriends(false);
      startCountdown('friendly');
    },
    [startCountdown, clearRematch],
  );
  startFriendlyRef.current = startFriendly;

  /*
    THE QUEUE FOUND SOMEBODY (MatchmakingOverlay, onlineMatch.ts). Into
    the same waiting room as a friend battle, by the name they chose or
    "Player", and from there the same live beat plays it.
  */
  const startOnline = useCallback(
    (battle: BattleHandle, name: string) => {
      startFriendly(battle, opponentDisplayName(name), 'match');
    },
    [startFriendly],
  );

  /*
    THE STRANGER NEVER CAME: the server closed the room (they cancelled,
    or never arrived), or MATCH_JOIN_WAIT_MS passed here with no word.
    The player came to play, so a rival starts at once, with the reveal
    saying why and no second search. The room is left as well, so a
    phone that was only late is told rather than kept waiting.
  */
  const matchNoShow = useCallback(() => {
    const gone = friendlyRef.current;
    if (!gone || gone.kind !== 'match') return;
    const who = meRef.current;
    if (who) void pulseBattle(who, gone.battleId, [], { leave: true });
    forgetMatch();
    countdownTimers.current.forEach(clearTimeout);
    flashTimers.current.forEach(clearTimeout);
    flashTimers.current = [];
    startEpochRef.current += 1;
    startPendingRef.current = false;
    setFriendly(null);
    friendlyRef.current = null;
    setFriendReady(false);
    stopAnnouncer();
    resetRace();
    setMatchNote(null);
    setPhaseBoth('pick');
    skipSearchRef.current = true;
    startCountdown('casual');
  }, [resetRace, setPhaseBoth, startCountdown]);
  matchNoShowRef.current = matchNoShow;

  const answerBattle = useCallback(
    async (inviteId: string, action: 'accept' | 'decline' | 'cancel') => {
      const who = meRef.current;
      if (!who) return;
      setBanner(null);
      const result = await answerChallenge(who, inviteId, action);
      if (!result.ok) {
        showCallout(plainServerError(result.error), 'lookout');
        return;
      }
      if (action === 'accept' && result.battle) {
        const from = challenges.incoming.find((c) => c.id === inviteId);
        // A rematch is the kind the first battle was; a challenge is a friend's.
        startFriendly(
          result.battle,
          from?.who?.name ?? rematchRef.current?.opponentName ?? 'Your friend',
          result.battle.kind ?? 'friend',
        );
      } else {
        setChallenges((c) => ({
          ...c,
          incoming: c.incoming.filter((x) => x.id !== inviteId),
          outgoing: action === 'cancel' ? null : c.outgoing,
        }));
      }
    },
    [challenges.incoming, showCallout, startFriendly],
  );

  /*
    "PLAY AGAIN WITH MARC" (rematch.ts). Marc, 5 Nov 2026: "it should
    have to wait for the other player too in order to be able to play
    again, because right now it plays again against your friend but
    they're not playing really."

    Into the waiting room at once, then the ask. The server answers one
    of two things: an INVITE, which the other player now has on their
    result screen (or their home screen) and this phone waits on, the
    poll above watching for their answer; or a BATTLE, because they had
    already asked — the server made this ask the answer to theirs — and
    the room is entered exactly as an accepted challenge's is. Nothing
    on this path shows an ad (startCountdown's friendly rule), and
    nothing ever starts against a bot: a friend who does not answer is
    "Marc has gone", and the way out is the menu.
  */
  const askForRematch = useCallback(async () => {
    const again = rematchRef.current;
    const who = meRef.current;
    if (!again || !who || rematchWaitRef.current) return;
    const opened = {
      inviteId: null,
      gone: false,
      waitMs: Math.max(0, again.endedAt + REMATCH_WINDOW_MS - Date.now()),
    };
    setRematchWait(opened);
    rematchWaitRef.current = opened;
    rematchMissesRef.current = 0;
    const result = await askRematch(who, again.battleId);
    // Cancelled, left, or already in the room while the ask was out.
    if (rematchWaitRef.current !== opened || rematchRef.current !== again) return;
    if (!result.ok) {
      setRematchWait(null);
      rematchWaitRef.current = null;
      showCallout(plainServerError(result.error), 'lookout');
      return;
    }
    if (result.battle) {
      startFriendly(result.battle, again.opponentName, result.battle.kind ?? again.kind);
      return;
    }
    const waiting = { ...opened, inviteId: result.invite.id };
    setRematchWait(waiting);
    rematchWaitRef.current = waiting;
  }, [showCallout, startFriendly]);

  /*
    The one button in the rematch room. Cancel takes the ask back and
    leaves the result screen as it was; once "Marc has gone" it is the
    way back to the menu, through quitToMenu, which also tidies up any
    invite still standing.
  */
  const leaveRematchWait = useCallback(() => {
    const wait = rematchWaitRef.current;
    if (wait?.gone) {
      quitToMenu();
      return;
    }
    const who = meRef.current;
    if (who && wait?.inviteId) void answerChallenge(who, wait.inviteId, 'cancel');
    setRematchWait(null);
    rematchWaitRef.current = null;
    rematchMissesRef.current = 0;
  }, [quitToMenu]);

  /*
    THE LIVE BATTLE, one beat a second.

    This REPLACES the opponent's roll timer rather than running beside
    it — see the guard on that effect. The rival's prisoners move because
    a real person's dice landed, not because two seconds went by.

    `aiFreedRef` is the same state the timer used to drive, so everything
    downstream of it — the scoreboard, the callouts, the dots — carries on
    working without knowing the difference.
  */
  useEffect(() => {
    if (!friendly || !me) return;
    if (!appActive) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const beat = async () => {
      const pulse = await pulseBattle(me, friendly.battleId, retreatColorIds());
      if (!alive) return;
      if (pulse) {
        /*
          THE WAITING ROOM. Nothing has started until the server says both
          phones are here; then the overlay says "MARC IS HERE!" and starts
          the countdown. A room that closed while we waited — nobody came
          inside JOIN_WAIT_MS (`over` with no winner), or the friend
          cancelled (`over`, and the room handed to us) — goes back to
          the menu with no result, since no battle was ever played.
        */
        if (phaseRef.current === 'matching') {
          if (pulse.over) {
            friendNoShow();
            return;
          }
          if (pulse.started) setFriendReady(true);
        }
        /*
          THE FRIEND IS FELT, since 1 Nov 2026: the same ping, flash and
          "Marc freed Red!" as the computer rival, by the friend's name.
          Compared by content, not by count — in Ultimate a capture and a
          rescue between two beats leave the count unchanged.
        */
        const theirs = pulse.theirs as PrisonerColorId[];
        const before = aiFreedRef.current;
        if (!sameColours(before, theirs)) {
          aiFreedRef.current = theirs;
          setAiFreed(theirs);
          if (phaseRef.current === 'battle') {
            if (coloursAdded(before, theirs).length > 0) {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setAiFlash(true);
              flashTimers.current.push(setTimeout(() => setAiFlash(false), 650));
            }
            const said = rivalProgressCallout(
              friendly.opponentName,
              before,
              theirs,
              retreatColorIds().length,
              PRISONER_COLORS.length,
            );
            if (said) showCallout(said.text, said.kind);
          }
        }
        // The server is the clock in a friendly battle (battleTimer.ts).
        if (pulse.msLeft !== null) {
          const synced = syncClock(clockRef.current, pulse.msLeft, Date.now());
          if (synced !== clockRef.current) {
            clockRef.current = synced;
            setClockEpoch((n) => n + 1);
          }
        }
        /*
          Ended ON TIME, by the server, the same way on both phones: a win
          for whoever was ahead, or a tie. "Time's up!" first if this
          phone's own clock had not quite got there, then the result.
        */
        if (
          pulse.winner &&
          pulse.msLeft === 0 &&
          (phaseRef.current === 'battle' || phaseRef.current === 'timeup')
        ) {
          if (phaseRef.current === 'battle') enterTimeUp();
          finishAfterTimeUp(friendlyVerdict(pulse.winner, me.playerId));
          return;
        }
        /*
          Or they LEFT, which the server records as the battle handed to
          this player. Nothing here used to read that, so the one left
          behind raced on alone until their own clock ran out.
        */
        if (
          (pulse.theyDropped || (pulse.over && pulse.winner === me.playerId)) &&
          phaseRef.current === 'battle'
        ) {
          showCallout(`${friendly.opponentName} left. You win!`, 'congrats');
          finishRound('won');
          return;
        }
        if (pulse.winner && pulse.winner !== me.playerId && phaseRef.current === 'battle') {
          finishRound('lost');
          return;
        }
      }
      timer = setTimeout(beat, BATTLE_SYNC_MS);
    };
    timer = setTimeout(beat, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [friendly, me, appActive, finishRound, showCallout, enterTimeUp, finishAfterTimeUp, friendNoShow]);

  /*
    The waiting room's own safety net: if nothing has said "started" well
    past the server's own limit, this phone's beats are not getting
    through, and waiting on is waiting for ever. Same way out as the
    server's "they never came".
  */
  useEffect(() => {
    if (phase !== 'matching' || !friendly || friendReady) return;
    const id = setInterval(() => {
      if (localWaitOver(friendWaitSinceRef.current, Date.now())) friendNoShow();
      // A stranger gets less time than a friend: the player came to play.
      else if (friendly.kind === 'match' && joinWaitOver(friendWaitSinceRef.current, Date.now())) friendNoShow();
    }, 1000);
    return () => clearInterval(id);
  }, [phase, friendly, friendReady, friendNoShow]);

  const previewView = (() => {
    if (!preview) return null;

    if (preview.kind === 'arena') {
      const arena = ARENAS[preview.id];
      const need = TIERS.find((t) => t.id === ARENA_UNLOCKS[preview.id])?.at ?? 0;
      const price = ARENA_PRICES[preview.id];
      const pass = passInfo('arena', preview.id);
      return {
        name: arena.name,
        note: arenaBlurb(preview.id),
        action: previewAction({
          trophies,
          coins: wallet.coins,
          // The wallet key is prefixed — see arenaKey.
          owned: price !== undefined && wallet.owned.includes(arenaKey(preview.id)),
          unlocked: isArenaUnlocked(preview.id, trophies),
          equipped: arenaId === preview.id,
          needTrophies: need,
          price,
          passLevel: pass?.level ?? null,
          passGold: pass?.track === 'gold',
          passCurrent: pass?.current,
          passSeason: pass ? `Season ${pass.season.number}` : undefined,
          prize: PRIZE_ARENAS.includes(preview.id),
          paid: PAID_ARENAS.includes(preview.id),
          paidWhere: PAID_ARENAS.includes(preview.id) ? paidSkinWhere(preview.id) : undefined,
          // Coins are spent in the Store and nowhere else, exactly as for
          // dice, and since 14 Dec 2026 only on a day it is one of
          // Today's Six (dailySix.ts). Otherwise it comes from a box.
          canBuy: preview.from === 'store' && inTodaysSix(arenaKey(preview.id)),
        }),
      };
    }

    const skin = skinById(preview.id);
    const pass = skin.pass ? passInfo('dice', skin.id) : null;
    return {
      name: `${skin.name} dice`,
      note: dieBlurb(skin.id),
      action: previewAction({
        trophies,
        coins: wallet.coins,
        owned: skin.price !== undefined && wallet.owned.includes(skin.id),
        // The board's own question, not a re-derivation of it. Asking
        // "does it have a price?" instead would have charged a family
        // tester for Store dice that tester mode had already opened.
        unlocked: isSkinUnlocked(skin.id, trophies),
        equipped: loadout.skinId === skin.id,
        price: skin.price,
        // A holiday item says when it is back instead of naming the boxes.
        event: skin.event !== undefined ? holidayHow(skin) : undefined,
        needTrophies: TIERS.find((t) => t.id === skin.unlock)?.at ?? 0,
        prize: skin.prize,
        paid: skin.paid,
        paidWhere: skin.paid ? paidSkinWhere(skin.id) : undefined,
        passLevel: pass?.level ?? null,
        passGold: pass?.track === 'gold',
        passCurrent: pass?.current,
        passSeason: pass ? `Season ${pass.season.number}` : undefined,
        // From the Shop, and one of Today's Six today (dailySix.ts).
        canBuy: preview.from === 'store' && inTodaysSix(skin.id),
        // Or a holiday item, from the Shop while its holiday is on
        // (holidays.ts): never one of the six, so it has its own answer.
        eventOnSale: preview.from === 'store' && holidayOnSale(skin),
      }),
    };
  })();

  /**
   * The one button.
   *
   * Buying closes the preview and hands over to the reward popup. Spending
   * coins is the biggest thing that happens in this game, and it deserves
   * the same moment as earning an unlock rather than a button quietly
   * changing what it says.
   */
  const commitPreview = () => {
    if (!preview || !previewView) return;
    const action = previewView.action;

    if (action.kind === 'buy') {
      // One flow for both kinds of purchase; only the wallet key and the
      // words on the reward popup differ.
      const bought =
        preview.kind === 'arena'
          ? {
              key: arenaKey(preview.id),
              picture: { kind: 'arena' as const, id: preview.id },
              name: ARENAS[preview.id].name,
              note: 'Tap it again to battle there.',
            }
          : {
              key: preview.id,
              picture: { kind: 'die' as const, id: preview.id },
              name: `${skinById(preview.id).name} dice`,
              note: 'Tap it again to use it.',
            };
      const result = buyWithCoins(bought.key, action.price);
      if (!result.ok) return;
      setWallet({ ...getWallet() });
      showPreview(null);
      setRewards((queue) => [
        ...queue,
        { picture: bought.picture, name: bought.name, kicker: 'PURCHASED', note: bought.note },
      ]);
      // Bought, not won: the purchase sound, not the fanfare.
      playPurchase();
      return;
    }

    if (action.kind !== 'equip') return;
    playEquip();
    setLoadout(
      preview.kind === 'arena'
        ? { ...equipArena(preview.id) }
        : { ...equipSkin(preview.id) },
    );
  };
  // In Color War both sides stand in the retreat row, so each side's
  // score is its own colour rather than everyone standing there. Worked
  // out in battleTimer.ts, which the time-up decision also uses, so the
  // result at 0:00 is always the score on this board.
  const { player: playerScore, ai: aiScore } = battleScores(mode, units, aiFreed, warColors);
  // Which colours wear a cross. Per mode, and in modes.ts because
  // getting it wrong marks a colour still sitting in the jail.
  const opponentHas = opponentColors(mode, units, aiFreed);
  const target = mode === 'colorwar' ? 3 : 6;
  const upNext = nextTier(trophies);
  const upNextLabel = upNext ? tierLabel(upNext, trophies) : null;
  const stakes = TROPHY_STAKES[difficulty];

  const isMatch =
    rolledFaces !== null &&
    rolledFaces.length === 2 &&
    rolledFaces[0].id === rolledFaces[1].id;


  // Every round ends with an explicit choice — one more battle, or back to
  // the menu to change mode, difficulty or arena. Tapping the result screen
  // used to restart instantly, which meant a stray tap started a fresh
  // round (and on Hard, put 25 trophies back on the line).
  /*
    What a won or lost result screen says was paid: the trophies and the
    coins, or in practice that nothing changed (stakes.ts).
  */
  const pickDifficulty = (id: AiDifficultyId) => {
    difficultyRef.current = id;
    playClick();
    setDifficulty(id);
  };
  const stakesLine = `Win +${rangeLabel(stakes.win)}, lose ${rangeLabel(stakes.loss)} trophies`;
  const paidLines = (delta: string) =>
    practice ? (
      <Text style={styles.trophyLine}>{PRACTICE_RESULT_LINE}</Text>
    ) : rematch?.kind === 'friend' ? (
      // A friendly moves nothing, so "+0 trophies" would be noise.
      <Text style={styles.trophyLine}>{FRIENDLY_RESULT_LINE}</Text>
    ) : (
      <>
        <Text style={styles.trophyLine}>
          {delta} {lastDelta !== null && Math.abs(lastDelta) === 1 ? 'trophy' : 'trophies'} → {trophies}
        </Text>
        <Text style={[styles.coinLine, styles.onGlass]}>
          +{lastCoins} coins → {wallet.coins}
        </Text>
      </>
    );

  /*
    After a battle against a PERSON the button is "Play again with
    Marc", and it asks them (rematch.ts) rather than starting a battle
    against a bot in their name. A plain "Play again" is the computer's.
  */
  /*
    SHARE YOUR WIN. What the card says comes from the scoreboard's own
    numbers — the score as battleScores counted it, the mode, the
    trophies this win paid — and nothing else: no name of anybody's,
    no code, no id (src/share/shareCard.ts). The picture is made when
    the sheet opens and kept for a second look; "Share" hands the file
    to the phone's share sheet and nothing is sent without that tap.
  */
  const shareResult: ShareResult = {
    mode,
    score: playerScore,
    target,
    trophies: lastDelta !== null && lastDelta > 0 ? lastDelta : 0,
  };
  const openShareSheet = async () => {
    const shot = winShot;
    if (!shot) return;
    playClick();
    const made = cardUriRef.current;
    if (made) {
      setShareSheet({ step: 'ready', uri: made, shareFailed: false });
      return;
    }
    setShareSheet({ step: 'making' });
    const uri = await composeWinCard(rendererRef.current, shot, shareResult);
    if (uri) cardUriRef.current = uri;
    // Closed with "Not now" while it was being made: stay closed. The
    // picture is kept for the next tap either way.
    setShareSheet((open) =>
      open === null ? null : uri ? { step: 'ready', uri, shareFailed: false } : { step: 'failed' },
    );
  };
  const shareNow = async () => {
    const uri = cardUriRef.current;
    if (!uri) return;
    const outcome = await shareCardFile(uri);
    if (outcome === 'shared') setShareSheet(null);
    else if (outcome === 'failed') setShareSheet({ step: 'ready', uri, shareFailed: true });
    // Dismissed: the sheet stays, and so does the choice.
  };
  const shareWinButton = winShot ? (
    <Pressable
      style={styles.shareWinButton}
      onPress={() => void openShareSheet()}
      accessibilityRole="button"
      accessibilityLabel="Share your win"
      accessibilityHint="Makes a picture of the winning board to share"
    >
      <Text style={styles.shareWinText}>Share your win</Text>
    </Pressable>
  ) : null;

  const roundOverButtons = (between: React.ReactNode = null) => (
    <View style={styles.endButtons}>
      {rematch ? (
        <Pressable style={styles.playAgainButton} onPress={resultGuard(() => void askForRematch())}>
          <Text style={styles.playAgainText}>{rematchButtonLabel(rematch.opponentName)}</Text>
        </Pressable>
      ) : (
        <Pressable style={styles.playAgainButton} onPress={resultGuard(() => startCountdown('again'))}>
          <Text style={styles.playAgainText}>Play again</Text>
        </Pressable>
      )}
      {between}
      <Pressable style={styles.homeButton} onPress={resultGuard(quitToMenu)}>
        <Text style={styles.homeText}>Home</Text>
      </Pressable>
    </View>
  );

  if (!hydrated) {
    // One or two frames on a cold start, in the app's own background.
    return <View style={styles.hydrating} />;
  }

  if (twoPlayer) {
    return (
      <TwoPlayerScreen
        arenaId={arenaId}
        dieBodyColor={equippedSkin.body}
        mode={mode}
        difficulty={difficulty}
        symbols={colorblind}
        onExit={() => setTwoPlayer(false)}
      />
    );
  }

  return (
    <View style={styles.container}>
      {/*
        The clock and battery, in whichever of white or black reads. A
        menu page and the wash over a result are dark blue; the board
        itself is its battlefield's sky, pale over the castle and black
        over the space station.
      */}
      <StatusBar
        style={
          menuTab !== null ||
          phase === 'won' ||
          phase === 'lost' ||
          phase === 'tie' ||
          isDark(ARENAS[sceneArenaId].skyColor)
            ? 'light'
            : 'dark'
        }
      />
      {/*
        Not until the equipped die and battlefield are painted (see
        boardMayMount) — behind the title card, so nobody sees it wait.
      */}
      {boardMayMount && (
        <Canvas
          style={styles.canvas}
          /*
           * The board is not just hidden — it stops rendering. Now that the
           * home and round-over overlays are solid paper, the scene is only
           * ever visible during a round (matching's dim still lets it ghost
           * through) or in an item preview, and a phone should not be
           * running a 3D scene nobody can see.
           */
          /*
            Three questions, in order of how much they save.

            Is the game even on screen? Is the board visible at all — it is
            hidden behind solid paper on every menu and result screen. And
            during a battle, is anything on it actually MOVING: dice in the
            air, or a prisoner mid-leap. A battle is mostly somebody
            deciding whether to tap, and redrawing an unchanged picture
            sixty times a second through all of that is the most expensive
            thing this game does to a phone.

            The countdown phases stay on: they are under two seconds and
            the board is what the player is looking at.
          */
          frameloop={
            appActive &&
            (sceneWarming ||
              (preview !== null && !previewLoading) ||
              phase === 'matching' ||
              phase === 'arm' ||
              phase === 'go' ||
              (phase === 'battle' && (rolling || boardBusy || burning)))
              ? 'always'
              : waterIdle || homeIdle
                ? 'demand'
                : 'never'
          }
          camera={{ position: [0, 10.5, 5.6], fov: 46 }}
          onCreated={({ camera, gl, scene }) => {
            camera.lookAt(0, 0, -0.2);
            // Kept for the win's picture (src/share/boardShot.ts).
            rendererRef.current = gl;
            rememberView(gl, scene, camera);
            // A phone's context has no canvas, and three's resetState
            // needs one or it breaks the board (src/share/glReset.ts).
            readyForReset(gl.getContext(), gl.domElement);
          }}
        >
          <color attach="background" args={[ARENAS[sceneArenaId].skyColor]} />
          <DiceScene
            /*
              The arena is deliberately NOT in this key.
            
              It used to be, which tore down and rebuilt the physics world,
              both dice bodies and every mesh in the scene each time you
              looked at a different battlefield — for a change that is
              purely scenery. `physics` is a useMemo with no dependencies
              and relies on this remount, so the key still carries the
              difficulty and the round, which is what actually changes the
              LAYOUT. Nothing about which arena you are standing in touches
              the simulation: `ArenaComponent`, `look` and `lighting` are
              all read per render inside DiceScene.
            */
            key={`${difficulty}-${round}`}
            layout={layout}
            arenaId={sceneArenaId}
            dieBodyColor={dieBodyColor}
            diePattern={sceneSkin.pattern}
            diePatternInk={sceneSkin.ink}
            dieEffect={sceneSkin.effect}
            dieSymbols={colorblind}
            controlsRef={controlsRef}
            onThrow={handleThrow}
            onSettled={handleSettled}
            targetSpot={targetSpot}
            onMoatSink={handleMoatSink}
            units={units}
            shakeSignal={shakeSignal}
            waterIdle={waterIdle || homeIdle}
            pose={menuPose}
          />
          <FirstFrame token={sceneToken} onDrawn={setDrawnToken} />
        </Canvas>
      )}

      {/*
        The cover over a canvas that has not caught up yet.
        
        Painted in the new arena's own sky, so the reveal reads as walking
        out into that place rather than as a panel being removed: the sky
        arrives first and the ground appears under it. It is only ever up
        for a frame or two — `pointerEvents="none"` so it cannot swallow a
        tap in that time.
      */}
      {stale && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: ARENAS[sceneArenaId].skyColor },
          ]}
        />
      )}

      {/*
        The preview's own loading state, while the item is painted and
        until the board has drawn it: the board's area in the sky of the
        battlefield it will show, and the game's spinner. The name and the
        button are already up over it (ItemPreviewBar), so the screen is
        the preview from the first frame after the tap. Never for an item
        that is already painted — that opens as it always did.
      */}
      {previewOwnScreen && (previewLoading || waiting) && (
        <PreviewLoading
          sky={ARENAS[preview?.kind === 'arena' ? preview.id : sceneArenaId].skyColor}
        />
      )}

      {/* Gesture layer (transparent, above the canvas). */}
      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />

      {/*
        There is no game-name bar across the top any more. It sat at y58
        spanning the full width while the trophy and coin pills sit at
        y52 on the left, so the two ran into each other — and the name was
        already on the launch card and again in the heading below.
      */}

      {/* Scoreboard */}
      {(phase === 'battle' ||
        phase === 'timeup' ||
        phase === 'won' ||
        phase === 'lost' ||
        phase === 'tie') && (
        /*
          A wide, invisible lane the scoreboard is measured in, so its
          width is its own and not squeezed by the screen; then it is
          moved and scaled into place clear of the menu button. David,
          3 Dec 2026: the menu circle sat on the score name.
        */
        <View pointerEvents="none" style={[styles.scoreboardLane, { top: 54 + hud.shift }]}>
        <View
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0 && w !== scoreboardNatural) setScoreboardNatural(w);
          }}
          style={[
            styles.scoreboard,
            {
              opacity: scoreboardNatural > 0 ? 1 : 0,
              transform: [{ translateX: scoreFit.left }, { scale: scoreFit.scale }],
            },
          ]}
        >
          <View style={[styles.scoreSide, playerFlash && styles.scoreFlashYou]}>
            <Text style={styles.scoreLabel}>YOU</Text>
            {warColors && (
              <View style={[styles.aiRollSwatch, { backgroundColor: warColors.player.hex }]} />
            )}
            <Text style={styles.scoreNumber}>{playerScore}</Text>
          </View>
          {/*
            The clock sits where "vs" does, between the two scores, for
            the length of the battle: the row is already as wide as a
            375pt phone allows, and the space under it is the jail.
          */}
          {phase === 'battle' || phase === 'timeup' ? (
            <BattleClock read={readClock} />
          ) : (
            <Text style={styles.scoreVs}>vs</Text>
          )}
          <View style={[styles.scoreSide, aiFlash && styles.scoreFlashAi]}>
            <Text style={styles.scoreNumber}>{aiScore}</Text>
            {warColors && (
              <View style={[styles.aiRollSwatch, { backgroundColor: warColors.ai.hex }]} />
            )}
            <Text style={styles.scoreLabel}>{opponent.short}</Text>
          </View>
          <View style={styles.aiMeta}>
            {/* Practice from Settings says so for the whole battle. */}
            {practice && <Text style={styles.practiceTag}>PRACTICE</Text>}
            {/*
              WHAT YOUR OPPONENT HAS, with a cross on each one.

              David, 25 Sep 2026: "put a little x over the color when
              your opponent gets it in game." It used to say this by
              fading the dot to 22% opacity — a difference in BRIGHTNESS
              between two small circles, read from across a room at
              speed, which is the hardest kind of difference to read and
              the easiest to mistake for a shadow. A cross is a shape,
              and a shape survives being small.

              Shown in Skirmish too, which it never was, and that is
              where it matters most: there is ONE jail in that mode, so
              a colour your opponent takes is a colour taken off you.
              Color War has no such row and wants none — there are only
              two colours in play and both are already on the scoreboard
              beside the scores.
            */}
            {opponentHas !== null && <OpponentDots taken={opponentHas} />}
          </View>
        </View>
        </View>
      )}

      {/*
        The battle menu, during a round: three lines (Marc, 2 Nov 2026),
        where the ↺ that left without a word used to be.
      */}
      {menuShowsIn(phase) && (
        <Pressable
          style={[styles.quitButton, { top: hud.top, left: hud.left }]}
          onPress={() => {
            playClick();
            setBattleMenu(true);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Battle menu"
        >
          <MenuIcon size={20} />
        </Pressable>
      )}

      {/* Announcer callout banner */}
      {callout && (
        <View pointerEvents="none" style={[styles.calloutWrap, { top: 150 + hud.shift }]} key={callout.key}>
          <Text style={styles.calloutText}>{callout.text}</Text>
        </View>
      )}

      {/* Player status HUD at the bottom, in the thumb zone. */}
      {phase === 'battle' && (
        <View
          pointerEvents="none"
          style={[styles.bottomHud, { bottom: bottomInset + 12 }]}
        >
          <View style={styles.resultRow}>
            {rolledFaces ? (
              <>
                {rolledFaces.map((face, i) => (
                  <View
                    key={i}
                    style={[styles.swatch, { backgroundColor: face.hex }]}
                  />
                ))}
                <Text
                  style={[
                    styles.resultText,
                    matchNote?.good && styles.matchText,
                    matchNote && !matchNote.good && styles.noMatchText,
                  ]}
                >
                  {matchNote
                    ? matchNote.text
                    : isMatch
                      ? `${rolledFaces[0].label.toUpperCase()}: NO ONE FREED`
                      : `${rolledFaces[0].label} · ${rolledFaces[1].label}`}
                </Text>
              </>
            ) : (
              <Text style={styles.hint}>
                {rolling ? 'Rolling…' : 'Tap to roll, swipe to throw'}
              </Text>
            )}
          </View>
          <Text style={styles.rescueCount}>
            {playerScore} / {target} RESCUED
          </Text>
        </View>
      )}

      {/*
        Pick / countdown / result overlays.

        The home screen goes away during a preview along with the tab bar
        and the pills. It is the biggest thing on this screen — the mode
        picker, the difficulty picker, the next-unlock line and the START
        button — and leaving it up meant a preview showed the item behind a
        full set of controls that have nothing to do with it. The point of
        opening one is to see the item and nothing else.
      */}
      {phase === 'pick' && preview === null && (
        <HomeMenu
          // Under the trophy and coin pills (y52 to y90 on a phone with
          // a status bar), wherever the system has put them.
          top={96 + hud.shift}
          bottom={navHeight}
          mode={mode}
          difficulty={difficulty}
          onMode={(id) => {
            modeRef.current = id;
            playClick();
            setMode(id);
          }}
          onDifficulty={pickDifficulty}
          hint={obstacleHint(difficulty, obstacleLook(arenaId).words)}
          stakes={stakesLine}
          onStart={() => startCountdown('casual')}
          onTwoPlayer={() => {
            playClick();
            setTwoPlayer(true);
          }}
          next={
            upNext
              ? { tier: upNext, name: upNextLabel!.name, at: upNext.at, trophies }
              : null
          }
          tester={unlockAll ? 'Family tester mode: everything unlocked, no ads' : null}
        />
      )}
      {/*
        A friendly shows the FRIEND and waits for their phone (David,
        1 Nov 2026: "it's not actually against each other"); the bot
        reveal and its search for a stranger belong to every other start.
      */}
      {phase === 'matching' && friendly && (
        <FriendlyWaitOverlay
          opponent={opponent}
          kind={friendly.kind}
          ready={friendReady}
          onDone={beginCountdown}
          onCancel={quitToMenu}
        />
      )}
      {phase === 'matching' && !friendly && (
        <MatchmakingOverlay
          opponent={opponent}
          trophies={trophies}
          me={me}
          mode={mode}
          difficulty={difficulty}
          stats={friendStats}
          botOnly={practice ? 'practice' : skipSearchRef.current ? 'no-show' : null}
          showReason={unlockAll}
          onDone={beginCountdown}
          onPlayer={startOnline}
          onCancel={quitToMenu}
        />
      )}

      {phase === 'arm' && (
        <View pointerEvents="none" style={styles.overlayClear}>
          <Text style={styles.countdownText}>ARM YOUR DICE!</Text>
        </View>
      )}
      {phase === 'go' && (
        <View pointerEvents="none" style={styles.overlayClear}>
          <Text style={[styles.countdownText, styles.battleText]}>BATTLE!</Text>
        </View>
      )}
      {phase === 'won' && (
        <View style={styles.roundOver}>
          <Text style={styles.overlayTitle}>Victory!</Text>
          {paidLines(`${lastDelta !== null && lastDelta >= 0 ? `+${lastDelta}` : lastDelta}`)}
          {lastXp > 0 && (
            <Text style={[styles.coinLine, styles.onGlass]}>
              +{lastXp} XP, season level {levelFor(season?.xp ?? 0)}
            </Text>
          )}
          {upNext && (
            <View style={styles.trophyNextRow}>
              <TierIcon tier={upNext} size={22} />
              <Text
                style={[styles.trophyNext, styles.onGlass]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.5}
              >
                Next unlock: {upNextLabel!.name} at {upNext.at} trophies
              </Text>
            </View>
          )}
          <Text style={[styles.overlayBody, styles.onGlass]}>
            {MODES[mode].name} victory!{'\n'}
            You {playerScore}, {opponent.name} {aiScore}.
          </Text>
          <View style={styles.roundOverPicker}>
            <DifficultyPicker
              difficulty={difficulty}
              onDifficulty={resultGuard(pickDifficulty)}
              hint={obstacleHint(difficulty, obstacleLook(arenaId).words)}
              stakes={stakesLine}
            />
          </View>
          {/* The share button is here and nowhere else: a win's picture only. */}
          {roundOverButtons(shareWinButton)}
        </View>
      )}
      {phase === 'tie' && (
        <View style={styles.roundOver}>
          <Text style={styles.overlayTitle}>It's a tie!</Text>
          <Text style={[styles.overlayBody, styles.onGlass]}>
            {playerScore}–{aiScore}. No one loses trophies.{'\n'}Settle it with a
            rematch!
          </Text>
          {practice ? (
            <Text style={[styles.coinLine, styles.onGlass]}>{PRACTICE_RESULT_LINE}</Text>
          ) : (
            <Text style={[styles.coinLine, styles.onGlass]}>
              +{lastCoins} coins → {wallet.coins}
            </Text>
          )}
          {lastXp > 0 && (
            <Text style={[styles.coinLine, styles.onGlass]}>
              +{lastXp} XP, season level {levelFor(season?.xp ?? 0)}
            </Text>
          )}
          <View style={styles.roundOverPicker}>
            <DifficultyPicker
              difficulty={difficulty}
              onDifficulty={resultGuard(pickDifficulty)}
              hint={obstacleHint(difficulty, obstacleLook(arenaId).words)}
              stakes={stakesLine}
            />
          </View>
          {roundOverButtons()}
        </View>
      )}
      {/*
        The menu pages. Each is a tab rather than a modal now — the Close
        buttons stay for the phone's own back gesture habits, and drop you
        on Battle.
      */}
      {/*
        The menu pages step aside while a preview is open. They are opaque
        by design — the board used to glow through them — so leaving one up
        would hide the very thing the preview exists to show.
      */}
      {heavyTabUp('store') && (
        <StoreScreen
          hidden={menuTab !== 'store' || (preview !== null && !holdShelf)}
          wallet={wallet}
          familyPreview={unlockAll}
          // Coins bought with money land in the same purse as coins won,
          // so the HUD and the price tags have to be told to look again.
          onBought={() => {
            setWallet({ ...getWallet() });
            // Buying the Gold Pass (or putting it back) pays every Gold
            // level already reached, straight away.
            claimGoldLevels();
          }}
          onPreview={(id) => showPreview({ kind: 'die', id, from: 'store' })}
          onPreviewArena={(id) => showPreview({ kind: 'arena', id, from: 'store' })}
          // A die or battlefield inside a money purchase: the same real
          // board, so a $0.99 die is seen the way a 450-coin one is.
          onPreviewItem={(target) => showPreview(target)}
          onOpenChest={() => setChestUp(true)}
          onOpenBox={setBoxUp}
          focusGold={goldFocus}
        />
      )}
      {menuTab === 'leaderboard' && preview === null && (
        <LeaderboardScreen
          trophies={trophies}
          wins={wins}
          modeWins={modeWins}
          played={played}
          modePlayed={modePlayed}
          onPreview={showPreview}
        />
      )}
      {/*
        Friends is a full-screen page over whatever is behind it, not a
        tab of its own: the bar is five cells on purpose and a sixth
        would squeeze every label.

        The `menuTab === 'leaderboard'` condition came off on 10 Sep 2026
        when Friends moved to the corner button. It was correct while the
        only way in was the Ranks page — it closed Friends when you left
        that tab — but the corner button is reachable from anywhere, so
        keeping it meant tapping Friends from the Store did nothing at
        all. It still draws only once an identity has been read, so the
        screen never flashes an empty friend code.
      */}
      {showFriends && me && (
        <FriendsScreen
          me={me}
          stats={friendStats}
          invite={invite}
          onInviteHandled={() => setInvite(null)}
          onIdentity={setMe}
          challenges={challenges}
          onAnswer={(id, action) => void answerBattle(id, action)}
          onChallenge={async (friend, m, d) => {
            const result = await sendChallenge(me, friend.playerId, m, d);
            if (!result.ok) return plainServerError(result.error);
            /*
              Shown straight away rather than waiting for the next poll.
              Five seconds of a screen that looks like nothing happened
              is how somebody taps it again.
            */
            setChallenges((c) => ({
              ...c,
              outgoing: {
                id: 'pending',
                mode: m,
                difficulty: d,
                expiresAt: result.expiresAt,
                who: { playerId: friend.playerId, name: friend.name, trophies: friend.trophies },
              },
            }));
            return null;
          }}
          onClose={() => setShowFriends(false)}
        />
      )}
      {/*
        "Marc wants a battle!" — across the top of whatever you were
        doing, for a few seconds, with its own zIndex so it sits over the
        board, the menus and the tab bar alike: it is the one thing in
        this game that interrupts.

        Drawn AFTER the Friends popup since 1 Nov 2026, not before the
        gesture layer where it used to be. A challenge arriving while
        Friends was open was drawn underneath the popup, so the one
        person looking at their friends list never saw it slide in.
        Later in the tree and the higher zIndex: on top either way.
      */}
      {banner && me && (() => {
        const c = challenges.incoming.find((x) => x.id === banner);
        if (!c) return null;
        return (
          <ChallengeBanner
            key={c.id}
            challenge={c}
            secondsLeft={secondsLeft(c.expiresAt, now)}
            onAccept={() => void answerBattle(c.id, 'accept')}
            onDecline={() => void answerBattle(c.id, 'decline')}
          />
        );
      })()}

      {heavyTabUp('inventory') && (
        <InventoryScreen
          hidden={menuTab !== 'inventory' || (preview !== null && !holdShelf)}
          trophies={trophies}
          arenaId={arenaId}
          skinId={loadout.skinId}
          onPreview={showPreview}
        />
      )}
      {menuTab === 'cups' && preview === null && (
        <TournamentScreen
          tournaments={withRotation(cups, Date.now())}
          states={cupStates}
          today={todayStamp()}
          onPlay={playCup}
          season={season}
          quest={quest}
          onChooseQuest={(id) => {
            const chosen = chooseQuest(getProgress().quest, id);
            if (!chosen || chosen === getProgress().quest) return;
            playClick();
            setQuestState(chosen);
            setQuest(chosen);
          }}
          gold={goldOwned}
          onGetGold={() => {
            playClick();
            // Straight to the Gold Pass at the bottom of the Store, by a
            // glide rather than a jump (see StoreScreen / glide.ts).
            setGoldFocus((n) => n + 1);
            setTab('store');
          }}
          onPreview={showPreview}
        />
      )}

      {/*
        Not until the item is on the board. David, 18 Oct 2026: "it shows
        the name and description and the equip button early" — the bar
        used to go up on the tap, over a shelf still waiting for the
        board, so the words arrived a beat before the thing they named.
      */}
      {previewView && (!waiting || previewOwnScreen) && (
        <ItemPreviewBar
          name={previewView.name}
          note={previewView.note}
          action={previewView.action}
          onAct={commitPreview}
          onClose={() => {
            playClick();
            showPreview(null);
          }}
        />
      )}

      {/*
        Only on the home screen and the menus. It used to show on the
        result screen too, where the scoreboard sits centred at y54 and
        would have run into these pills at y52 — the same collision the
        game-name bar had. The result screen reports the trophies and
        coins won in its own text anyway.
      */}
      {phase === 'pick' && menuTab !== 'leaderboard' && preview === null && (
        <StatsHud trophies={trophies} coins={wallet.coins} />
      )}

      {/*
        Settings and News, opposite the trophy and coin pills. Only while
        the menus are up — mid-battle the board wants the whole screen, and
        a stray tap on a gear during a throw would be its own bug.
      */}
      {phase === 'pick' && preview === null && (
        <TopButtons
          friendsReady={me !== null}
          onFriends={() => setShowFriends(true)}
          onSettings={() => setPopup('settings')}
          onNews={() => {
            newsSeen();
            setPopup('news');
          }}
        />
      )}

      {/*
        The bar itself, and ONLY on the home screen.

        It used to be hidden for the battle and the countdown but left up
        over the victory, defeat and tie screens — so the tabs sat under a
        result, inviting you into the Store from the middle of a match that
        had just finished. Those screens carry their own PLAY AGAIN and
        HOME, which is the way out of them; HOME is where the tabs live.
      */}
      {phase === 'pick' && preview === null && (
        <BottomNav active={tab} onSelect={setTab} />
      )}

      {shareSheet !== null && phase === 'won' && (
        <ShareWinSheet
          state={shareSheet}
          lines={cardLines(shareResult)}
          pictureHeight={340}
          onShare={() => void shareNow()}
          onClose={() => setShareSheet(null)}
        />
      )}

      {/*
        The free chest, opened from the top of the Shop. Its coins are in
        the wallet the moment it opens, so the pills are told to look.
      */}
      {chestUp && phase === 'pick' && (
        <DailyChestPopup
          onOpened={() => setWallet({ ...getWallet() })}
          onClose={() => setChestUp(false)}
        />
      )}

      {/*
        A Mystery Box, opened from the Shop. The coins are taken and the
        prize is in the save the moment Confirm is pressed (openBox), so
        the coin pill and the cupboard are told to look then; the sliding
        strip that follows is only the show. A box never holds trophies.
      */}
      {boxUp !== null && phase === 'pick' && (
        <MysteryBoxFlow
          boxId={boxUp}
          coins={wallet.coins}
          owned={wallet.owned}
          onOpened={() => {
            setWallet({ ...getWallet() });
          }}
          onUse={(prize) =>
            setLoadout(
              prize.kind === 'arena' ? { ...equipArena(prize.id as ArenaId) } : { ...equipSkin(prize.id) },
            )
          }
          onClose={() => setBoxUp(null)}
        />
      )}

      {rewards.length > 0 && (
        <RewardPopup
          reward={rewards[0]}
          onClose={() => setRewards((queue) => queue.slice(1))}
        />
      )}

      {battleMenu && menuShowsIn(phase) && (
        <BattleMenu
          title={menuTitle(menuKind)}
          note={friendly?.kind === 'match' ? `${friendly.opponentName} is still playing` : menuNote(menuKind)}
          audio={audioPrefs}
          onAudio={setAudioPrefs}
          onResume={() => setBattleMenu(false)}
          onHowTo={() => setPopup('howto')}
          leave={leaveWords(
            friendly && friendly.kind === 'friend'
              ? { kind: 'friend', friendName: friendly.opponentName }
              : practice
                ? { kind: 'practice' }
                : {
                  kind: 'computer',
                  trophies: getProgress().trophies,
                  difficulty: difficultyRef.current,
                  // The cups finishRound scores against, asked the same way.
                  runs: runsALossEnds(
                    scorableTournaments(withRotation(cups, Date.now()), todayStamp()),
                    cupStates,
                    { mode: modeRef.current, difficulty: difficultyRef.current },
                  ),
                },
          )}
          onLeave={leaveBattle}
          where={whereLine(menuKind, modeRef.current, difficultyRef.current, friendly?.opponentName)}
          readClock={readClock}
        />
      )}

      {popup === 'howto' && (
        <Popup
          title="How to play"
          onClose={() => {
            // Seen counts as seen whether they read to the end or shut it
            // on page one. A tutorial that keeps coming back because you
            // did not finish it is worse than one you never opened.
            markTutorialSeen();
            setPopup(null);
          }}
        >
          <TutorialScreen
            symbols={colorblind}
            onClose={() => {
              markTutorialSeen();
              setPopup(null);
            }}
          />
        </Popup>
      )}

      {popup === 'whatsnew' && whatsNewPost && (
        <Popup
          title="What's new"
          onClose={() => {
            newsSeen();
            setPopup(null);
          }}
        >
          <WhatsNew
            item={whatsNewPost}
            onDone={() => {
              newsSeen();
              setPopup(null);
            }}
            onAllNews={() => {
              newsSeen();
              setPopup('news');
            }}
          />
        </Popup>
      )}

      {popup === 'news' && (
        <Popup title="News" onClose={() => setPopup(null)}>
          <NewsScreen />
        </Popup>
      )}

      {popup === 'settings' && (
        <Popup title="Settings" onClose={() => setPopup(null)}>
          {/*
            Shrinks the panel by the keyboard's height, so there is
            somewhere to scroll the code box TO. Scrolling alone would not
            help: with the panel still full height, the box would scroll to
            a part of the page the keyboard is sitting on top of.

            iOS only. Android resizes the window for the keyboard by itself
            (Expo's default softwareKeyboardLayoutMode), and stacking this
            on top of that would count the keyboard twice.
          */}
          <KeyboardAvoidingView
            style={styles.settingsPanel}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {/*
              Four sliders make this page taller than any phone, so the
              middle scrolls while the version line stays pinned below it.

              `bounces` stays ON: the rubber-band when you pull is what
              tells you the page can move at all, and without it this felt
              like a dead end.

              The scroll BAR is off. It was briefly on for the same reason,
              but it draws over the right-hand edge of whatever it passes,
              and on a page of sliders and toggles that is a bar sitting on
              top of the controls. The bounce carries the message on its
              own, and the page no longer runs under the tab bar, so there
              is nothing hidden for the indicator to hint at.
            */}
            <ScrollView
              ref={settingsScrollRef}
              style={styles.settingsScroll}
              contentContainerStyle={styles.settingsScrollContent}
              bounces
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
            <Text style={styles.settingsSectionTitle}>VOLUME</Text>
            {/* The same four sliders the battle menu shows (VolumeSliders). */}
            <VolumeSliders value={audioPrefs} onChange={setAudioPrefs} />
            <View style={styles.settingsDividerLine} />
            {/*
              Colourblind mode. The palette does not change — it is already
              built for colour-vision deficiency — a shape is added on top,
              so nobody has to make a fine colour judgement in a hurry.
            */}
            <Pressable
              style={styles.toggleRow}
              onPress={() => {
                playClick();
                const next = !colorblind;
                setColorblind(next);
                setColorblindMode(next);
              }}
            >
              <View style={styles.toggleText}>
                {/*
                  Always the shape, on or off. It used to swap to a blank
                  white square when the mode was off, which read as a second
                  empty checkbox next to the real one — and a setting called
                  "shapes" losing its shape whenever it was off was the one
                  state where the icon had nothing to say.
                */}
                <View style={styles.toggleLabelRow}>
                  <ShapesIcon size={18} />
                  <Text style={styles.toggleLabel}>Colorblind mode</Text>
                </View>
                <Text style={styles.toggleNote}>
                  Adds a shape to every color, on the dice and the
                  prisoners.
                </Text>
              </View>
              <View style={[styles.toggleBox, colorblind && styles.toggleBoxOn]}>
                <Text style={styles.toggleTick}>{colorblind ? '✓' : ''}</Text>
              </View>
            </Pressable>
            {/*
              PRACTICE AGAINST A BOT. Marc, 4 Nov 2026: "there should be a
              button in settings that lets you play a bot as practice and
              those battles don't count for anything". Leaves Settings and
              starts a battle the way Start battle does, at the mode and
              difficulty already chosen, with no search (stakes.ts).
            */}
            <View style={styles.settingsDividerLine} />
            <Pressable
              style={styles.toggleRow}
              accessibilityRole="button"
              onPress={() => {
                playClick();
                setPopup(null);
                setTab('play');
                startCountdown('practice');
              }}
            >
              <View style={styles.toggleText}>
                <View style={styles.toggleLabelRow}>
                  <Text style={styles.toggleLabel}>Practice against a bot</Text>
                </View>
                <Text style={styles.toggleNote}>
                  {MODES[mode].name} · {AI_DIFFICULTIES[difficulty].label}. Just for fun: no
                  trophies, coins or XP.
                </Text>
              </View>
            </Pressable>
            {/*
              TELL ME WHEN THERE IS A NEW UPDATE.

              David, 25 Sep 2026: "make push notifications for when
              there's a new update."

              Hidden entirely while `pushState` is 'unavailable', which
              is every binary in existence today — expo-notifications is
              native code and the module is switched OFF until a build
              can be made (see src/game/pushSdk.ts for why, and for the
              five steps). A row offering something the binary cannot do
              would be a row that does nothing when tapped.

              It is HERE, in Settings, rather than at launch, and that
              is the whole reason there is a row at all. iOS gives an app
              one chance at the permission prompt, for good; asking on
              first launch, before a child has seen a die roll, is the
              ask most likely to be refused forever. Somebody who has
              come to this screen has gone looking.
            */}
            {push !== 'unavailable' && (
              <>
                <View style={styles.settingsDividerLine} />
                <Pressable
                  style={styles.toggleRow}
                  disabled={push === 'on'}
                  onPress={() => {
                    playClick();
                    if (!me) return;
                    void askToBeTold(me).then(setPush);
                  }}
                >
                  <View style={styles.toggleText}>
                    <View style={styles.toggleLabelRow}>
                      <Text style={styles.toggleLabel}>Tell me about updates</Text>
                    </View>
                    <Text style={styles.toggleNote}>
                      {push === 'on'
                        ? "We'll let you know when there's a new version."
                        : push === 'off'
                          ? 'Turned off. You can turn it back on in your phone’s Settings, under Dice Battles.'
                          : "We'll only tell you when there's a new version. Nothing else."}
                    </Text>
                  </View>
                  <View style={[styles.toggleBox, push === 'on' && styles.toggleBoxOn]}>
                    <Text style={styles.toggleTick}>{push === 'on' ? '✓' : ''}</Text>
                  </View>
                </Pressable>
              </>
            )}
            {/*
              RATE DICE BATTLES. A row the player chooses, opening the App
              Store's own review page. Never a pop-up: Apple's guideline
              5.6.1 bans home-made review prompts (see src/game/review.ts).
            */}
            <View style={styles.settingsDividerLine} />
            <Pressable
              style={styles.toggleRow}
              accessibilityRole="link"
              onPress={() => {
                playClick();
                void Linking.openURL(reviewUrlFor(Platform.OS)).catch(() => {});
              }}
            >
              <View style={styles.toggleText}>
                <View style={styles.toggleLabelRow}>
                  <Text style={styles.toggleLabel}>Rate Dice Battles</Text>
                </View>
                <Text style={styles.toggleNote}>
                  Enjoying it? A rating on {Platform.OS === 'android' ? 'Google Play' : 'the App Store'} helps
                  other families find the game.
                </Text>
              </View>
            </Pressable>
            {/*
              MORE FROM PAPER SHIP STUDIO (David, 13 Nov 2026: "build the
              Vector Faces link"). One quiet row, never an advert: a
              grown-up check comes before the App Store opens. The rules
              are in src/game/moreFromStudio.ts.
            */}
            <View style={styles.settingsDividerLine} />
            <View
              onLayout={(e) => {
                studioRowY.current = e.nativeEvent.layout.y;
              }}
            >
              <MoreFromStudio
                onInputFocus={() => {
                  studioFocused.current = true;
                  revealCodeBox();
                }}
                onInputBlur={() => {
                  studioFocused.current = false;
                }}
              />
            </View>
            <View style={styles.settingsDividerLine} />
            <Text style={styles.settingsStats}>
              {trophies} {trophies === 1 ? 'trophy' : 'trophies'}{'\n'}Easy ×{wins.easy}   Medium ×
              {wins.medium}   Hard ×{wins.hard}
            </Text>
            {/*
              Copyright notice (David, 2 Nov 2026: "add copyrights"). The
              company is Paper Ship Studio LLC since 5 Nov 2026 (Marc:
              "we're now Paper Ship Studio LLC").
            */}
            <Text style={styles.copyrightLine}>
              © {new Date().getFullYear()} Paper Ship Studio LLC. All rights reserved.{'\n'}
              Paper Ship Studio™ and Dice Battles: Color Rush™ are trademarks of Paper Ship Studio LLC.
            </Text>
            {/*
              WHERE THE ADS GOT TO — testers only.

              David, 11 Sep 2026: "there's no ads in the game." Every
              failure in ads.ts is swallowed on purpose, which is right
              for a player and useless for finding out why, and there is
              no Mac here to read a device log with. So the state says
              itself, on the phone, to the people who turned tester mode on.

              Read at render rather than held in state: it is only ever
              looked at by somebody who has just opened Settings, and a
              subscription would be machinery for a line of text.
            */}
            {unlockAll && <AdStatusLine />}
            <View style={styles.settingsDividerLine} />
            <View
              style={styles.codeRow}
              onLayout={(e) => {
                codeRowY.current = e.nativeEvent.layout.y;
              }}
            >
              <TextInput
                style={styles.codeInput}
                value={codeInput}
                onChangeText={setCodeInput}
                onSubmitEditing={submitCode}
                onFocus={() => {
                  codeFocused.current = true;
                  // Covers the case where the keyboard is already open —
                  // keyboardDidShow will not fire again for this tap.
                  revealCodeBox();
                }}
                onBlur={() => {
                  codeFocused.current = false;
                }}
                placeholder="Secret code…"
                placeholderTextColor="rgba(29,26,46,0.45)"
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="go"
              />
              <Pressable style={styles.codeGo} onPress={submitCode}>
                <Text style={styles.codeGoText}>OK</Text>
              </Pressable>
            </View>
            {(codeFeedback ?? (unlockAll ? 'Tester mode ON' : null)) && (
              <Text style={styles.codeStatus}>
                {codeFeedback ?? 'Tester mode ON'}
              </Text>
            )}
            <View style={styles.settingsDividerLine} />
            {/*
              How to play moved here on 10 Sep 2026, out of the corner
              row, at David's request. It opens by itself on a first
              launch and most people never want it again, so it was
              holding a permanent button for a one-off — and Settings is
              exactly where somebody looks for the thing they want once
              in a while. First in this group because it is the one a
              person is most likely to be hunting for.
            */}
            <Pressable
              style={styles.bugReportButton}
              onPress={() => setPopup('howto')}
            >
              <Text style={styles.bugReportButtonText}>How to play</Text>
            </Pressable>
            <Pressable
              style={styles.bugReportButton}
              onPress={() => setShowBugReport(true)}
            >
              <Text style={styles.bugReportButtonText}>Report a bug</Text>
            </Pressable>
            {/*
              NO SOUND CREDITS HERE, since 5 Nov 2026. There used to be a
              SOUNDS & MUSIC section naming the Creative Commons music and
              crowd cheer, because their licence required the names to be
              somewhere a player can reach. Marc: "take away the music that we had
              before and take away the credits for it so we don't have to
              give credits to anyone and all the music in the game is just
              ours." The music, fanfares, sting, purchase sound and cheer
              are now the studio's own (tools/music), and what is left —
              Kenney's dice and announcer — is CC0, which asks for nothing.
              assets/sounds/CREDITS.md keeps the record; tests/audio.test.ts
              brings a credit line back here the day that file gains a row
              marked "attribution required".
            */}
            </ScrollView>
            {/*
              The version, the last row of the panel. It no longer has to
              be positioned absolutely to survive: the popup gives Settings
              a box of its own with a known bottom, rather than a page
              competing with a tab bar for the same edge.
            */}
            <Text
              style={styles.versionLine}
              onLongPress={() => setShowAdStatus((on) => !on)}
              accessibilityHint="Hold to show where the ads got to"
            >
              {GAME_VERSION}
            </Text>
            {showAdStatus && !unlockAll && <AdStatusLine />}
          </KeyboardAvoidingView>
        </Popup>
      )}
      <BugReportModal
        visible={showBugReport}
        onClose={() => setShowBugReport(false)}
      />
      {phase === 'lost' && (
        <View style={styles.roundOver}>
          <Text style={styles.overlayTitle}>Defeat!</Text>
          {paidLines(`${lastDelta}`)}
          {lastXp > 0 && (
            <Text style={[styles.coinLine, styles.onGlass]}>
              +{lastXp} XP, season level {levelFor(season?.xp ?? 0)}
            </Text>
          )}
          <Text style={[styles.overlayBody, styles.onGlass]}>
            {opponent.name} wins this {MODES[mode].name} battle {aiScore}–{playerScore}.{'\n'}
            Avenge your prisoners!
          </Text>
          <View style={styles.roundOverPicker}>
            <DifficultyPicker
              difficulty={difficulty}
              onDifficulty={resultGuard(pickDifficulty)}
              hint={obstacleHint(difficulty, obstacleLook(arenaId).words)}
              stakes={stakesLine}
            />
          </View>
          {roundOverButtons()}
        </View>
      )}
      {/*
        THE REMATCH ROOM (rematch.ts), over the result screen from the
        ask until the other player answers — or has gone. Last in the
        tree so it covers every result screen; the challenge banner's
        own zIndex keeps that on top of it. `ready` never turns true
        here: the battle itself arrives through startFriendly, which
        takes this down and puts the friend's own waiting room up.
      */}
      {rematchWait && rematch && !friendly && (
        <FriendlyWaitOverlay
          opponent={opponent}
          kind={rematch.kind}
          ready={false}
          gone={rematchWait.gone}
          waitMs={rematchWait.waitMs}
          onDone={() => {}}
          onCancel={leaveRematchWait}
        />
      )}
      {/* Last, so "Is this you?" sits above the tutorial and every popup. */}
      {accountOffer && (
        <AccountPickPopup
          accounts={accountOffer}
          onNew={() => {
            void declineAccounts();
            setAccountOffer(null);
          }}
        />
      )}
    </View>
  );
}

/*
 * Words that float over the live board sit on their own solid white
 * chip (the callout, the countdown, the roll result), and the result
 * screens on a dark wash, so no line depends on which battlefield is
 * behind it.
 */

/** Whether a "#rrggbb" colour is dark enough to want white on it. */
function isDark(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return false;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  // Perceived brightness, 0 to 255. The halfway mark is a little low on
  // purpose: black on a mid sky reads better than white on one.
  return 0.299 * r + 0.587 * g + 0.114 * b < 120;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#8ec8f7',
  },
  hydrating: {
    flex: 1,
    backgroundColor: THEME.ground,
  },
  canvas: {
    flex: 1,
  },
  scoreboardLane: {
    // Up where the title used to sit, which is above the jail rather than
    // on top of it. Far wider than any screen, so the bar inside it is
    // measured at its own width; scoreboardFit.ts then places it.
    position: 'absolute',
    top: 54,
    left: 0,
    width: 4000,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  scoreboard: {
    // Scaled from its left edge, so the left stays where scoreboardFit
    // put it, clear of the menu button.
    transformOrigin: 'left top',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    borderRadius: SHAPE.radius,
    // Tightened from 14 / 10 / 8 on 1 Nov 2026 to make room for the
    // battle clock where "vs" was, so the row is barely wider than
    // before on a 375pt phone (measured in react-native-web with the
    // longest opponent name: 336pt with the clock, 332pt before it).
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 6,
  },
  scoreSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  scoreFlashYou: {
    backgroundColor: 'rgba(28,122,72,0.30)',
  },
  scoreFlashAi: {
    backgroundColor: 'rgba(179,52,26,0.30)',
  },
  scoreLabel: {
    color: THEME.inkSoft,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  scoreNumber: {
    color: THEME.ink,
    fontSize: 24,
    fontWeight: '900',
  },
  scoreVs: {
    color: THEME.inkFaint,
    fontSize: 13,
    fontWeight: '800',
  },
  aiMeta: {
    alignItems: 'center',
    gap: 3,
    marginLeft: 2,
  },
  practiceTag: {
    color: THEME.inkSoft,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  calloutWrap: {
    position: 'absolute',
    top: 150,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  calloutText: {
    color: THEME.ink,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
    overflow: 'hidden',
    borderRadius: SHAPE.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  audioRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  audioButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: THEME.surface,
  },
  audioButtonOff: {
    backgroundColor: THEME.sunk,
  },
  audioText: {
    color: THEME.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  audioTextOff: {
    color: THEME.inkFaint,
  },
  quitButton: {
    position: 'absolute',
    top: 52,
    left: 18,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trophyLine: {
    color: THEME.onGround,
    fontSize: 24,
    fontWeight: '900',
    marginTop: 10,
  },
  medalLine: {
    color: THEME.inkSoft,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  /*
    Coins were computed and stored after every battle and never shown
    anywhere, while the tutorial promises "You earn coins too". This is
    trophyNext without its fixed height, which only exists to stop the
    home-screen column shifting.
  */
  coinLine: { color: THEME.inkSoft, fontSize: 13.5, fontWeight: '700', marginTop: 4 },
  /*
    The picture and the sentence sit on one line together. Centred,
    because everything else in this column is, and with the row carrying
    the top margin so the two cannot drift apart vertically.
  */
  trophyNextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 4,
  },
  trophyNext: {
    color: THEME.inkSoft,
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
    // One line at the default text size — arena names differ in length
    // and this sits above the mode picker, so a wrap would push the
    // whole column down. minHeight, not height: at a larger system text
    // size a hard height clipped the line instead of reflowing it, and
    // a menu that moves is a smaller problem than a menu you cannot
    // read. The scaling cap is on the Text itself.
    minHeight: 18,
    marginTop: 4,
  },
  // The Color War scoreboard's two colour squares (the opponent's last
  // roll used to flash here too; David, 1 Nov 2026: "Get rid of ghost
  // rolls." — see the scoreboard).
  aiRollSwatch: {
    width: 13,
    height: 13,
    borderRadius: 3,
    borderWidth: 1,
    // These sit on the white scoreboard card now, where a white border
    // was invisible.
    borderColor: 'rgba(29,26,46,0.35)',
  },
  bottomHud: {
    position: 'absolute',
    // Was a hardcoded 34 — right by coincidence, since that happens to be
    // the iPhone home-indicator inset. On a phone with a home button it
    // wasted 34pt of board for nothing. Derived now, so it is right on
    // purpose rather than by accident.
    // bottom is applied at render — see safeArea.ts, a fold changes it.
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  rescueCount: {
    color: THEME.ink,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
    overflow: 'hidden',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 30,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: SHAPE.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 6,
    marginHorizontal: 4,
    borderWidth: 2,
    borderColor: 'rgba(29,26,46,0.35)',
  },
  resultText: {
    color: THEME.ink,
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 10,
  },
  matchText: {
    color: THEME.good,
    fontWeight: '900',
  },
  // A pair landed but nobody got out. Not a celebration and not a
  // failure to roll either — amber, the same colour the Ranks page uses
  // for "nothing is broken, but read this".
  noMatchText: {
    color: '#7a5200',
    fontWeight: '900',
  },
  hint: {
    color: THEME.inkSoft,
    fontSize: 15,
    fontWeight: '500',
  },
  /**
   * The screen after a game: a wash of the ground you can see the board
   * through.
   *
   * David, 25 Aug 2026: "make the screen after each game transparent".
   * The result screen is a note laid over the battle you just played,
   * and hiding the final board threw away the thing the player wants to
   * look at.
   *
   * The wash is dark and the words on it are white (GLASS in theme.ts),
   * so the board that decides how thick it must be is the PALEST one:
   * at 0.72 white still reads 4.7:1 over pure white, which is whiter
   * than the snow. Anything that makes this more transparent has to pass
   * the test in tests/screen.test.ts that works that out for every sky.
   */
  roundOver: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GLASS,
    paddingHorizontal: 28,
  },
  /** Text sitting on `roundOver`: the white that is written on the ground. */
  /** The difficulty picker on a result screen: full width, a little air above. */
  roundOverPicker: {
    alignSelf: 'stretch',
    marginTop: 14,
  },
  onGlass: {
    color: THEME.onGround,
  },
  /*
   * Settings is a page of its own now, not a card floating over the game.
   * It used to be a translucent popup on the home screen; David asked for
   * it to behave like every other tab, so it is solid and full height and
   * matches Store, Cups, Items, Ranks and News.
   */
  settingsPanel: {
    // Shrinks to its content up to the popup's own max height, rather
    // than filling a screen it no longer owns. No flexGrow: there is no
    // proven space to grow into inside a maxHeight-capped panel.
    flexShrink: 1,
    paddingBottom: 0,
  },
  settingsScroll: {
    /*
      `flexShrink: 1` — deliberately NOT `flex: 1`, and this reverses what
      was right when Settings was a full page.

      `flex: 1` means flexBasis 0: "start at nothing and grow into space my
      parent proves it has". A parent with a definite height can prove it.
      The popup panel is capped with maxHeight and has NO height of its
      own, so it can never prove anything — and the scroll resolved to
      exactly zero. Settings opened to a title, a ✕ and a blank hole where
      every control should be.

      flexShrink with basis auto starts at the content's full height and
      shrinks to whatever the capped panel allows, which is the behaviour a
      scrolling area inside a "grow to fit, up to a limit" box needs.

      Verified in the real Yoga engine rather than by eye: iPhone SE gives
      panel 521 / scroll 452 this way, and panel 69 / scroll 0 with flex:1.
      tests/popupLayout.test.ts runs that same check.
    */
    flexShrink: 1,
  },
  settingsScrollContent: {
    /*
      Inset to match the popup's own title row, which carries the same 18.
      The rows had NO horizontal padding, so every slider and button ran
      edge to edge against the panel's rounded border while the title sat
      neatly inside it — the settings looked wider than the panel holding
      them.

      Safe to narrow the sliders: each one measures its own width and its
      page position on layout, and React Native re-fires that whenever the
      width changes, so the touch maths follows the new size rather than
      remembering the old one.
    */
    paddingHorizontal: 18,
    /*
      Breathing room under the last thing on the page. Without it the final
      row sits flush against the bottom edge of the scroll area and looks
      clipped. Padding here rather than a margin on the version line so
      anything added below it gets the same clearance.
    */
    paddingBottom: 26,
  },
  // Same header as Store, Cups, Items, Ranks and News — it is one of
  // them now, so it should not look like a leftover dialog.
  settingsSectionTitle: {
    color: THEME.inkFaint,
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  settingsDividerLine: {
    height: 1,
    backgroundColor: 'rgba(29,26,46,0.15)',
    marginVertical: 12,
  },
  settingsStats: {
    color: THEME.inkSoft,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 24,
  },
  copyrightLine: {
    color: THEME.inkSoft,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 6,
  },
  bugReportButton: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: THEME.tile,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    alignItems: 'center',
  },
  bugReportButtonText: {
    color: THEME.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  versionLine: {
    // The one row outside the scroll, so it needs the inset stated rather
    // than inherited — otherwise it is the only line in the popup still
    // running the full panel width. Invisible while the version string is
    // short and centred; not invisible the first time it is not.
    paddingHorizontal: 18,
    marginTop: 10,
    color: THEME.inkFaint,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textAlign: 'center',
    // Stated, so the glyph box is never tighter than the descenders in a
    // version string need.
    lineHeight: 15,
  },
  overlayClear: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayTitle: {
    ...GROUND_TITLE,
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  overlayBody: {
    color: THEME.inkSoft,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 23,
  },
  overlayPrompt: {
    color: THEME.inkSoft,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 26,
  },
  // ARM YOUR DICE! / BATTLE! flash over the bare board, so each carries
  // its own paper chip — the same trick as the callout banner.
  countdownText: {
    color: THEME.ink,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
    overflow: 'hidden',
    borderRadius: SHAPE.radius,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  battleText: {
    color: THEME.accent,
    fontSize: 52,
  },
  /** The icon and the name, side by side, centred in the chip. */
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  toggleText: {
    flex: 1,
  },
  toggleLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toggleLabel: {
    color: THEME.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  toggleNote: {
    color: THEME.inkSoft,
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 2,
  },
  toggleBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    backgroundColor: THEME.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBoxOn: {
    backgroundColor: THEME.good,
    borderColor: THEME.goodLip,
  },
  toggleTick: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '900',
  },
  codeInput: {
    flex: 1,
    color: THEME.ink,
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: SHAPE.radiusSm,
    backgroundColor: THEME.sunk,
    borderWidth: SHAPE.line,
    borderColor: 'rgba(29,26,46,0.35)',
  },
  codeGo: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: SHAPE.radiusSm,
    backgroundColor: THEME.gold,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.goldLip,
  },
  codeGoText: {
    color: THEME.onGold,
    fontSize: 14,
    fontWeight: '800',
  },
  endButtons: {
    flexDirection: 'row',
    // Three buttons after a win; on a narrow phone the row wraps rather
    // than squeezing any of them under 44pt.
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    marginTop: 26,
    alignItems: 'center',
  },
  playAgainButton: {
    paddingHorizontal: 26,
    paddingVertical: 14,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.accent,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.accentLip,
  },
  /** Share your win: paper with an ink line, beside the accent Play again. */
  shareWinButton: {
    minHeight: MIN_TAP,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    justifyContent: 'center',
  },
  shareWinText: {
    color: THEME.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  playAgainText: {
    color: THEME.onAccent,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  homeButton: {
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
  },
  homeText: {
    color: THEME.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  codeStatus: {
    color: THEME.good,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
    textAlign: 'center',
  },
});
