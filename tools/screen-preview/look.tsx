import React from 'react';
import { createRoot } from 'react-dom/client';
import { Text, View } from 'react-native';
import { BottomNav } from '../../src/demo/BottomNav';
import { InventoryScreen, resetInventoryViewForTests } from '../../src/demo/InventoryScreen';
import { LeaderboardScreen } from '../../src/demo/LeaderboardScreen';
import { NewsScreen } from '../../src/demo/NewsScreen';
import { Popup } from '../../src/demo/Popup';
import { RewardPopup } from '../../src/demo/RewardPopup';
import { StatsHud } from '../../src/demo/StatsHud';
import { StoreScreen } from '../../src/demo/StoreScreen';
import { TopButtons } from '../../src/demo/TopButtons';
import { TournamentScreen } from '../../src/demo/TournamentScreen';
import { TutorialScreen } from '../../src/demo/TutorialScreen';
import { BattleMenu } from '../../src/demo/BattleMenu';
import { MatchmakingOverlay } from '../../src/demo/MatchmakingOverlay';
import { BootSplash } from '../../src/demo/BootSplash';
import { Confirm } from '../../src/ui/Confirm';
import { ItemPreviewBar } from '../../src/demo/ItemPreviewBar';
import { ChallengeBanner } from '../../src/demo/ChallengeBanner';
import { BattleClock } from '../../src/demo/BattleClock';
import { MoreFromStudio } from '../../src/demo/MoreFromStudio';
import { CrashScreen } from '../../src/debug/CrashScreen';
import { FriendsScreen } from '../../src/demo/FriendsScreen';
import { ShareWinSheet } from '../../src/demo/ShareWinSheet';
import { DifficultyPicker } from '../../src/demo/HomeMenu';
import { GLASS } from '../../src/ui/theme';
import { DailyChestCard, DailyChestPopup } from '../../src/demo/DailyChest';
import { resetChestForTests } from '../../src/game/dailyChest';
import { todayStamp, TOURNAMENTS } from '../../src/game/tournament';
import { withRotation } from '../../src/game/cupRotation';
import { THEME } from '../../src/ui/theme';
import { HomeMenu } from '../../src/demo/HomeMenu';
import { MysteryBoxFlow } from '../../src/demo/MysteryBoxes';
import { todaysSix } from '../../src/game/dailySix';
import { COIN_ITEMS } from '../../src/game/rarity';
import { DICE_SKINS } from '../../src/game/diceSkins';
import { resetWalletForTests } from '../../src/game/currency';
import { Image } from 'react-native';
import { nextTier, tierLabel } from '../../src/game/progress';
import { GAME_FONT, setGameFontReadyForTest } from '../../src/ui/gameFont';
// @ts-expect-error the preview bundler turns the file into a data URL
import lilita from '../../assets/fonts/LilitaOne-Regular.ttf';

/**
 * The look sheet: every menu page and the common popups, each in a
 * phone-sized frame, in one picture. Built 8 Dec 2026 for the Game Night
 * restyle, when one token change moved every screen at once and each had
 * to be looked at. `?only=store` (or any frame's name) draws one.
 *
 *   SCREEN is not used here; build with look.tsx as the entry and run
 *   LOOK=1 node tools/screen-preview/shoot.js out.png
 */
