import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/noto-sans-kr/400.css';
import '@fontsource/noto-sans-kr/500.css';
import '@fontsource/noto-sans-kr/700.css';
import '@fontsource/noto-serif-kr/700.css';
import '@fontsource/noto-serif-kr/900.css';
import './styles.css';
import { App } from './App';
import { PrintView } from './PrintView';

const params = new URLSearchParams(location.search);
const print = params.get('print');

createRoot(document.getElementById('root')!).render(
  <StrictMode>{print === 'report' || print === 'dossier' ? <PrintView kind={print} params={params} /> : <App />}</StrictMode>,
);
