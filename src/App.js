// App.js – Root component implementing startup flow for React (CRA) PWA
// --------------------------------------------------------------
// Flow order (do not change):
// 1. Version check  -> unregister SW  -> optional hard‑reset DB  -> reload
// 2. Detect mobile
// 3. Ensure PWA is installed (standalone mode)
// 4. Local data: no address on this phone => registration; else the app (StellarGate)
// --------------------------------------------------------------
// 1 Dec (executive decision): the old Polygon app is gone. Every start opens the Stellar app (StellarGate → Shell);
// the Polygon wallet, grant, land and union-fund reads it needed at start are gone with it.

import { useEffect, useState, useCallback } from 'react';
import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import * as Boot from './register/Boot';
import { readAllItems, setDBitem, deleteAllItems } from './utils/db';
import { getUserAttributes } from './utils/cognito_helpers.js';
import { chainFromCognito } from './wallet/chainAttr';
import { isPhoneKeyPhone } from './wallet/phoneKey';
import { useDataContext } from './utils/NavigationContext.js';

const StellarGate = lazy(() => import('./move/StellarGate'));
// The registration start R1–R4 (src/register/Start.jsx); recover asks only what is missing (R9 / R13 / R10).
const Start = lazy(() => import('./register/Start'));
const RecoverSteps = lazy(() => import('./register/RecoverSteps'));
const AfterCode = lazy(() => import('./register/AfterCode'));

const { NotMobile, InstallApp, NotFoundPage, MoveToStandalone, MismatchDevice } = Boot;

