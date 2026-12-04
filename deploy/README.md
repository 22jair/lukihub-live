# Despliegue en VPS

Preparación para un VPS Linux con systemd. No instala servicios ni cambia DNS por sí misma. Antes de aplicar, inspeccionar el sistema, sitios existentes, puertos 80/443 y acceso SSH. Si ya usa CloudPanel, Nginx o un proxy, integrar las rutas en ese proxy en vez de reemplazarlo por Caddy.

## Sustituir temporalmente LukiHub

El VPS ya aloja LukiHub. El cambio solicitado consiste en detener sus servicios de aplicación y dejar solo LukiHub Live publicado, conservando código, archivos y base de datos para poder reactivarlo.

Antes de cambiar nada, identificar si LukiHub usa Docker, PM2 o systemd y guardar la configuración actual del proxy. Preparar y compilar Live primero; después detener únicamente los servicios identificados de LukiHub y cambiar la ruta pública. No usar stop-all ni apagar el VPS. Conservar el proxy existente cuando ya administra TLS y los puertos 80/443: la configuración de Caddy es una referencia, no una instrucción para reemplazar otro servidor web.

La instalación de Hostinger ya usa live.lukihub.com. Sus ajustes y las verificaciones pendientes se documentan al final de esta guía. La configuración MCP registrada por sí sola no prueba acceso al servidor.

## Dirección pública

Un solo origen HTTPS para Next y los overlays. El proxy envía /events al backend local 4100 y las demás rutas a Next local 3000. /control permanece interno. El panel y la jarra eligen WSS desde la URL pública; en desarrollo HTTP local siguen usando WS en 4100.

Caddyfile.example sirve como configuración de referencia y admite WebSocket. Reemplazar live.example.com por el dominio real. Para emitir TLS, su DNS debe apuntar al VPS y los puertos 80/443 deben llegar al proxy. No publicar directamente 3000 ni 4100.

## Archivos y procesos

- Código en /opt/lukihub-live, propiedad del usuario de servicio lukihub.
- Node.js 22.12 o posterior, instalado como /usr/bin/node; verificar o adaptar esa ruta.
- Dos unidades systemd para web y backend. Un único backend por despliegue: su registro sigue en RAM.
- web.env.example se copia como web/.env.production.local; backend.env.example como backend/.env. Ambos archivos reales están excluidos de Git.
- Generar un LIVE_CONTROL_SECRET de 32 bytes hexadecimales nuevo para producción y poner el mismo en ambos archivos. No incluirlo en comandos visibles, logs ni Git.
- El proveedor Google continúa configurado en Supabase; el secreto OAuth no se copia al VPS.

El administrador crea el usuario y la carpeta, instala Node y prepara los archivos de entorno antes de iniciar. Compilar como usuario lukihub para no dejar .next con permisos de root:

```sh
cd /opt/lukihub-live
npm ci
npm run build
```

Instalar las unidades en /etc/systemd/system/ y comprobar sus rutas antes de habilitarlas. Con permisos de administrador:

```sh
systemctl daemon-reload
systemctl enable --now lukihub-backend lukihub-web
```

La web carga .env.production.local con Next; Node carga backend/.env. Las unidades no usan el modo watch ni next dev.

## Supabase y Google

Agregar https://DOMINIO/auth/callback a Redirect URLs en Supabase y poner el origen de producción como Site URL. Conservar los callbacks locales para poder seguir desarrollando. El callback registrado en Google Cloud sigue siendo el HTTPS del mismo proyecto Supabase.

Las migraciones actuales ya están aplicadas al proyecto de pruebas. No crear otra base ni regenerar enlaces al desplegar. Cambiar de localhost al dominio público requiere copiar una vez el enlace de producción en LIVE Studio.

## Validación antes de darlo por publicado

Comprobar HTTPS y login de Google; conectar el panel al WebSocket por /events; abrir una fuente sin cookies; enviar un regalo de prueba; verificar logout y reemplazo de login. Confirmar que /control no llega al backend desde internet y que solo se exponen los puertos necesarios.

Una compilación local y un test simulado no verifican TLS, DNS, el proveedor TikTok ni el firewall del VPS. Las actualizaciones o reinicios del backend detienen temporalmente las conexiones; el enlace permanece, pero hay que volver a conectar TikTok.

## Actualizar después

