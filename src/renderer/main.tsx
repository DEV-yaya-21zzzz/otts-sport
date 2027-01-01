import React from 'react';
import ReactDOM from 'react-dom/client';
// Official OTTS Groupe DESIGN_SYSTEM.md offline-bundled fonts:
// Arabic primary: Rubik | Latin & Display: Archivo
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import '@fontsource/archivo/800.css';
import { LocaleProvider } from './context/LocaleContext';
import { App } from './App';
import { installWebGymApi } from './webApi';
import './styles/index.css';

installWebGymApi();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LocaleProvider>
      <App />
    </LocaleProvider>
  </React.StrictMode>
);
