# Persistencia de LukiHub Live

Aplicar migrations/ en orden. Sus versiones coinciden con las migraciones del proyecto de pruebas conectado.

| Objeto                     | Datos y acceso                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| public.live_settings       | Usuario de TikTok por uid de Supabase. RLS limita lectura y escritura al propietario.              |
| public.live_overlay_links  | Una jarra por cuenta, enlace y clave permanentes, credenciales temporales del backend.             |
| live_private.session_state | Login de Live vigente, versión y runtime por retirar. Sin acceso directo de authenticated ni anon. |

La web usa la sesión del usuario y la clave publishable; no utiliza service_role. El propietario crea y lee su enlace, pero publica credenciales temporales solo mediante bind_live_runtime, que verifica propietario, session_id y versión. Las fuentes anónimas solo leen id, backend_session_id y backend_view_token cuando presentan x-overlay-key válido.

Las RPC live_session_status, activate_live_session y end_live_session controlan el ciclo de vida. Las funciones privadas que consultan auth.sessions verifican identidad y usan search_path vacío. El login nuevo conserva configuración y URL, pero retira la conexión anterior. No se almacenan regalos en PostgreSQL.

Cada SQL de tests/ crea sus fixtures dentro de una transacción y hace ROLLBACK:

- live_settings.sql: configuración, validación y aislamiento.
- live_overlay_links.sql: permanencia del enlace y permisos por columna de la fuente.
- live_session_lifecycle.sql: reemplazo, logout idempotente, versiones, sesiones caducadas y aislamiento.

Ejecutarlos como administrador en SQL Editor o con la conexión administrativa. No conceder acceso directo a la tabla privada para quitar el aviso informativo de RLS sin políticas: esa restricción es intencional.

La migración de control de sesiones revoca UPDATE directo de las credenciales del enlace. Desplegar web y backend nuevos juntos; el cliente anterior no es compatible con ese cambio de permisos.

Flujo y limitaciones: [../docs/live-session-control.md](../docs/live-session-control.md).

## Voces del catálogo

Las versiones `20261206145635` y `20261206145706` se aplicaron al proyecto de pruebas conectado el 6 de diciembre de 2026. Las audiencias se guardan en `live_chat_voice_settings.voice_rules` y se actualizan mediante `set_live_chat_voice_rule`, con RLS por propietario. Las reglas específicas anteriores se migraron y sus columnas se retiraron.

La [guía de voces](../docs/voice-integration.md#aplicación-verificada-el-6-de-diciembre-de-2026) registra el resultado y las comprobaciones de conservación de permisos. `tests/live_chat_voice_settings.sql` y `tests/live_voice_rules.sql` se ejecutaron en Supabase con rollback; la prueba de conversión `tests/live_voice_settings_migration.sql` se ejecutó en un PostgreSQL 17 temporal antes de aplicar los cambios remotos. Este último test requiere una base desechable migrada hasta la versión `20261206145635` y usa `\ir`, por lo que debe ejecutarse con psql.
