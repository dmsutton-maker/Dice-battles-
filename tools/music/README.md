# The game's own music

Everything the game plays as music was composed and synthesised here, note
by note, by Paper Ship Studio for Dice Battles. There are no samples and no
third-party sounds anywhere in it: every oscillator, drum, pluck and reverb is
code in `synth.py`, and every note is written in `tracks.py`. The rendered
files in `assets/sounds/` are the output of these scripts and nothing else, so
the soundtrack is reproducible from this folder and its authorship is on
record.

Marc, 5 Nov 2026: "Music should be fast paced and energetic and exciting and
owned completely by us so it needs to be original."

## What is in the game

| Script name | In the game | What it is |
| --- | --- | --- |
| `A` | `music-pixel.m4a`, `music-pixel-hot.m4a`, `fanfare-pixel.m4a` | Pixel Rush — chiptune, 160 BPM, 100 bars, 2:30 |
| `B` | `music-brass.m4a`, `music-brass-hot.m4a`, `fanfare-brass.m4a` | Brass Chase — funk, 134.4 BPM, 84 bars, 2:30 |
| `D` | `music-neon.m4a`, `music-neon-hot.m4a`, `fanfare-neon.m4a` | Neon Sprint — synth-pop, 150.4 BPM, 94 bars, 2:30 |
| `L` | `music-lobby.m4a` | Pixel Rush slowed for the menus, 104 BPM, 64.6 s loop |
| `A-sting` | `startup.m4a` | The title-card sting |
| `purchase.py` | `purchase.m4a` | The purchase sound: a coin ding-ding, a glittering run up D major, a bell shimmer (1.6 s) |
| `cheer.py` | `cheer.m4a` | The rescue cheer: synthesised applause, a rising whistle and a short ta-da (1.7 s) |
| `openings.py` | `chest-open.m4a`, `chest-big.m4a`, `box-open.m4a` | The Shop's openings (14 Dec 2026): the free chest's latch, lid and spill of coins (0.95 s); the same with a run up D major to a bell, for its biggest prize (1.18 s); a Mystery Box's four knocks, pop and sparkle (1.10 s) |
| `equip.py` | `equip.wav` | The equip bloop: two rounded bubble pops sliding up to D5 and A5 (0.42 s, mono 22.05 kHz WAV, so it plays the instant it is tapped) |

**The battle tracks are as long as a battle.** David, 8 Dec 2026: "Make
sure all the songs fit the game length". Until then they were loops of 42
to 51 seconds. Each is now one piece of exactly `BATTLE_SECONDS` (150,
the same as `BATTLE_TIME_MS` in `src/game/tuning.ts`; a test holds the
two together): an intro, the track's own sections, a quiet middle and an
ending. The game starts it with the battle clock and it does not loop
(`setBattleMusicClock` in `src/audio/sounds.ts`). Nothing was composed
for the longer form: `IN` and `DN` in a plan are the track's A section
with instruments taken out, and `OUT` is the end of its break plus one
last chord. The tempo is whatever makes a whole number of bars fill the
time, which moved Brass Chase from 132 to 134.4 and Neon Sprint from 150
to 150.4. The fanfares and stings keep the old tempos and were not
re-rendered. If the battle clock ever changes, change `BATTLE_SECONDS`,
make the plans add up again (`check_length` refuses otherwise) and render.

`C` is a fourth track that was written and not chosen; the script still
renders it so nothing is lost.

A `-hot` file is the SAME piece with more layers, sample-for-sample the same
length and timing as its plain file, so the game can switch between the two
at the same playback position without a seam (`src/audio/sounds.ts`,
`setMusicIntensity`). `tracks.py` renders it as the `intense` kind.

## The files

- `synth.py` — the instrument. Band-limited oscillators built from sine
  partials, a plucked string (Karplus-Strong), drums made from sines and
  noise, a Schroeder reverb, and a mixer that wraps the reverb tail around
  to the start so every loop joins with no click.
- `tracks.py` — the music itself: chord tables, the note sequences and the
  arrangement of every track, and the `loop`, `intense`, `fanfare` and
  `sting` renders of each. Writes 44.1 kHz stereo WAV.
- `master.sh` — EQ (rumble cut, softer top) and loudness, in place on the
  WAVs in `out/`: it measures the file and applies ONE gain for the whole
  of it, with a limiter for the peaks. Not ffmpeg's one-pass `loudnorm`,
  which rides the level as it goes and would pull an intro or a quiet
  middle up to match the rest.
- `oneshots.py` — the same EQ for the fanfares and stings, then trims the
  silent tail, adds a short fade and sets their level.
- `purchase.py` — the purchase sound, built from the same instrument
  (`python3 purchase.py`, writes `out/purchase.wav`).
- `cheer.py` — the rescue cheer, a crowd of synthesised claps with a
  whistle and a ta-da on top (`python3 cheer.py`, writes `out/cheer.wav`).
  It replaced a Creative Commons recording on 5 Nov 2026 so that nothing
  in the game needs crediting.
- `equip.py` — the bloop for putting on a die or a battlefield
  (`python3 equip.py`, writes `out/equip-44k.wav`; resample to mono
  22.05 kHz 16-bit for `assets/sounds/equip.wav`, the format the old one
  had, with `ffmpeg -i out/equip-44k.wav -ac 1 -ar 22050 -c:a pcm_s16le`).
- `openings.py` — the free chest and Mystery Box opening sounds, from
  the same instrument (`python3 openings.py`, writes `out/chest-open.wav`,
  `out/chest-big.wav` and `out/box-open.wav`, mono, already at their level;
  encode each with `ffmpeg -i out/NAME.wav -c:a aac -b:a 96k`). They are
  written against the times of the show they go with
  (`src/game/shopShow.ts`: the lid's four pictures, the box's four knocks
  and its pop), and a test holds the knocks together, so a change to
  either is a change to both.
- `analyse.py` — measures a rendered WAV: length, peak, tonal balance,
  loudness over time, how clean the loop seam is.

## Rendering it again

Needs only Python 3 with `numpy`, and `ffmpeg` on the path.

```sh
cd tools/music
python3 tracks.py out A B D L      # the three battle tracks and the lobby, as WAV
./master.sh -15.5 A B D                     # first argument: target LUFS
./master.sh -14.5 A-intense B-intense D-intense   # the built-up versions, a touch louder
./master.sh -18 L                  # the lobby sits quieter, under the menus
python3 oneshots.py                # the fanfares and stings
python3 analyse.py A A-intense L   # optional: check what came out
```

Then encode for the game as mono AAC, which is what the phone speaker hears
and what the download-size test expects. The six battle files are 48 kbps
(two and a half minutes each, twice over, is a lot of music); the lobby
loop is 64 kbps and the one-shots a little higher:

```sh
ffmpeg -i out/A.wav -ac 1 -c:a aac -b:a 48k ../../assets/sounds/music-pixel.m4a
ffmpeg -i out/A-intense.wav -ac 1 -c:a aac -b:a 48k ../../assets/sounds/music-pixel-hot.m4a
ffmpeg -i out/A-fanfare.wav -ac 1 -c:a aac -b:a 96k ../../assets/sounds/fanfare-pixel.m4a
```

and the same for `B` (brass) and `D` (neon); `L` (`music-lobby.m4a`, 64k) and
`A-sting` (`startup.m4a`). The synthesiser is seeded (`synth.py`, `rng`), so
a render is the same every time.

Retuning any of this is a release: the files ship with the JavaScript, so a
re-render goes out as an over-the-air update like any other change.
