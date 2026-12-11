import React, { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { PanResponder, View, GestureResponderEvent } from 'react-native';
import { changedTouchesOf, createSplitTouches, sampleOf, zoneAt } from '../../src/game/splitTouch';

/*
  A stand-in for the split screen's touch structure, without the 3D
  boards, to drive with simulated fingers (split-touch-run.js).

    ?mode=old      one handler per half: what shipped before v1.189.0
    ?mode=v189     v1.189.0 AS A PHONE RAN IT: one handler on the screen,
                   and under the finger the 3D canvas's own touch layer,
                   which claims every touch at the capture phase. (In the
                   source there was a plain view over the canvas, but a
                   phone leaves a view with no props out.)
    (default)      v1.191.0: a real view over the canvas, the canvas's
                   layer switched off, every finger of an event followed

  Throws are logged to window.__throws. A browser cannot show a phone
  folding two fingers into one event; tests/polish.test.ts holds that.
*/
const log: string[] = [];
(window as any).__throws = log;
const H = 800;
const fill = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

function OldZone({ name }: { name: string }) {
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: () => log.push(name),
    }),
  ).current;
  return <View style={{ flex: 1 }}><View style={fill} {...pan.panHandlers} /></View>;
}

function Old() {
  return <View style={{ width: 400, height: H }}><OldZone name="top" /><OldZone name="bottom" /></View>;
}

/** The 3D canvas's own touch layer, as @react-three/fiber/native makes it. */
function CanvasLayer({ off }: { off: boolean }) {
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => true,
      onStartShouldSetPanResponderCapture: () => true,
    }),
  ).current;
  return <View style={fill} pointerEvents={off ? 'none' : 'auto'} {...pan.panHandlers} />;
}

function Screen({ fixed }: { fixed: boolean }) {
  const touches = useRef(createSplitTouches()).current;
  const start = (e: GestureResponderEvent) => {
    for (const t of changedTouchesOf(e.nativeEvent)) touches.start(t.identifier, sampleOf(t), zoneAt(t.pageY, 0, H));
  };
  const move = (e: GestureResponderEvent) => {
    for (const t of changedTouchesOf(e.nativeEvent)) touches.move(t.identifier, sampleOf(t));
  };
  const end = (e: GestureResponderEvent) => {
    for (const t of changedTouchesOf(e.nativeEvent)) {
      const d = touches.end(t.identifier, sampleOf(t));
      if (d) log.push(d.zone === 0 ? 'top' : 'bottom');
    }
  };
  const zone = (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}><CanvasLayer off={fixed} /></View>
      {fixed && <View style={fill} />}
    </View>
  );
  return (
    <View style={{ width: 400, height: H }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={start} onResponderStart={start}
      onResponderMove={move}
      onResponderEnd={end} onResponderRelease={end}
      onResponderTerminate={() => touches.clear()}>
      {zone}
      {zone}
    </View>
  );
}
document.body.style.margin = '0';
const host = document.createElement('div');
document.body.appendChild(host);
const mode = new URLSearchParams(location.search).get('mode');
createRoot(host).render(mode === 'old' ? <Old /> : <Screen fixed={mode !== 'v189'} />);
(window as any).__ready = true;