// `?font=0` draws the page as a phone that could not load the lettering.
if (new URLSearchParams(location.search).get('font') !== '0') {
  const face = document.createElement('style');
  face.textContent = `@font-face{font-family:'${GAME_FONT}';src:url(${lilita})}`;
  document.head.appendChild(face);
  setGameFontReadyForTest(true);
}
document.body.style.margin = '0';
document.body.style.background = '#444';
document.body.style.overflow = 'hidden';
const host = document.createElement('div');
document.body.appendChild(host);
const params = new URLSearchParams(location.search);
const only = params.get('only');
// ?now=2026-12-28T17:00:00Z draws the page as it is at that instant (the
// clock still runs on from there), for anything that turns on the date:
// the limited time shelf of holiday dice, Today's Six, the Index.
if (params.get('now') !== null) {
  const shift = Date.parse(params.get('now')!) - Date.now();
  const real = Date.now.bind(Date);
  Date.now = () => real() + shift;
}
// ?holiday=starry:newyear,sprinkles:newyear makes existing dice stand in
// as holiday dice (src/game/holidays.ts) for this picture only.
for (const pair of (params.get('holiday') ?? '').split(',').filter(Boolean)) {
  const [id, event] = pair.split(':');
  const skin = DICE_SKINS.find((s) => s.id === id);
  if (skin) skin.event = event as any;
}
const W = Number(params.get('w') ?? 393);
const H = Number(params.get('h') ?? 852);

const no = () => {};
/** The Shop card five hours after a chest, beside the ready one. */
function ChestWaiting() {
  resetChestForTests({ openedAt: Date.now() - 19 * 3600 * 1000 + 12 * 60000 });
  const card = <DailyChestCard hidden={false} onOpen={no} />;
  // Put back for whatever else is drawn on this sheet.
  setTimeout(() => resetChestForTests(), 0);
  return card;
}
const chrome = (tab: any) => (
  <>
    <StatsHud trophies={23} coins={Number(new URLSearchParams(location.search).get('coins') ?? 1275)} />
    <TopButtons onFriends={no} friendsReady onSettings={no} onNews={no} />
    <BottomNav active={tab} onSelect={no} />
  </>
);

const next = nextTier(23)!;
// The Shop with one of today's six already owned, and the cupboard with
// a few coin items in it (?own=all owns every coin item: the odds list
// then shows what a box pays instead).
const six = todaysSix();
const ownedForLook =
  params.get('own') === 'all' ? COIN_ITEMS.map((item) => item.key) : [six[1].key, 'zebra', 'galaxy', 'arena:cove'];
