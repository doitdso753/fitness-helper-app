import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router';
import { applyTheme } from './components/Controls';
import './styles.css';
import { connectNative } from './adapters/native-bridge';
import type { Settings } from '@fitness/shared';

function AppShell() {
  return (
    <main>
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        width="64"
        height="64"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
      >
        <path stroke="var(--text)" d="M27 5h10M32 5v6M49 18l4-4" />
        <path stroke="var(--rest)" d="M32 13a23 23 0 1 0 23 23" />
        <path stroke="var(--work)" d="M41 15a23 23 0 0 1 12 12M32 36l9-10" />
        <circle cx="32" cy="36" r="3" fill="var(--work)" />
      </svg>
      <h1>Fitness Helper</h1>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('WEB_ROOT_MISSING');
const theme = window.matchMedia('(prefers-color-scheme: dark)');
let preference: Settings['theme'] = 'SYSTEM';
function refreshTheme() {
  applyTheme(
    preference === 'DARK' || (preference === 'SYSTEM' && theme.matches),
  );
}
refreshTheme();
theme.addEventListener('change', refreshTheme);
connectNative(
  ({ settings }) => {
    preference = settings.theme;
    refreshTheme();
  },
  () => {
    const error = document.createElement('p');
    error.setAttribute('role', 'alert');
    error.textContent = '앱 설정을 불러오지 못했습니다. 앱을 다시 열어 주세요.';
    root.before(error);
  },
);

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route path="/" element={<AppShell />} />
      </Routes>
    </HashRouter>
  </StrictMode>,
);
