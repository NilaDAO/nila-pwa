// Which app and which screen open at start (28 Oct): the one place that decides, as plain functions of what is known,
// so the rules can be tested without the app (nila-integrations tests/demo/start.test.mjs). StellarGate and Shell
// only read what they need and render the answer. No imports, no React: keep it that way (the test loads this file
// on its own).

/**
 * Which app opens (StellarGate). chain: the Init record's chain ('stellar', '137' or none); signer: whether the
 * signer is ready; leader: true / false, or undefined while not known yet (shell/leader.js).
 * → 'app' (the Stellar app, Shell) | 'holding' (waits for the signer, or for the leader flag: a leader never opens
 *   the member app first) | 'move' (a member still on Polygon waits for the union to move her wallet).
 * 1 Dec (executive decision): the old Polygon app is gone; a leader still on Polygon opens the Stellar app.
 */
export function appToOpen({ chain, signer, leader }) {
  if (!signer || leader === undefined) return 'holding';
  if (chain === 'stellar' || leader) return 'app';
  return 'move';
}

/**
 * Which screen opens inside the Stellar app (Shell).
 *  titles: { loading, count } of land titles (Polygon or Stellar); onboarded: the start steps (R9, R10) are done on
 *  this phone; demoNew: a demo number just made a new wallet; privyNew: Privy made the user at this login;
 *  tab / arg: from the hash (#/<tab>/<arg>); leader: the leader app.
 * → 'titleWait' (titles still loading) | 'start' (R9 union, R10 updates)
 *   | 'tab' (the app with its tab bar; a leader's own field points are a screen inside it).
 * Rule (LOAN_RULES "Start after the code and land titles", 28 Oct): after the code, R9 and R10 once, then the app.
 * #/crop/register is a leader's own title only (4 Nov, G15; the leader maps every title, 3 Nov): a member there gets
 * the tab, i.e. her crop plan, never the field-point steps R5–R8.
 */
export function screenToOpen({ titles, onboarded, demoNew, privyNew, tab, arg, leader }) {
  // Rows 25–26 (24 Nov): one chain's read failed: the app opens (an unknown count never picks registration; each screen
  // says what did not load). Only both failed, or still loading, waits here.
  if (titles.loading && !(titles.failed?.length === 1 && !titles.pendingOther)) return 'titleWait';
  if (!onboarded && (demoNew || (titles.count === 0 && privyNew === true))) return 'start';
  return 'tab';
}

/** The tab when the hash names none: the Crop plan without a land title (it holds Mint a new land title), else Assets. */
export function firstTab({ titles }) {
  return !titles.loading && titles.count === 0 ? 'crop' : 'assets';
}
