"""Puts a rendered ad reel together: picture, music, dice sounds, announcer.

    python3 tools/trailer/compose_ad.py FRAMES OUT.mp4

FRAMES is the folder shoot.js wrote for an `ad-*` reel. The ads cut hard
between shots (no crossfades, no loop), so frame n of the folder is frame
n of the video. The sound is built here in numpy from the game's own
files:

- the music (the "hot" mix, which is the game's own last-prisoner music),
- the dice: a throw sound where the page logged a throw, a clack where it
  logged a die hitting the floor or another die (shoot.js keeps those
  cues in manifest.json),
- the announcer (Kenney, CC0) and the rescue cheer and fanfare on the win.

Everything is the studio's own or CC0 (assets/sounds/CREDITS.md), so the
ads need no credits. Encoded H.264 High, yuv420p, 30 fps, AAC 48 kHz
stereo: what every ad network takes.
"""
import json
import os
import subprocess
import sys

import numpy as np

FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SR = 48000

frames_dir, out = sys.argv[1], sys.argv[2]
man = json.load(open(os.path.join(frames_dir, 'manifest.json')))
fps = man['fps']
reel = man['reel']
n = sum(s['count'] for s in man['shots'])
secs = n / fps
start_of = {s['shot']: s['first'] / fps for s in man['shots']}


def load(rel):
    raw = subprocess.run([FFMPEG, '-v', 'error', '-i', os.path.join(ROOT, rel), '-f', 'f32le', '-ac', '1',
                          '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


mix = np.zeros(int(secs * SR) + SR, np.float32)


def put(sound, at, gain=1.0):
    i = int(at * SR)
    if i >= len(mix):
        return
    j = min(len(mix), i + len(sound))
    mix[i:j] += sound[: j - i] * gain


MUSIC = {'ad-universe': 'assets/sounds/music-neon-hot.m4a'}.get(reel, 'assets/sounds/music-brass-hot.m4a')
music = load(MUSIC)[: len(mix)]
fade = np.ones(len(music), np.float32)
tail = int(0.6 * SR)
end = int(secs * SR)
fade[max(0, end - tail):end] = np.linspace(1, 0, min(tail, end))
fade[end:] = 0
put(music * fade, 0, 0.42)

throws = [load(f'assets/sounds/throw{k}.wav') for k in (1, 2, 3)]
clacks = [load(f'assets/sounds/clack{k}.wav') for k in (1, 2, 3)]
voice = lambda name: load(f'assets/voice/{name}.m4a')
cheer = load('assets/sounds/cheer.m4a')
fanfare = load('assets/sounds/fanfare-brass.m4a')

last_hit = -1
for s in man['shots']:
    for k, (f, kind) in enumerate(s.get('events', [])):
        t = f / fps
        if kind == 'throw':
            put(throws[k % 3], t, 0.9)
        elif kind in ('hit', 'hit-big', 'clash'):
            if f - last_hit < 2:  # a storm of dice is a rattle, not a roar
                continue
            last_hit = f
            put(clacks[k % 3], t, 0.95 if kind != 'hit' else 0.55)
            if kind == 'clash':
                put(clacks[(k + 1) % 3], t + 0.02, 1.0)
        elif kind == 'win':
            put(cheer, t, 0.9)
            put(fanfare, t + 0.05, 0.7)
            put(voice('you_win'), t + 0.35, 1.1)
        elif kind == 'miss':
            put(voice('wrong'), t + 0.05, 0.9)

# The announcer, by shot and second.
CUES = {
    'ad-lastroll': [('a-miss', 0.1, 'hurry_up')],
    'ad-clutch': [('b-miss', 0.1, 'its_a_tie'), ('b-win', 0.1, 'hurry_up')],
    'ad-universe': [('u-space', 0.1, 'ready'), ('u-clash', 1.6, 'war_look_out'), ('u-finale', 0.3, 'war_go_go_go')],
}
for shot, at, name in CUES.get(reel, []):
    if shot in start_of:
        put(voice(name), start_of[shot] + at, 1.1)
if 'ad-end' in start_of:
    put(fanfare, start_of['ad-end'] + 0.05, 0.5)

# Soft limiter, so nothing clips however many dice land at once.
peak = np.max(np.abs(mix)) or 1
mix = np.tanh(mix / max(1.0, peak * 0.7) * 1.2) * 0.9
wav = os.path.join(frames_dir, 'mix.f32')
mix[: int(secs * SR)].astype(np.float32).tofile(wav)

cmd = [FFMPEG, '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', os.path.join(frames_dir, 'f%05d.png'),
       '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', wav,
       '-map', '0:v', '-map', '1:a',
       '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
       '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1', '-preset', 'slow', '-crf', '19',
       '-maxrate', '10M', '-bufsize', '20M', '-pix_fmt', 'yuv420p', '-r', str(fps),
       '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
       '-c:a', 'aac', '-b:a', '192k', '-ar', str(SR), '-ac', '2', '-t', f'{secs:.3f}',
       '-movflags', '+faststart', out]
subprocess.run(cmd, check=True)
print(f'{out}: {secs:.2f} s, {n} frames', file=sys.stderr)
