// The header's back (12 Dec, executive decision): to the screen the leader came from, for screens opened from more
// than one place (Add a member, Settings, History, Tasks, a border job, G2). The app's own hash moves are kept as a
// stack; with nothing before this screen (a link opened directly, a reload) it goes to the screen's fixed fallback.
const stack = [window.location.hash];
window.addEventListener('hashchange', () => {
  const h = window.location.hash;
  if (stack.length > 1 && stack[stack.length - 2] === h) stack.pop();   // a back (ours or the phone's)
  else if (stack[stack.length - 1] !== h) stack.push(h);
});
export function goBack(fallback) {
  if (stack.length > 1) window.history.back();
  else window.location.hash = `#/${fallback}`;
}
