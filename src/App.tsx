import { useSyncExternalStore } from 'react';
import { EditorPage } from './routes/EditorPage';
import { GiftPage } from './routes/GiftPage';

// Hash routing: GitHub Pages has no server-side routing, and the gift
// bouquet travels in the URL fragment (#/b/<data>), which never reaches a server.
function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}
const getHash = () => window.location.hash;

export function App() {
  const hash = useSyncExternalStore(subscribe, getHash);
  const gift = /^#\/b\/(.+)$/.exec(hash);
  return gift?.[1] ? <GiftPage data={gift[1]} /> : <EditorPage />;
}