const coinsForLook = Number(params.get('coins') ?? 1275);
resetWalletForTests({ coins: coinsForLook, owned: ownedForLook });
// ?inv=index opens the Inventory on its Index.
if (params.get('inv') === 'index') resetInventoryViewForTests('index');
const boxForLook = (params.get('box') ?? 'silver') as any;
const prizes: Record<string, any> = {
  die: { kind: 'dice', id: 'tiger', name: 'Tiger', key: 'tiger', rarity: 'rare' },
  arena: { kind: 'arena', id: 'toybox', name: 'Toy Room', key: 'arena:toybox', rarity: 'legendary' },
  coins: { kind: 'coins', amount: 500 },
};
const prizeForLook = prizes[params.get('prize') ?? 'die'];
// ?roll=0.995 fixes the free chest's roll (chestpop, tapped three times
// with CLICK): 0.995 is the 250-coin prize, 0.6 is 50 coins.
if (params.get('roll') !== null) {
  const roll = Number(params.get('roll'));
  Math.random = () => roll;
}
const boxFlow = (stage: any, progress?: number) => (
  <>
    <StoreScreen wallet={{ coins: coinsForLook, owned: ownedForLook }} onPreview={no} onPreviewArena={no as any} onPreviewItem={no} />
    {chrome('store')}
    <MysteryBoxFlow
      boxId={boxForLook}
      coins={coinsForLook}
      owned={ownedForLook}
      onOpened={no}
      onUse={no}
      onClose={no}
      startAt={{ stage, prize: prizeForLook, progress }}
    />
  </>
);
const frames: Record<string, React.ReactNode> = {
  home: (
    <>
      {/* ?bg=<file url> puts a picture of the board behind, standing in
          for the live canvas the game has there. */}
      {params.get('bg') && (
        <Image source={{ uri: params.get('bg')! }} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} />
      )}
      <HomeMenu
        top={100}
        bottom={84}
        mode={(params.get('mode') as any) ?? 'classic'}
        difficulty={'hard'}
        onMode={no}
        onDifficulty={no}
        hint="The hill AND a pond that swallows dice whole."
        stakes="Win +55–85, lose 20–40 trophies"
        onStart={no}
        onTwoPlayer={no}
        next={{ tier: next, name: tierLabel(next, 23).name, at: next.at, trophies: 23 }}
        tester={null}
      />
      {chrome('play')}
    </>
  ),
  store: (
    <>
      <StoreScreen
        wallet={{ coins: coinsForLook, owned: ownedForLook }}
        onPreview={no}
        onPreviewArena={no as any}
        onPreviewItem={no}
      />
      {chrome('store')}
    </>
  ),
  inventory: (
    <>
      <InventoryScreen trophies={900} arenaId={'castle' as any} skinId="ivory" onPreview={no} />
      {chrome('inventory')}
    </>
  ),
  // The Mystery Box flow: its sheet, the odds, the box opening (held at
  // ?p=0..1 of BOX_OPEN_MS: 0.2 is mid-shake, 0.66 the pop, 0.9 clearing),
  // the strip at three places along its slide (?p=0..1 for any other),
  // and what was won.
  boxsheet: boxFlow('sheet'),
  boxodds: boxFlow('odds'),
  boxopen: boxFlow('opening', Number(params.get('p') ?? 0.66)),
  reelfast: boxFlow('reel', Number(params.get('p') ?? 0.3)),
  reelslow: boxFlow('reel', Number(params.get('p') ?? 0.93)),
  reelland: boxFlow('reel', 1),
  boxresult: boxFlow('result'),
  cups: (
    <>
      <TournamentScreen
        tournaments={withRotation([...TOURNAMENTS], Date.now())}
        states={{}}
        today={todayStamp(new Date(Date.now()))}
        onPlay={no}
        season={{ season: 'season-1', xp: 1460, paid: 7 } as any}
        quest={undefined}
        onChooseQuest={no}
        gold={false}
        onGetGold={no}
        onPreview={no}
      />
      {chrome('cups')}
    </>
  ),
  records: (
    <>
      <LeaderboardScreen
        trophies={330}
        wins={{ easy: 20, medium: 14, hard: 8 }}
        modeWins={{ classic: 18, ultimate: 9, skirmish: 8, colorwar: 7 }}
        played={{ easy: 31, medium: 24, hard: 19 }}
        modePlayed={{ classic: 30, ultimate: 17, skirmish: 15, colorwar: 12 }}
        onPreview={no}
      />
      <BottomNav active={'leaderboard' as any} onSelect={no} />
    </>
  ),
  news: (
    <Popup title="News" onClose={no}>
      <NewsScreen />
    </Popup>
  ),
  reward: (
    <RewardPopup
      reward={{ picture: { kind: 'coins' }, name: 'Season level 3!', kicker: 'SEASON PASS', note: '30 coins.' } as any}
      onClose={no}
    />
  ),
  battlemenu: (
    <BattleMenu
      title="Paused"
      note={null}
      audio={{ music: 0.6, effects: 0.8, announcer: 0.8 } as any}
      onAudio={no}
      onResume={no}
      onHowTo={no}
      leave={{ ask: 'Leave the battle?', warn: 'Leaving counts as a loss.', yes: 'Leave', no: 'Stay' } as any}
      onLeave={no}
      where="Color Rush, Hard"
      readClock={() => 91000}
    />
  ),
  tutorial: (
    <Popup title="How to play" onClose={no}>
      <TutorialScreen onDone={no} {...({} as any)} />
    </Popup>
  ),
  boot: <BootSplash />,
  confirm: (
    <Confirm
      title="Enter the cup?"
      body="It costs 50 coins to enter, and a loss ends the run."
      confirmLabel="Yes, enter"
      onConfirm={no}
      onCancel={no}
    />
  ),
  previewbar: (
    <>
      {params.get('bg') && (
        <Image source={{ uri: params.get('bg')! }} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} />
      )}
      {/* ?event=<words> draws a holiday dice's dead button with those words (holidays.ts, holidayHow). */}
      <ItemPreviewBar name="Zebra" note="Black and white stripes." action={(params.get('event') ? { kind: 'event', label: params.get('event') } : { kind: 'buy', price: 250 }) as any} onAct={no} onClose={no} />
    </>
  ),
  banner: (
    <>
      <ChallengeBanner
        challenge={{ id: 'x', from: { name: 'Marc', code: 'ABCD' }, mode: 'classic', difficulty: 'hard' } as any}
        secondsLeft={41}
        onAccept={no}
        onDecline={no}
      />
      <View style={{ position: 'absolute', top: 300, left: 40 }}>
        <BattleClock read={() => 91000} />
      </View>
      <View style={{ position: 'absolute', top: 360, left: 40 }}>
        <BattleClock read={() => 8000} />
      </View>
    </>
  ),
  matching: (
    <>
      {params.get('bg') && (
        <Image source={{ uri: params.get('bg')! }} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} />
      )}
      <MatchmakingOverlay
        opponent={{ name: 'Lilly', short: 'LILLY' }}
        trophies={23}
        me={null}
        mode={'classic' as any}
        difficulty={'hard' as any}
        stats={{} as any}
        botOnly={'practice'}
        showReason={false}
        onDone={no}
        onPlayer={no}
        onCancel={no}
      />
    </>
  ),
  friends: (
    <FriendsScreen
      me={{ playerId: 'p1', name: 'David', friendCode: 'ABCD1234', verified: false } as any}
      stats={{ trophies: 23, wins: 4 } as any}
      onClose={no}
      challenges={{ incoming: [], outgoing: null, battle: null } as any}
      onChallenge={async () => null}
      onAnswer={no}
    />
  ),
  // The screen after a battle: the same words on the same wash, over a
  // picture of the board. The real one is inside DiceDemoScreen.
  result: (
    <>
      {params.get('bg') && (
        <Image source={{ uri: params.get('bg')! }} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} />
      )}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: GLASS, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}>
        <Text style={{ color: '#fff', fontSize: 38, fontWeight: '900', textTransform: 'uppercase', textShadowColor: THEME.groundDeep, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 1 }}>Victory!</Text>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 10 }}>+62 trophies → 85</Text>
        <Text style={{ color: '#fff', fontSize: 13.5, fontWeight: '700', marginTop: 4 }}>+48 coins → 323</Text>
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center', marginTop: 14, lineHeight: 23 }}>Color Rush victory!{'\n'}You 6 — Lilly 4.</Text>
        <View style={{ alignSelf: 'stretch', marginTop: 14 }}>
          <DifficultyPicker difficulty={'hard' as any} onDifficulty={no} hint="The hill AND a pond that swallows dice whole." stakes="Win +55–85, lose 20–40 trophies" />
        </View>
      </View>
    </>
  ),
  // The free chest: its own screen, and the Shop card ready and waiting.
  chestpop: <DailyChestPopup onOpened={no} onClose={no} />,
  chestcards: (
    <View style={{ padding: 16, paddingTop: 60, gap: 10 }}>
      <DailyChestCard hidden={false} onOpen={no} />
      <ChestWaiting />
    </View>
  ),
  crash: <CrashScreen error={new Error('Something went wrong in the test harness')} />,
};

const names = only ? only.split(',') : Object.keys(frames);
createRoot(host).render(
  <View style={{ width: W, height: H, position: 'relative', overflow: 'hidden', backgroundColor: THEME.ground }}>
    {frames[names[0]]}
  </View>,
);
setTimeout(() => {
  (window as any).__ready = true;
}, 2500);
