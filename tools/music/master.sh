#!/bin/bash
# EQ (rumble cut, softer top), then loudness: master.sh LUFS name...
#
# The level is ONE gain for the whole file, worked out from its measured
# loudness, with a limiter to catch the peaks. It used to be ffmpeg's
# one-pass `loudnorm`, which rides the level up and down as it goes: fine
# for a loop that is equally loud all the way round, wrong for a piece
# with an intro and a quiet middle, which it would pull up to match.
cd "$(dirname "$0")"
I=$1; shift
EQ="highpass=f=32,lowshelf=f=70:g=-3,highshelf=f=8500:g=-7,lowpass=f=15000"
for k in "$@"; do
  L=$(ffmpeg -hide_banner -nostats -i out/$k.wav -af "$EQ,ebur128" -f null - 2>&1 | awk '/^ *I:/{v=$2} END{print v}')
  G=$(awk -v t="$I" -v l="$L" 'BEGIN{printf "%.2f", t-l}')
  ffmpeg -v error -y -i out/$k.wav -af "$EQ,volume=${G}dB,alimiter=limit=0.891:level=disabled" -ar 44100 out/$k-m.wav && mv out/$k-m.wav out/$k.wav
  echo "$k: was $L LUFS, gain $G dB"
done
