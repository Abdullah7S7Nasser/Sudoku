import { createRoot } from 'react-dom/client';
import { useAccount } from './Account';
import App from './App';
import { BrandMark } from './ui';
import './styles.css';

function Studio() {
  const { ready, workspace, account } = useAccount();
  if (!ready) return <main className="loading"><BrandMark /><p>Opening Sudoku Studio…</p></main>;
  return <App key={workspace ?? 'guest'} workspace={workspace} account={account} />;
}

createRoot(document.getElementById('root')!).render(<Studio />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'studio-worker.js').catch(() => {});
  });
}
