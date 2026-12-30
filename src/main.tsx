import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { AppProvider } from './context/AppContext.tsx';
import { PlaylistProvider } from './context/PlaylistContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AppProvider>
        <PlaylistProvider>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </PlaylistProvider>
      </AppProvider>
    </ErrorBoundary>
  </StrictMode>,
);
