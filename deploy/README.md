# Despliegue en VPS

Preparación para un VPS Linux con systemd. No instala servicios ni cambia DNS por sí misma. Antes de aplicar, inspeccionar el sistema, sitios existentes, puertos 80/443 y acceso SSH. Si ya usa CloudPanel, Nginx o un proxy, integrar las rutas en ese proxy en vez de reemplazarlo por Caddy.

## Sustituir temporalmente LukiHub

El VPS ya aloja LukiHub. El cambio solicitado consiste en detener sus servicios de aplicación y dejar solo LukiHub Live publicado, conservando código, archivos y base de datos para poder reactivarlo.

Antes de cambiar nada, identificar si LukiHub usa Docker, PM2 o systemd y guardar la configuración actual del proxy. Preparar y compilar Live primero; después detener únicamente los servicios identificados de LukiHub y cambiar la ruta pública. No usar stop-all ni apagar el VPS. Conservar el proxy existente cuando ya administra TLS y los puertos 80/443: la configuración de Caddy es una referencia, no una instrucción para reemplazar otro servidor web.

Queda pendiente confirmar el dominio de producción y el acceso operativo al VPS. La configuración MCP registrada por sí sola no prueba acceso al servidor.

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
