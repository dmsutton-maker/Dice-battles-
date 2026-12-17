// A browser has nothing to buzz. The free chest (src/demo/DailyChest.tsx)
// taps the phone when it is shaken, and the real module will not load
// outside an Expo app, so the preview is handed this instead.
const done = () => Promise.resolve();
module.exports = {
  impactAsync: done,
  notificationAsync: done,
  selectionAsync: done,
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy', Soft: 'soft', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
};
