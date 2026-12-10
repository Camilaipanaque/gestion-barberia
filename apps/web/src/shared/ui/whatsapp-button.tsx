import { useEffect, useRef } from 'react';
import './whatsapp-button.css';

export const WHATSAPP_MESSAGE = 'Hola, quiero consultar sobre los servicios de Barbers Shop Camila';

export function getWhatsAppUrl(rawPhone: string | undefined): string | null {
  if (!rawPhone || !/^\+?[\d\s()-]+$/.test(rawPhone.trim())) return null;
  const phone = rawPhone.replace(/\D/g, '');
  if (!/^[1-9]\d{7,14}$/.test(phone)) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;
}

export function WhatsAppButton({
  phone = import.meta.env.VITE_WHATSAPP_PHONE,
}: {
  phone?: string;
}) {
  const dockRef = useRef<HTMLDivElement>(null);
  const url = getWhatsAppUrl(phone);

  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;
    let frame = 0;
    let lift = 0;
    // Prefer the bottom-right corner, moving up only when a visible control occupies it.
    const position = () => {
      const box = dock.getBoundingClientRect();
      const base = parseFloat(getComputedStyle(dock).bottom) - lift;
      const controls = Array.from(
        document.querySelectorAll<HTMLElement>('a,button,input,select,textarea,[role="button"]'),
      )
        .filter((element) => !dock.contains(element) && element.getClientRects().length > 0)
        .map((element) => element.getBoundingClientRect())
        .filter(
          (rect) =>
            rect.width > 0 &&
            rect.height > 0 &&
            rect.left < box.right + 8 &&
            rect.right > box.left - 8,
        );
      let nextLift = 0;
      for (let attempt = 0; attempt < 12; attempt++) {
        const bottom = window.innerHeight - base - nextLift;
        const top = bottom - box.height;
        const collision = controls.find((rect) => rect.top < bottom + 8 && rect.bottom > top - 8);
        if (!collision || top < 20) break;
        nextLift = window.innerHeight - base - collision.top + 12;
      }
      if (nextLift !== lift) {
        lift = nextLift;
        dock.style.setProperty('--whatsapp-lift', `${lift}px`);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(position);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.getElementById('root') ?? document.body, {
      childList: true,
      subtree: true,
    });
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    window.addEventListener('load', schedule, true);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('load', schedule, true);
    };
  }, []);

  const icon = <img src="/whatsapp-glyph.svg" alt="" width="32" height="32" />;
  return (
    <div ref={dockRef} className="whatsapp-dock">
      {url ? (
        <a
          className="whatsapp-button"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contactar a Barbers Shop Camila por WhatsApp (abre otra pestaña)"
          title="Escríbenos por WhatsApp"
        >
          {icon}
        </a>
      ) : (
        <button
          className="whatsapp-button"
          type="button"
          disabled
          aria-label="WhatsApp: contacto aún no disponible"
          title="El contacto por WhatsApp estará disponible próximamente"
        >
          {icon}
        </button>
      )}
    </div>
  );
}
