# Enlace permanente de la jarra

## Flujo para probarlo

1. Inicia sesion y entra en /live. La web crea o recupera un enlace de jarra de esa cuenta.
2. Copia el enlace permanente una sola vez en LIVE Studio. Puede abrirse tambien en incognito: no necesita las cookies del panel.
3. Pulsa Conectar LIVE o Enviar regalo de prueba. Guardar configuracion sigue siendo independiente de conectar.
4. Si reinicias el backend, el panel recupera una sesion temporal nueva. Puedes usar Reintentar conexion o recargar /live si estaba indisponible durante el arranque. La fuente vuelve a resolver su sesion desde la misma URL; para recibir TikTok debes pulsar Conectar LIVE de nuevo.

El enlace se conserva al cerrar sesion, iniciar otra vez o usar otro navegador con la misma cuenta. Su origen es APP_URL: cambiar de dominio o pasar de una URL local a produccion requiere copiar el enlace del dominio nuevo.

```mermaid
flowchart TD
  P[Panel autenticado] --> N[Servidor Next]
  N <--> D[Supabase]
  N --> B[Backend de eventos]
  S[Fuente en LIVE Studio] -->|Resuelve la sesion| N
  B -->|Regalos por WebSocket| S
```

## Datos permanentes y temporales

| Dato | Persistencia y acceso |
| --- | --- |
| id y link_token | Identifican y autorizan el enlace permanente. Se generan en la base y no cambian al recuperar la sesion. |
| user_id y kind | Una jarra por cuenta, con propiedad verificada mediante RLS. |
| backend_session_id, backend_control_token y backend_view_token | Credenciales temporales del registro del backend; se reemplazan juntas si vencen o reinicia el proceso. |
| Regalos acumulados | Memoria del backend. No sobreviven a su reinicio. |

La URL de la fuente tiene overlay y key; no incluye credenciales temporales. Los enlaces anteriores con session y token siguen siendo compatibles y conservan su caducidad. Para usar esta funcion hay que copiar una vez el enlace permanente nuevo.

## Responsabilidades del codigo

| Modulo | Responsabilidad |
| --- | --- |
| features/live/links.ts | Identidad del enlace y construccion de su URL. |
| features/live/links-repository.ts | Crear sin duplicar, recuperar, asociar una sesion y resolver solo lectura en Supabase. |
| features/live/jar-runtime.ts | Comprobar la sesion temporal, recuperarla o crearla y asociarla mediante comparacion atomica. No conecta TikTok. |
| api/live/session | POST autenticado que devuelve controles solo al propietario. Comprueba Origin y obtiene el uid de la sesion. |
| api/overlay-source/[id] | GET autorizado por la clave permanente que devuelve exclusivamente session y token de lectura. No requiere Google. |
| features/live/browser-session.ts | Pide la sesion de la cuenta a Next; ya no guarda credenciales por pestana. |
| features/live/status-connection.ts | Detecta 4401 y pide recuperar credenciales al panel. |
| public/overlays/bombonera-navidad/live.js | Resuelve la fuente antes de conectar o reconectar, y representa regalos con el motor existente. |

Dos solicitudes concurrentes pueden crear una sesion temporal cada una, pero solo una gana la actualizacion atomica de la fila. La otra solicitud recupera la ganadora. Una sesion que pierde esa carrera nunca se conecta a TikTok y caduca por el TTL existente del backend.

LIVE_BACKEND_URL es la direccion HTTP interna usada por Next; por defecto http://127.0.0.1:4100. No hace falta una variable nueva para el piloto local. El WebSocket conserva la configuracion local del MVP en el puerto 4100. El despliegue publico necesita configurar tambien el transporte de eventos con HTTPS/WSS; este paso no publica el proyecto.

## Permisos de la fuente

La fuente envia su clave en Authorization al endpoint de Next. Next utiliza un cliente Supabase anonimo nuevo, sin cookies, con x-overlay-key. La politica RLS del rol anon valida esa clave y los permisos por columna solo permiten leer id, backend_session_id y backend_view_token. No hay funciones SECURITY DEFINER ni clave service_role.

El propietario autenticado puede leer su fila y actualizar exclusivamente las tres columnas de la sesion temporal. Las identidades y claves permanentes no son editables por la API de la aplicacion. Una cuenta autenticada ajena tampoco puede usar la politica de anon para leer controles.

El endpoint de fuente queda fuera del proxy de autenticacion: funciona en localhost y 127.0.0.1 sin redirigir ni exigir Google. Todas sus respuestas son privadas, sin cache, con no-referrer y noindex. La clave no se incluye en el URL del endpoint de resolucion. El enlace del overlay sigue siendo privado y debe tratarse como tal.

## Limite de esta etapa

La tabla asocia una sesion temporal al propietario para conservar el enlace. El backend sigue autorizando sus controles con credenciales temporales. Cerrar sesion todavia no desconecta TikTok ni revoca otra sesion de Google. Ese ciclo de vida corresponde al punto 4. Abrir dos paneles de la misma cuenta comparte la sesion publicada; no equivale a la politica futura de cerrar el LIVE al iniciar sesion en otro dispositivo.

## Verificacion

Las pruebas de Node cubren recuperacion de la sesion, reinicio, concurrencia, errores de red, autenticacion, resolucion sin cookies y limpieza de recursos. supabase/tests/live_overlay_links.sql prueba los permisos reales con authenticated y anon dentro de una transaccion que se revierte. Aun hace falta una prueba manual en LIVE Studio con el enlace permanente nuevo.
