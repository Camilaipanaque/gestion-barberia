import React from 'react';
import ReactDOM from 'react-dom/client';
import { InventoryApp } from './inventory-app';
import './inventory.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <InventoryApp />
  </React.StrictMode>,
);
