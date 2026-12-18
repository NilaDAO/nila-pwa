// src/Layout.js
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import ErrorBoundary from './utils/ErrorBoundary';
import ErrorScreen from './components/UI/errorScreen';
import { DataProvider, NavigationProvider, TxProvider, ViewModeProvider } from './utils/NavigationContext';
import App from './App';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { persistOptions } from './persist';
import { useNodeDown, watchNode } from './nodeDown';
import { NoteBar } from './loan/AssetParts';
import { initInstallCapture, onInstallAvailable } from "./installPrompt";
import PWA_diagnosis from "./features/registration/pwa_diagnosis.jsx";
import RecordViewer from "./features/record/RecordViewer.js";
import { lazy, Suspense } from 'react';
import WalletRoot from './wallet/WalletRoot';

// Inline env test so webpack drops the page when Privy is off (see wallet/WalletRoot.jsx).
const P0Check = process.env.REACT_APP_PRIVY_APP_ID ? lazy(() => import('./wallet/P0Check')) : null;
// /p3: the move screens on their own, for checks (P3); same flag.
const MoveCheck = process.env.REACT_APP_PRIVY_APP_ID ? lazy(() => import('./move/MoveFlow')) : null;
// /p1: the new shell on its own (member; /p1?leader for the leader bar), for checks (P1); same flag.
const ShellCheck = process.env.REACT_APP_PRIVY_APP_ID ? lazy(() => import('./shell/Shell')) : null;

// small util to mirror meta theme-color to CSS var (import path adjust if needed)
import { setMetaThemeColor } from './utils/metaTheme.js';

function Layout() {
  // ensure QueryClient is created once
  const queryClientRef = useRef(new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } }))   // 18 Dec: lists load when their screen opens, not on every return to the app;
  const [installAvailable, setInstallAvailable] = useState(false);

  // set app-height reliably and update on resize/orientation change
  useEffect(() => {
    const setHeight = () => {
      document.documentElement.style.setProperty('--app-height', `${window.innerHeight}px`);
    };
    setHeight();
    window.addEventListener('resize', setHeight);
    window.addEventListener('orientationchange', setHeight);
    return () => {
      window.removeEventListener('resize', setHeight);
      window.removeEventListener('orientationchange', setHeight);
    };
  }, []); // run once

  // set a sensible default for meta theme color (mirror to CSS var too). A layout effect (13 Nov): it runs before the
  // screens' own useStatusBar, so a screen's colour (registration's green) is not overwritten on the first open.
  useLayoutEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    console.log('isDark, theme: ', isDark)
    setMetaThemeColor(isDark ? '#121212' : '#ffffff'); //0A0A0A
  }, []);

  // listen to the install event bus (defensive: only run when bus exists)
  useEffect(() => {
    const bus = window.__nilaInstall;
    if (!bus || !bus.listeners) return;
    const cb = (v) => setInstallAvailable(!!v);
    bus.listeners.add(cb);
    // sync once in case event fired early
    cb(!!bus.evt);
    return () => bus.listeners.delete(cb);
  }, []);

  // fallback install prompt init (kept as you had)
  useEffect(() => {
    initInstallCapture();
    const off = onInstallAvailable(setInstallAvailable);
    return () => off();
  }, []);

  // invalidate tasks when app is re-opened via a push notification
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = ({ data }) => {
      if (data?.type === 'NILA_FROM_NOTIFICATION') {
        queryClientRef.current.invalidateQueries({ queryKey: ['tasks'] });
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, []);

  return (
    <PersistQueryClientProvider client={queryClientRef.current} persistOptions={persistOptions}>
      <NodeDownNote />
      <WalletRoot>
      <Router>
        <DataProvider>
          <TxProvider>
            <NavigationProvider>
              <ViewModeProvider>
                <ErrorBoundary fallback={<ErrorScreen />}>
                  <Routes>
                    <Route path="/diag" element={<PWA_diagnosis />} />
                    <Route path="/record/:hash" element={<RecordViewer />} />
                    {P0Check && <Route path="/p0" element={<Suspense fallback={null}><P0Check /></Suspense>} />}
                    {MoveCheck && <Route path="/p3" element={<Suspense fallback={null}><MoveCheck onMoved={() => {}} /></Suspense>} />}
                    {ShellCheck && <Route path="/p1" element={<Suspense fallback={null}><ShellCheck leader={window.location.search.includes('leader')} /></Suspense>} />}
                    <Route path="/*" element={<App installAvailable={installAvailable} />} />
                  </Routes>
                </ErrorBoundary>
              </ViewModeProvider>
            </NavigationProvider>
          </TxProvider>
        </DataProvider>
      </Router>
      </WalletRoot>
    </PersistQueryClientProvider>
  );
}

// 18 Dec: the node does not answer: the info bar says the screens show what this phone last loaded.
watchNode();
function NodeDownNote() {
  return useNodeDown() ? <NoteBar>Nila's task node can't be reached. You see what this phone last loaded.</NoteBar> : null;
}

export default Layout;
