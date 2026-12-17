// The appearance kept on this device (inside/appearance.ts, APPEARANCE_AT), set on the page before
// its first paint, so a kept Night or Paper never shows the other mode first. A plain script the
// page's head waits on: the policy runs no inline script. screens/mode.ts keeps it after.
try {
  var kept = localStorage.getItem('forest-app/appearance')
  if (kept === 'night' || kept === 'paper') document.documentElement.dataset.mode = kept
} catch (e) {
  // Storage that can't be read: the device's own mode.
}
