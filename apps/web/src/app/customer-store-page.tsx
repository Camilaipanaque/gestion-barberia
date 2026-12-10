import { useState } from 'react';
import { CustomerHeroHeader } from './customer-hero';
import { CustomerStore } from './customer-store';
import './customer-landing.css';
import './customer-portal.css';
import './customer-home.css';
import './customer-store-page.css';

export function CustomerStorePage() {
  const [token] = useState(() => localStorage.getItem('barbers-client-token') ?? '');
  const signIn = () => window.location.assign('/?auth=login&returnTo=%2Ftienda');

  return (
    <div className="customer-home customer-store-route">
      <CustomerHeroHeader isStorePage onSignIn={signIn} />
      <main className="customer-store-route-main">
        <div className="home-discovery">
          <CustomerStore token={token} onSignIn={signIn} />
        </div>
      </main>
      <footer className="customer-footer">
        <a className="neon-brand" href="/" aria-label="Volver al inicio de Barbers Shop Camila">
          <span>
            <small>Barbers Shop</small>
            <b>Camila</b>
          </span>
        </a>
        <span>Catálogo conectado al inventario de Barbers Shop Camila.</span>
        <a href="/">Volver al inicio</a>
      </footer>
    </div>
  );
}
