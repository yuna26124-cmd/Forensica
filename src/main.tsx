import '@fontsource-variable/public-sans';
import { createRoot } from 'react-dom/client';
import App from './App';
import { prepareDownloads } from './lib/download';
import './styles.css';

prepareDownloads();
try {
  const saved = localStorage.getItem('forensica-theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
} catch { /* no storage: follow the device setting */ }
createRoot(document.getElementById('root')!).render(<App />);
