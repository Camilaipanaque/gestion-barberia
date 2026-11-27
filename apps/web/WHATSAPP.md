# WhatsApp de Barbers Shop Camila

El componente compartido `src/shared/ui/whatsapp-button.tsx` se monta una sola vez
en `src/app/main.tsx`, junto a la pantalla elegida por las rutas actuales.

## Contacto configurado

El contacto se define con `VITE_WHATSAPP_PHONE` en `apps/web/.env.local` para desarrollo
y en el entorno de build para publicación. Usa un número público de negocio en formato
internacional, incluyendo el código de país; no guardes el número real en Git.
Se aceptan el signo + inicial, espacios, paréntesis y guiones; el enlace utiliza solo dígitos.
Un valor vacío o inválido mantiene el botón visible pero desactivado, sin abrir un chat incorrecto.
La validación comprueba el formato; no comprueba si el número tiene cuenta de WhatsApp.

Reiniciar Vite después de cambiar el valor. En producción, configurar la variable y volver
a compilar/desplegar el frontend. Las variables VITE son públicas en el navegador:
el número configurado será visible en el enlace de contacto.

Mensaje fijo (no se envía automáticamente; se abre prellenado para que el visitante lo envíe):

> Hola, quiero consultar sobre los servicios de Barbers Shop Camila

El enlace usa `https://wa.me/` y abre otra pestaña, con `noopener noreferrer`.
El botón respeta los márgenes de seguridad del dispositivo, se desplaza hacia arriba
si coincide con otro control, queda detrás de las ventanas emergentes y no se imprime.

## Icono oficial

`public/whatsapp-glyph.svg` es el archivo sin modificar
`Digital_Glyph_White_RGB_2026.svg` del paquete oficial de Meta,
`WhatsApp-Brand-Resource-Center.zip`. No se ha redibujado ni recoloreado el glifo.

- Recursos y condiciones: https://www.meta.com/brand/resources/whatsapp/whatsapp-brand/
- Click to chat: https://faq.whatsapp.com/5913398998672934
