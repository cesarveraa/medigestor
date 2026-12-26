import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/lexend/wght.css';
import './estilos.css';
import { App } from './App';

createRoot(document.getElementById('raiz')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
