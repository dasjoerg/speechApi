import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SpeechStudio } from './features/speech-api/SpeechStudio';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main style={{ minHeight: '100vh', backgroundColor: '#f8fafc', padding: '20px 0' }}>
      <SpeechStudio />
    </main>
  </StrictMode>
);