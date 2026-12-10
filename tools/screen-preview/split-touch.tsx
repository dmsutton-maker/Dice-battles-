import React, { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { PanResponder, View, GestureResponderEvent } from 'react-native';
import { createSplitTouches, zoneAt } from '../../src/game/splitTouch';

// A stand-in for the split screen's touch structure, without the 3D
// boards: `?mode=old` is one handler per half (what shipped), anything
// else is the one handler over both halves. Throws are logged.
const log: string[] = [];
(window as any).__throws = log;
const H = 800;

function OldZone({ name }: { name: string }) {
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: () => log.push(name),
    }),
  ).current;
  return <View style={{ flex: 1 }}><View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} {...pan.panHandlers} /></View>;
}

function Old() {
  return <View style={{ width: 400, height: H }}><OldZone name="top" /><OldZone name="bottom" /></View>;
}

function New() {
  const touches = useRef(createSplitTouches()).current;
  const at = (e: GestureResponderEvent) => ({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, t: e.nativeEvent.timestamp });
  const start = (e: GestureResponderEvent) => touches.start(e.nativeEvent.identifier, at(e), zoneAt(e.nativeEvent.pageY, 0, H));
  const end = (e: GestureResponderEvent) => { const d = touches.end(e.nativeEvent.identifier, at(e)); if (d) log.push(d.zone === 0 ? 'top' : 'bottom'); };
  return (
    <View style={{ width: 400, height: H }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={start} onResponderStart={start}
      onResponderMove={(e) => touches.move(e.nativeEvent.identifier, at(e))}
      onResponderEnd={end} onResponderRelease={end}
      onResponderTerminate={() => touches.clear()}>
      <View style={{ flex: 1 }}><View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /></View>
      <View style={{ flex: 1 }}><View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /></View>
    </View>
  );
}
document.body.style.margin = '0';
const host = document.createElement('div');
document.body.appendChild(host);
createRoot(host).render(new URLSearchParams(location.search).get('mode') === 'old' ? <Old /> : <New />);
(window as any).__ready = true;
