# Sesiones de Live y jarra vacía

## Comportamiento acordado

| Acción                                                             | Resultado                                                                                          |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Abrir, duplicar o recargar el enlace de la jarra                   | Esa ventana empieza en cero y recibe regalos nuevos. No borra otras ventanas.                      |
| Cortarse y volver la conexión WebSocket en el mismo documento      | Conserva lo dibujado; no recupera regalos del intervalo sin conexión.                              |
| Cerrar la pestaña del panel o el navegador del celular             | No equivale a cerrar sesión. Una fuente abierta puede seguir recibiendo.                           |
| Pulsar Cerrar sesión                                               | Detiene TikTok, invalida la sesión de eventos y cierra sus sockets antes de confirmar el cierre.   |
| Iniciar sesión con la misma cuenta en otro navegador o dispositivo | Reemplaza el login de Live anterior, detiene su proveedor y exige Conectar LIVE en el nuevo panel. |
| Recargar un panel con el login reemplazado                         | Pide iniciar sesión de nuevo; no recupera el control automáticamente.                              |
| Cerrar sesión desde el navegador reemplazado                       | No detiene el LIVE del navegador nuevo.                                                            |
| Iniciar sesión de nuevo                                            | Recupera configuración y el mismo enlace. Conectar LIVE sigue siendo una acción explícita.         |
| Reiniciar Node                                                     | Pierde conexiones y regalos temporales. Preparar el panel y conectar otra vez; la URL permanece.   |

Una cuenta puede tener varias pestañas dentro del mismo login. Iniciar un OAuth nuevo crea otro login aunque sea la misma cuenta. Este control es de **LukiHub Live**: no cierra Google ni invalida por sí mismo las sesiones del producto LukiHub principal.

La fuente no necesita cookies de Google: se puede enviar su URL privada a LIVE Studio. La configuración actual sigue siendo local; localhost en otro equipo apunta a ese otro equipo. Acceder desde celular u otra PC requiere un despliegue o una red configurada para ambos servicios.

## Responsabilidades

| Archivo o carpeta                                                     | Propósito                                                                                                               |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| web/src/features/live/lifecycle.ts                                    | Consulta, activa y termina el login vigente usando RPC de Supabase.                                                     |
| web/src/features/live/backend-control.ts                              | Firma las órdenes internas de Next a Node con HMAC y tiempo de emisión.                                                 |
| web/src/app/api/live/commands/[command]/route.ts                      | Verifica origen y login antes de conectar, desconectar, simular o vaciar. No confía en una cuenta enviada en el cuerpo. |
| web/src/features/live/jar-runtime.ts                                  | Obtiene la sesión temporal de esa cuenta y la publica solo si sigue vigente su versión.                                 |
| backend/src/live/account-controller.mjs                               | Mantiene una sesión de eventos por cuenta, rechaza versiones anteriores y retira proveedores anteriores.                |
| backend/src/security/control-proof.mjs                                | Verifica firma y ventana de 30 segundos. El secreto nunca llega al navegador.                                           |
| backend/src/realtime/events-gateway.mjs                               | Autoriza lectura, revoca sockets y omite el historial con replay=0.                                                     |
| supabase/migrations/20261204061112_live_account_session_lifecycle.sql | Estado privado del login y operaciones protegidas de activación, cierre y asociación.                                   |

Next valida la identidad con Supabase. Las funciones comprueban el session_id del JWT contra auth.sessions y su propietario. Una versión creciente impide reutilizar órdenes de un login anterior. La creación de una identidad nueva se limita al callback de OAuth; solo las cuentas anteriores sin inicializar se migran desde su sesión existente.

Las funciones que leen auth.sessions tienen SECURITY DEFINER, search_path vacío y verificaciones explícitas del usuario. Las envolturas públicas usan SECURITY INVOKER y solo authenticated puede ejecutarlas. La tabla privada no tiene permisos directos para clientes; RLS sin políticas es intencional. No se utiliza service_role.

El navegador solo recibe id y viewToken de lectura. El control pasa por Next; la antigua API HTTP anónima /sessions, /connect, etc. devuelve 404. La clave temporal de control no permite saltarse la firma del servidor.

## Configuración

Ejecutar una vez desde la raíz:

```powershell
npm run setup:live
```

Genera o reutiliza LIVE_CONTROL_SECRET en backend/.env y web/.env.local sin mostrarlo ni subirlo a Git. Si los valores ya existen y difieren, se detiene para no reemplazarlos por accidente. Reiniciar ambos procesos después de cambiar estas variables. LIVE_BACKEND_URL es el origen HTTP interno de Node, por defecto http://127.0.0.1:4100.

La migración está aplicada al proyecto Supabase de pruebas. En otro proyecto, aplicar las migraciones en orden antes de usar esta versión. La versión anterior de la web requiere actualizarse junto con el backend: ya no puede escribir directamente las credenciales en la tabla.

## Errores y límites

Cerrar sesión guarda primero el estado inactivo y espera que Node confirme la desconexión. Si Node o la red fallan, la pantalla informa del error y conserva la sesión web para reintentar. No presenta un cierre exitoso mientras el proveedor podría seguir conectado. Si Node sigue vivo pero es inaccesible, una fuente ya conectada podría recibir hasta que llegue la orden de cierre; no hay una transacción distribuida entre Supabase y Node.

El mismo criterio se aplica al reemplazo del login: si falla la comunicación interna, se muestra el error y se puede reintentar desde /panel/configuracion/conexiones. Guardar configuración no conecta TikTok. No se implementó expiración automática del proveedor por cerrar pestañas, ni un temporizador para validar periódicamente la sesión de Google en Node. La revocación aquí cubre el cierre explícito y el login nuevo de Live.

Supabase guarda cuenta, configuración, enlace y estado de control; **no guarda regalos**. Node aún mantiene su acumulado agregado para compatibilidad con clientes antiguos. Las fuentes nuevas piden replay=0: no se calcula ni se transfiere una copia del acumulado al abrir. Quitar también esa retención de Node queda pendiente en TODO.md.

## Pruebas manuales

1. Reiniciar web y backend. Entrar en /panel/overlays/jarra y abrir la jarra. Enviar un regalo de prueba.
2. Abrir la misma URL en incógnito: debe empezar vacía sin borrar la primera. El próximo regalo debe aparecer en ambas.
3. Recargar solo la segunda fuente: vuelve a cero. Cortar y reconectar su socket sin recargar conserva sus regalos locales, sin recuperar los perdidos durante el corte.
4. Iniciar Google en otro navegador con la misma cuenta: el proveedor anterior se detiene. El panel antiguo debe pedir login y el nuevo debe requerir Conectar LIVE. La URL debe ser idéntica.
5. Cerrar la sesión antigua: no afecta al login nuevo. Cerrar la sesión nueva: deja de recibir regalos y las fuentes esperan.
6. Volver a iniciar sesión y conectar. Las fuentes se recuperan con el enlace original y comienzan vacías al cambiar la sesión temporal.
7. Repetir con dos cuentas distintas: reemplazar una no debe tocar la otra.

Las pruebas automatizadas usan proveedores simulados. Los SQL de supabase/tests/ usan los roles reales y ROLLBACK. No sustituyen una prueba real con Google, TikTok y LIVE Studio.
