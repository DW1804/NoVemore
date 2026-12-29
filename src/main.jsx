import { callback } from './lib/googlePopup';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

if (location.pathname === '/auth/callback') callback(window);
else ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