function App({ installAvailable }) {
  // 'loading' | 'install' | 'register' | 'ready' | 'notMobile' | 'featurePhone' | 'moveToStandalone' | 'mismatchdevice'
  const { setDb, keyMalformed } = useDataContext();
  const [bootStage, setBootStage] = useState('loading');
  const [fromRegister, setFromRegister] = useState(false); // R3 done: load on the R ground
  const [codeDone, setCodeDone] = useState(false);         // R3 done: Privy decides R5 or R9
  const [recovered, setRecovered] = useState(null);        // her Polygon address after a recover
  const [hasRelatedApp, setHasRelatedApp] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [installCheckDone, setInstallCheckDone] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  // Detect install state and set PWA listener (for user that are on web but have app installed)
  const isInstalled = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; // last is for safari
  const isIOSCapable = (() => {
    const ua = navigator.userAgent.toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua);
    const isSafari = /^((?!chrome|android).)*safari/.test(ua);
    return isIOS && isSafari;
  })();

  // edge swipe to root, instead of close app.
  useEffect(() => {
    // push initial state so first back doesn't instantly exit
    if (window.history.state?.nilaRoot !== true) {
      window.history.replaceState({ nilaRoot: true }, '');
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if ('getInstalledRelatedApps' in navigator) {
        try {
          const apps = await navigator.getInstalledRelatedApps();
          // If your manifest has "id", Chrome returns a record with platform 'webapp'
          // We accept any related app as “installed Nila”
          if (mounted && Array.isArray(apps) && apps.length > 0) {
            setHasRelatedApp(true);
          }
        } catch (_) {}
      }
    })();
    return () => { mounted = false; };
  }, []);

  // 🔒 Wait window: decide "canInstall" first, then let bootstrap run
  useEffect(() => {
    const bus = window.__nilaInstall;
    const update = (v) => setCanInstall(!!v || isIOSCapable || !!installAvailable);
    update(bus?.evt);
    bus?.listeners?.add(update);
    // settle after a short grace if no BIP fires
    const t = setTimeout(() => setInstallCheckDone(true), 500);
    return () => { bus?.listeners?.delete(update); clearTimeout(t); };
  }, [installAvailable, isIOSCapable]);

  useEffect(() => {
    if (isInstalled) setInstallCheckDone(true);               // already PWA
    if (isIOSCapable || installAvailable || canInstall) setInstallCheckDone(true);
  }, [isInstalled, isIOSCapable, installAvailable, canInstall]);

  // 17 Dec (executive decision): browsing on the web is less easy: the choice lasts until the tab closes (no longer
  // remembered), except on the demos, which run in a browser tab.
  const allowWeb = sessionStorage.getItem('allowWeb') === '1'
    || ((process.env.REACT_APP_COGNITO_DEMO === '1' || process.env.REACT_APP_DEMO_STATIC === '1') && localStorage.getItem('allowWeb') === '1');

  // new version check through SW
  useEffect(() => {
    navigator.serviceWorker.addEventListener('message', ({ data }) => {
      if (data?.type === 'APP_UPDATED') {
        if (data.forceLogout) {
          deleteAllItems();
          document.cookie.split(';').forEach(c => {
            document.cookie = c.split('=')[0].trim() +
              '=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/';
          });
        }
        // store the new version so you never check again
        localStorage.setItem('app_version', data.version);
        window.location.reload(true);
      }
    });
  }, []);

  // ------------- core initializer --------------
  const bootstrap = useCallback(async () => {
    // A keypad (feature) phone or a window that small (KaiOS is 240×320): the app is Nila lite there (P8), so only a
    // link to /lite, as the desktop gets its QR screen (26 Oct).
    if (/KAIOS/i.test(navigator.userAgent) || (window.innerWidth <= 320 && window.innerHeight <= 400)) {
      setBootStage('featurePhone');
      return;
    }
    // check if we can load the wallet or set mismatchdevice
    if (keyMalformed) {
      setBootStage('mismatchdevice');
      return;
    }
    // ⛔ don’t progress yet
    if (!installCheckDone && !isInstalled) {
      setBootStage('loading');
      return;
    }
    // 2️⃣  MOBILE DETECTION ----------------------------------------------
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    if (!isMobile) {
      setBootStage('notMobile');
      return;
    }
    // 3️⃣  INSTALLATION ENFORCEMENT (capability-aware) -------------------
    if (!isInstalled && !allowWeb) {
      // Prefer moving to the already installed app if we detect a related one on this device,
      // OR if this browser once set the appinstalled flag.
      if (hasRelatedApp || localStorage.getItem('appinstalled') === 'yes') {
        setBootStage('moveToStandalone');
        return;
      }
      // Otherwise, if installing is possible here, show the install screen.
      if (canInstall) {
        setBootStage('install');
        return;
      }
      // 17 Dec: not installable here (an in-app browser such as WhatsApp's): the install screen too, which says to
      // open the link in Chrome (no longer straight on to the web).
      setBootStage('install');
      return;
    }
    // 4️⃣  LOCAL DATA ------------------------------------------------------
    const initDb = await readAllItems('Init');
    const farmDb = await readAllItems('FarmData');
    const merged = { ...farmDb, ...initDb };
    // Plan 053: a phone-key member has no Cognito login and no Polygon wallet: the Stellar app, her account from the key.
    const phoneKey = isPhoneKeyPhone();
    if (phoneKey) merged.chain = 'stellar';
    // No chain on this phone yet (an older login): read it from Cognito once, as the address before.
    if (!merged.chain && merged.address && navigator.onLine) {
      try {
        const attributes = await getUserAttributes(merged.token);
        const chain = chainFromCognito(attributes.UserAttributes.find((a) => a.Name === 'custom:chain')?.Value);
        if (chain) { merged.chain = chain; await setDBitem('chain', chain, 'Init'); }
      } catch (e) { console.warn('[boot] chain not read', e); }
    }
    setDb(merged);
    // User has to recover or register a new account, no local data
    if (!merged.address && !phoneKey) {
      setBootStage('register');
      return;
    }
    setBootStage('ready');
  }, [isInstalled, installCheckDone, canInstall, hasRelatedApp, allowWeb, keyMalformed, setDb]);

  // Kick off bootstrap on mount, and again when a step sets the start back to loading (after registration or recovery).
  useEffect(() => {
    if (bootStage === 'loading') bootstrap();
  }, [bootStage, bootstrap]);

  // ------------- conditional renders --------------
  if (bootStage === 'loading') return fromRegister ? <Boot.RegLoading /> : <Boot.Loading />;
  if (bootStage === 'notMobile') return <NotMobile />;
  if (bootStage === 'featurePhone') return <Boot.FeaturePhone />;
  if (bootStage === 'moveToStandalone') return <MoveToStandalone installPrompt={installPromptEvent} setInstallPromptEvent={setInstallPromptEvent} />;
  if (bootStage === 'install') return <InstallApp installAvailable={installAvailable} />;
  if (bootStage === 'mismatchdevice') return <MismatchDevice />;

  // Render routes once we know where to go
  return (
      <Routes>
        {bootStage === 'register' && <Route path="/*" element={
          <Suspense fallback={<Boot.Loading />}>{recovered
            ? <RecoverSteps evm={recovered} onDone={() => { Boot.markFromRegister(false); setBootStage('loading'); }} />
            : codeDone
              // Privy decides new (R5) or existing (R9), not R1's button (LOAN_RULES §5, 20 Oct).
              ? <AfterCode onNew={() => { setFromRegister(true); Boot.markFromRegister(); setBootStage('loading'); }} onExisting={(evm) => setRecovered(evm)} />
              : <Start onDone={() => setCodeDone(true)} />}</Suspense>} />}
        {bootStage === 'ready' && <Route path="/*" element={
          <Suspense fallback={fromRegister ? <Boot.RegLoading /> : null}><StellarGate /></Suspense>} />}
        {/* fallback: if route mismatch, shove user to root */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
  );
}

export default App;
