import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router';
import { applyTheme } from './components/Controls';
import './styles.css';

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
applyTheme(theme.matches);
theme.addEventListener('change', (event) => applyTheme(event.matches));

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route path="/" element={<AppShell />} />
      </Routes>
    </HashRouter>
  </StrictMode>,
);