Traer la revisión aprobada, ejecutar npm ci y npm run build como usuario lukihub, y reiniciar las dos unidades. Si ya hay un LIVE conectado, acordar la ventana de reinicio. No eliminar archivos de entorno ni ejecutar npm run setup:live sobre el entorno productivo: el secreto ya estará configurado en sus archivos definitivos.

Para volver a la revisión previa, recompilar ese commit y reiniciar ambos servicios; cualquier cambio de base de datos requiere revisar compatibilidad aparte.

## Instalación realizada en el VPS de Hostinger

Estado reportado desde el servidor el 2026-12-04. Las plantillas anteriores son genéricas; esta instalación las adaptó al usuario, runtime y puertos que se detallan aquí.

| Elemento            | Configuración aplicada                                             |
| ------------------- | ------------------------------------------------------------------ |
| Dominio             | https://live.lukihub.com                                           |
| Sistema             | Ubuntu 24.04                                                       |
| Proyecto            | /opt/lukihub-live, rama feat/vps-deployment                        |
| Usuario de servicio | lukihub-live                                                       |
| Runtime             | Node 24.23.0 LTS, /opt/lukihub-live-runtime/bin/node               |
| Web                 | lukihub-live-web.service, 127.0.0.1:3100                           |
| Backend             | lukihub-live-backend.service, 127.0.0.1:4100                       |
| Entorno web         | web/.env.local, permisos 600; Next también lo carga en producción  |
| Entorno backend     | backend/.env, permisos 600                                         |
| Proxy               | Nginx existente, sitio /etc/nginx/sites-available/live.lukihub.com |
| HTTPS               | Certbot, certificado instalado y renovación programada             |

Los puertos 3000 y 4000 siguen referenciados por los sitios anteriores lukihub.com y api.lukihub.com. Live usa 3100 y 4100. PostgreSQL y los archivos del proyecto anterior se conservan. La inspección inicial no mostraba aplicaciones escuchando en 3000 o 4000; eso no prueba por sí mismo que no existan tareas de inicio o procesos de otro tipo del proyecto anterior.

El DNS autoritativo está en Namecheap BasicDNS. El registro A de host live apunta a 168.231.90.250. Los servidores autoritativos y los resolutores públicos consultados devolvieron esa dirección. El resolvedor preferido del VPS, 153.92.2.6, seguía devolviendo NXDOMAIN durante la instalación; queda pendiente confirmar cuándo vence esa respuesta negativa. Certbot pudo emitir el certificado y el acceso público debe probarse desde el navegador.

### Corrección del 502 al volver de Google

El registro de Nginx confirmó upstream sent too big header en /auth/callback. Se añadieron al location / que apunta a Next estas directivas:

```nginx
proxy_buffer_size 16k;
proxy_buffers 8 16k;
proxy_busy_buffers_size 32k;
```

La configuración anterior se guardó en /root/live.lukihub.com.bak-20261204093517. Según la comprobación en el VPS, nginx -t pasó, se recargó Nginx, HTTPS se mantuvo y el callback volvió a responder 303. También se reportó un upgrade 101 en /events.

[nginx-live.conf.example](nginx-live.conf.example) incorpora el ajuste para nuevas instalaciones. En el sitio que ya tiene HTTPS, integrar las directivas conservando el bloque y las rutas de certificados añadidos por Certbot. Validar con nginx -t antes de recargar.

### Verificación con el usuario

- Tras corregir Nginx, el usuario confirmó que el flujo web funciona. Esa confirmación sigue a la prueba solicitada de login Google, apertura de la jarra y regalo simulado; no es una medición automática del agente.
- Para nuevas instalaciones, repetir login Google, abrir una fuente sin cookies y enviar un regalo simulado. Los códigos 303 y 101 por sí solos no verifican la sesión y la entrega de eventos.
- Conectar un LIVE real y comprobar regalos de TikTok.
- Verificar cierre explícito y reemplazo de login con dos navegadores.
- Confirmar la resolución DNS desde el VPS después de expirar la caché negativa.

Para futuras actualizaciones en este VPS, usar los nombres lukihub-live-web y lukihub-live-backend y el usuario lukihub-live. El runtime para npm usado al compilar debe ser Node 24; el servicio usa la copia de su binario en /opt/lukihub-live-runtime/bin/node. Conservar los archivos de entorno existentes.
