"""The Shop's opening sounds: the free chest, its jackpot, and a Mystery Box.

David, 14 Dec 2026: "The free chest should have an animation and sound
effect ... The mystery boxes ... should have an opening animation."

Built from the same instrument as the purchase sound (synth.py), with no
samples. Each is written against the clock of the show it goes with
(src/game/shopShow.ts), so if those times move, move these:

  chest-open     the third tap: the latch gives, the lid swings up
                 (0 to 0.22 s), coins spill out. 0.95 s.
  chest-big  the same latch and lid, a thicker spill of coins and a
                 run up D major to a bell on top. 1.18 s.
  box-open       four knocks from inside while the box shakes (0 to
                 0.56 s), the lid pops (0.56 s), a short sparkle. 1.10 s.

  python3 openings.py        writes out/chest-open.wav, out/chest-big.wav
                             and out/box-open.wav (44.1 kHz mono)

then, for the game (mono AAC like the purchase sound):

  for n in chest-open chest-big box-open; do
    ffmpeg -y -i out/$n.wav -c:a aac -b:a 96k ../../assets/sounds/$n.m4a
  done
"""
import os
import wave
import numpy as np
import synth as S
from synth import SR, hz, Mix


def blip(m, dur, shape='square', gain=0.3, decay=6.0):
    """A chip note, as in purchase.py."""
    n = int((dur + 0.02) * SR)
    t = np.arange(n) / SR
    env = np.minimum(1, t / 0.002) * np.exp(-t * decay)
    env[int(dur * SR):] *= np.linspace(1, 0, n - int(dur * SR))
    return S.additive(hz(m), n, shape) * env * gain


def bell(m, dur, gain=0.18):
    """A soft bell, as in purchase.py."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * hz(m) * t) + 0.5 * np.sin(2 * np.pi * hz(m) * 2.76 * t) * np.exp(-t * 3)
         + 0.25 * np.sin(2 * np.pi * hz(m) * 5.4 * t) * np.exp(-t * 6))
    return x * np.exp(-t * 3.2) * np.minimum(1, t / 0.003) * gain


def knock(f, gain, dur=0.16):
    """Something bumping the inside of a wooden box: a short, round thump
    with enough above 300 Hz to be heard on a phone's speaker."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    # The pitch drops as it lands, like a tom.
    fr = f * (1 + 0.7 * np.exp(-t / 0.012))
    ph = 2 * np.pi * np.cumsum(fr) / SR
    body = np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.2 * np.sin(3.1 * ph)
    env = np.minimum(1, t / 0.002) * np.exp(-t * 30)
    # The tap of the knock itself: a few milliseconds of soft noise.
    tick = S.lp(S.noise(n), 6) * np.exp(-t * 260) * 0.5
    x = (body * env + tick)
    k = int(0.03 * SR)
    x[-k:] *= np.linspace(1, 0, k) ** 2
    return x * gain


