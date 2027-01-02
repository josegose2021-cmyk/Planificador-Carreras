# Instalar el Planificador como app y activar recordatorios

La web ya se puede instalar como **PWA** (aplicación web progresiva) desde el navegador, sin pasar por Google Play ni App Store. Una vez instalada se abre a pantalla completa y guarda una copia básica para abrirla sin conexión.

## Cómo instalarla

- **Android (Chrome / Edge):** abre la web, pulsa el botón **«Instalar app»** de la cabecera (o el que aparece en **Configuración**) y confirma. También puedes usar el menú del navegador → *Instalar app*.
- **iPhone / iPad (Safari):** abre la web, pulsa **Compartir** (icono de cuadrado con flecha) → *Añadir a pantalla de inicio* → *Añadir*. En iOS las notificaciones solo funcionan si la app está instalada en la pantalla de inicio.
- **Ordenador (Chrome / Edge):** pulsa **«Instalar app»** en la cabecera o en el menú del navegador. En Firefox/Safari de escritorio suele ofrecerse *Añadir a la pantalla de inicio* o *Archivo → Añadir al Dock*.

La app instalada usa el icono y el nombre **Planificador Carreras**.

## Recordatorios de sesiones

En **Configuración → Instalar como app → Recordatorios de sesiones** pulsa **Activar avisos** y acepta el permiso de notificaciones del navegador.

- **Víspera a las 20:00:** aviso con las sesiones de mañana (tipo, kilómetros y objetivo).
- **Mismo día a las 08:00:** aviso con las sesiones de hoy.
- Las sesiones ya completadas no generan aviso y cada aviso se muestra una sola vez al día.
- **Probar aviso** envía una notificación de ejemplo con tu próxima sesión.
- Si la app está cerrada del todo, el navegador puede retrasar el aviso hasta que vuelvas a abrirla. No hay servidor de notificaciones push: los avisos se lanzan con la app abierta o en segundo plano. Para desactivarlos, pulsa **Desactivar avisos**.

Los ajustes de recordatorios se guardan solo en ese navegador/dispositivo.

## Archivos que añade esta mejora

- `public/manifest.webmanifest` y `public/icons/` (iconos 192, 512, maskable y apple-touch-icon).
- `public/sw.js` (service worker: caché de la app y clic en notificaciones).
- `src/lib/pwa.ts`, `src/lib/session-reminders.ts` y `src/components/pwa-panel.tsx`.
- Cambios en `src/routes/__root.tsx` (manifest, iconos y registro del service worker) y `src/routes/index.tsx` (panel en Configuración, botón de instalar y planificador de avisos).

No requiere cambios en Firebase, en las reglas de Firestore ni en el Worker del Coach. GitHub Pages sirve los archivos estáticos de `public/` en la raíz de la web (`/Planificador-Carreras/`), que es el ámbito que usa el service worker.
