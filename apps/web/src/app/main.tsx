import React from 'react';
import ReactDOM from 'react-dom/client';
import { InventoryApp } from './inventory-app';
import { SalesApp } from './sales-app';
import './inventory.css';
import './sales.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {window.location.pathname.startsWith('/ventas') ? <SalesApp /> : <InventoryApp />}
  </React.StrictMode>,
);
