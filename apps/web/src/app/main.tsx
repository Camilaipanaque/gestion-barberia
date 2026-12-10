import React from 'react';
import ReactDOM from 'react-dom/client';
import { InventoryApp } from './inventory-app';
import { SalesApp } from './sales-app';
import { ReportsApp } from './reports-app';
import { ModulesApp } from './modules-app';
import { FeedbackAdminApp } from './feedback-admin-app';
import { CustomerLanding } from './customer-landing';
import { CustomerStorePage } from './customer-store-page';
import { HaircutCatalogPage } from './haircut-catalog-page';
import { WhatsAppButton } from '../shared/ui/whatsapp-button';
import { AssistantChat } from '../shared/ui/assistant-chat';
import './inventory.css';
import './sales.css';
import './reports.css';
import './brand-refresh.css';
import './dark-theme.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {window.location.pathname.startsWith('/tienda') ? (
      <CustomerStorePage />
    ) : ['/catalogo-cortes', '/cortes'].includes(window.location.pathname) ? (
      <HaircutCatalogPage />
    ) : window.location.pathname === '/' || window.location.pathname.startsWith('/reservar') ? (
      <CustomerLanding />
    ) : window.location.pathname.startsWith('/admin') ? (
      <InventoryApp />
    ) : window.location.pathname.startsWith('/reportes') ? (
      <ReportsApp />
    ) : window.location.pathname.startsWith('/ventas') ? (
      <SalesApp />
    ) : window.location.pathname.startsWith('/opiniones') ? (
      <FeedbackAdminApp />
    ) : [
        'agenda',
        'clientes',
        'servicios',
        'profesionales',
        'fidelizacion',
        'usuarios',
        'perfil',
      ].some((path) => window.location.pathname.startsWith(`/${path}`)) ? (
      <ModulesApp />
    ) : (
      <CustomerLanding />
    )}
    <WhatsAppButton />
    {['/', '/reservar', '/tienda', '/catalogo-cortes', '/cortes'].some(
      (path) =>
        window.location.pathname === path ||
        (path !== '/' && window.location.pathname.startsWith(path)),
    ) && <AssistantChat />}
  </React.StrictMode>,
);