def bloop(f_end, dur, gain, start_ratio=0.45, rise=0.018, decay=16.0):
    """A rounded bubble pop sliding up to f_end, as in equip.py."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f_end * (start_ratio + (1 - start_ratio) * (1 - np.exp(-t / rise)))
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    env = np.minimum(1, t / 0.003) * np.exp(-t * decay)
    k = int(0.04 * SR)
    env[-k:] *= np.linspace(1, 0, k) ** 2
    return tone * env * gain


def coin(mix, at, pan, gain=1.0, high=100):
    """One coin: the two-note ting of the purchase sound, smaller."""
    mix.place(blip(high - 5, 0.05, gain=0.2 * gain, decay=8), at, pan, 'coin')
    mix.place(blip(high, 0.22, gain=0.2 * gain, decay=11), at + 0.045, pan, 'coin')


def finish(name, x, target, limit=-2.0):
    """Set the level the way oneshots.py does: one gain to a mean level,
    and a soft limit for the peaks. The two channels are added together
    here and written as ONE, because the game's file is mono and the level
    has to be the level of what is heard. Prints what came out."""
    mono = x.mean(0)
    rms = 20 * np.log10(np.sqrt(np.mean(mono ** 2)))
    mono = mono * 10 ** ((target - rms) / 20)
    lim = 10 ** (limit / 20)
    if np.abs(mono).max() > lim:
        mono = lim * np.tanh(mono / lim)
    pcm = (np.clip(mono, -1, 1) * 32767).astype('<i2')
    with wave.open(f'out/{name}.wav', 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    r2 = 20 * np.log10(np.sqrt(np.mean(mono ** 2)))
    p2 = 20 * np.log10(np.abs(mono).max())
    print(f'{name}: {len(mono) / SR:.2f} s, RMS {r2:.1f} dB, peak {p2:.1f} dBFS')


def latch_and_lid(mix):
    """The start of both chest sounds: the latch gives with a clunk, and
    the lid swings up over the 0.22 s its four pictures take."""
    mix.place(knock(330, 0.55, 0.14), 0.0, 0.0, 'wood')
    mix.place(blip(81, 0.03, 'pulse0.125', 0.07, decay=30), 0.0, 0.0, 'wood')
    mix.place(bloop(620, 0.26, 0.4, start_ratio=0.35, rise=0.07, decay=9), 0.03, 0.0, 'wood')


os.makedirs('out', exist_ok=True)

# ---------------------------------------------------------------- chest-open
mix = Mix(0.6, tail=0.35)
latch_and_lid(mix)
# Coins: seven of them, closer together at first, left and right.
for j, (at, high) in enumerate([(0.20, 100), (0.27, 95), (0.33, 102), (0.40, 98), (0.48, 100), (0.57, 93), (0.67, 98)]):
    coin(mix, at, -0.45 if j % 2 else 0.45, gain=1.0 - j * 0.07, high=high)
# A low D under the first coin, so the opening lands.
mix.place(blip(62, 0.2, 'tri', 0.22, decay=9), 0.2, 0.0, 'bell')
mix.place(bell(98, 0.6, 0.1), 0.22, 0.2, 'bell')
x = mix.render({'wood': (1.0, 0.1), 'coin': (1.0, 0.18), 'bell': (1.0, 0.3)}, loop=False)
# The latch is a sharp knock and AAC overshoots it by about 3 dB, so the
# peaks are held lower here than the file should end up.
finish('chest-open', S.master(x, drive=1.05), -15.8, limit=-5.0)

# ------------------------------------------------------------- chest-big
mix = Mix(0.82, tail=0.36)
latch_and_lid(mix)
# A thicker spill of coins ...
for j, (at, high) in enumerate([(0.20, 100), (0.25, 95), (0.30, 102), (0.35, 98), (0.41, 100), (0.47, 105), (0.53, 98),
                                (0.60, 102), (0.67, 100), (0.75, 105)]):
    coin(mix, at, -0.5 if j % 2 else 0.5, gain=0.8 - j * 0.03, high=high)
# ... under a run up D major, landing on a bell on the top D with its fifth.
for j, m in enumerate([74, 78, 81, 86, 90, 93]):
    mix.place(blip(m, 0.1, 'pulse0.25', 0.2, decay=10), 0.2 + j * 0.075, -0.3 if j % 2 else 0.3, 'run')
mix.place(bell(98, 0.5, 0.26), 0.66, 0.25, 'bell')
mix.place(bell(105, 0.45, 0.13), 0.68, -0.25, 'bell')
mix.place(blip(62, 0.24, 'tri', 0.26, decay=8), 0.2, 0.0, 'bell')
mix.place(blip(74, 0.3, 'tri', 0.24, decay=7), 0.66, 0.0, 'bell')
x = mix.render({'wood': (1.0, 0.1), 'coin': (1.0, 0.18), 'run': (1.0, 0.22), 'bell': (1.0, 0.3)}, loop=False)
finish('chest-big', S.master(x, drive=1.05), -15.0, limit=-4.0)

# ------------------------------------------------------------------ box-open
mix = Mix(0.75, tail=0.35)
# Four knocks from inside, each a little harder and higher: the shake.
for at, f, g in [(0.00, 300, 0.55), (0.14, 320, 0.68), (0.28, 345, 0.82), (0.41, 375, 1.0)]:
    mix.place(knock(f, g), at, 0.0, 'wood')
# The lid pops ...
mix.place(bloop(760, 0.22, 0.85, start_ratio=0.4), 0.555, 0.0, 'pop')
mix.place(blip(62, 0.16, 'tri', 0.22, decay=10), 0.56, 0.0, 'pop')
# ... and light comes out: four bells up the D major chord.
for j, m in enumerate([86, 90, 93, 98]):
    mix.place(bell(m, 0.42, 0.15), 0.60 + j * 0.05, -0.4 if j % 2 else 0.4, 'bell')
x = mix.render({'wood': (1.0, 0.08), 'pop': (1.0, 0.15), 'bell': (1.0, 0.3)}, loop=False)
finish('box-open', S.master(x, drive=1.05), -16.2)
