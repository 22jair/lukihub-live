# Enlace permanente de la jarra

El enlace contiene overlay y key; se crea una vez por cuenta y tipo gift-jar. La fuente se puede abrir sin Google en LIVE Studio o incógnito. No compartir esa URL privada.

## Resolución

1. /panel/overlays/jarra obtiene o crea el enlace mediante la sesión verificada de Supabase.
2. POST /api/live/session verifica el login vigente y pide a Node una sesión temporal de esa cuenta mediante una orden firmada.
3. bind_live_runtime asocia las credenciales solo si coinciden propietario, login y versión vigente.
4. La fuente llama GET /api/overlay-source/[id] con su clave en Authorization. Next usa un cliente anónimo sin cookies y la cabecera x-overlay-key.
5. RLS valida la clave; los permisos por columna limitan la respuesta a id, backend_session_id y backend_view_token.
6. La fuente conecta a /events con esas credenciales de lectura y replay=0: comienza vacía y recibe eventos nuevos.

No se devuelve backend_control_token al navegador. Las órdenes de conectar, simular, vaciar y desconectar pasan por las rutas autenticadas de Next. La tabla no permite UPDATE directo de credenciales: se usa la RPC con verificación de versión.

## Persistencia

| Dato                          | Persistencia                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| id, link_token, user_id, kind | Supabase; el mismo enlace tras logout, login y reinicios.                               |
| Credenciales temporales       | Asociadas en Supabase, válidas mientras Node conserve el runtime.                       |
| Login de Live y versión       | Estado privado en Supabase; reemplaza y revoca runtimes anteriores.                     |
| Regalos                       | RAM, sin filas de regalos en Supabase. Las fuentes nuevas no reconstruyen el acumulado. |

Dos solicitudes del mismo login piden al controlador de cuentas de Node un único runtime; la RPC evita que un login reemplazado publique otra sesión. Reiniciar Node cambia las credenciales temporales; la fuente vuelve a resolver con la misma URL.

Cerrar sesión explícitamente o iniciar un login nuevo detiene TikTok. La fuente espera otra sesión; volver a conectar no exige editar la URL. Los enlaces antiguos con session/token siguen siendo temporales y caducan. La API de resolución no pasa por el proxy de Google y funciona en localhost o 127.0.0.1.

Todas las respuestas son privadas y sin caché. La clave se envía como cabecera al resolver; el documento aplica no-referrer. APP_URL define el origen del enlace: migrar de local a un dominio público requiere copiar la URL de ese dominio una vez.

El flujo vigente, configuración privada y pruebas están en [live-session-control.md](live-session-control.md). La conexión de eventos sigue configurada para la misma PC; publicar necesita HTTPS/WSS.
