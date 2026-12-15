# Web de LukiHub Live

Next.js App Router renderiza catálogo, login y panel. React controla formularios y estado de la aplicación. Las escenas de LIVE Studio siguen como documentos HTML/CSS/JS independientes para cargar solo su motor y el transporte de eventos.

## Integración de voces

La [guía de integración de voces](../docs/voice-integration.md) explica el catálogo, los adaptadores de proveedores, el uso desde el panel y el LIVE, las audiencias y la migración necesaria. Incluye diagramas de arquitectura y secuencia, además de los pasos para agregar voces y proveedores.

La [guía de Audio del estudio](../docs/audio-workspace.md) explica la fuente compartida y las seis vistas de configuración, incluida la biblioteca independiente Mis audios y los sonidos de regalos.

En la portada pública, “Sonidos de emotes” explica el recorrido: subir un MP3, asociarlo a un sticker y reproducirlo cuando llegue al chat de LIVE. Su botón lleva a la configuración del estudio. El ejemplo visual de la portada no reproduce audio ni necesita una sesión.

El avatar genérico compartido vive en `images/default-avatar.webp` y se usa en la muestra del árbol y en la demo de la galleta. Las fotos y nombres reales del árbol se agregan desde el estudio; no se incluyen perfiles personales en los archivos públicos de la muestra.

## Login y control

Google usa Supabase con PKCE, cookies HttpOnly y validación getUser en el servidor. El callback activa un login de Live; un login posterior de la misma cuenta reemplaza el anterior. Cerrar sesión detiene primero Node y después termina esta sesión de Supabase con scope local. No cierra Google ni las sesiones del producto principal.

Durante la beta, `src/features/auth/beta-access.ts` contiene los cuatro correos invitados. Tras volver de Google, el callback comprueba el correo verificado por Supabase; si no figura en la lista, cierra la sesión local, no activa Live y muestra el aviso de beta en `/login`. `getAuthState` aplica la misma regla a sesiones existentes y a las rutas protegidas. Para invitar otra cuenta, actualizar esa lista y publicar la web. Esta validación bloquea el acceso a la aplicación, aunque Supabase puede crear la identidad OAuth antes de que el callback la rechace.

La fuente no usa cookies ni sessionStorage: su enlace privado resuelve credenciales de lectura. El propietario envía órdenes a las rutas de Next, que comprueban Origin, login vigente y cuerpo limitado antes de firmar el control a Node. El navegador no recibe controlToken ni LIVE_CONTROL_SECRET.

## Dónde leer

La [guía de la galleta de la suerte](../docs/fortune-cookie.md) explica las 180
predicciones estáticas, la configuración guardada, la demo local en `/galleta`
y la fuente privada con regalos reales de TikTok, cola por persona y 15 segundos
de lectura por predicción.

| Archivo                                      | Responsabilidad                                                     |
| -------------------------------------------- | ------------------------------------------------------------------- |
| src/app/                                     | Rutas, metadatos y composición de páginas.                          |
| src/features/auth/                           | Cliente Supabase de servidor, OAuth, proxy y componentes de cuenta. |
| src/features/live/lifecycle.ts               | Activación, consulta y cierre del login de Live.                    |
| src/features/live/backend-control.ts         | Órdenes firmadas de servidor a servidor.                            |
| src/features/live/settings-repository.ts     | Configuración guardada por cuenta mediante RLS.                     |
| src/features/live/links-repository.ts        | Enlace permanente y publicación condicionada a login/versión.       |
| src/features/live/runtime.ts                 | Prepara el runtime común del panel, Jarra y Sonidos.                |
| src/features/live/use-live-session.ts        | Estado del panel, comandos, errores y limpieza de recursos.         |
| src/features/live/api.ts                     | Transporte autenticado a Next y URL del WebSocket de lectura.       |
| src/features/live/browser-session.ts         | Obtiene solo id y viewToken desde Next.                             |
| src/features/live/status-connection.ts       | Estado por WebSocket, reconexión y sesión reemplazada.              |
| src/app/api/live/commands/[command]/route.ts | Autoriza y ejecuta connect, disconnect, simulate y clear.           |
| src/app/api/live/session/route.ts            | Prepara la lectura para el login vigente.                           |
| src/app/api/overlay-source/[id]/route.ts     | Resuelve una fuente privada sin requerir Google.                    |
| public/overlays/                             | Motores autónomos del árbol, jarra y galleta.                       |

app/ conserva Server Components por defecto. Los formularios interactivos son Client Components; sus efectos cancelan solicitudes, temporizadores y sockets al desmontar. Las peticiones de Supabase no se comparten entre usuarios y los errores de carga no se convierten en un formulario vacío que sobrescriba datos.

## Catálogo de regalos

`/panel/regalos` muestra únicamente regalos globales y permite buscar por nombre
o ID, filtrar por rango de monedas, ordenar, copiar IDs y descargar imágenes.
No requiere un LIVE conectado.

La lista propia vive en `src/features/gifts/data/catalog.json` y las imágenes
WebP en `public/gifts/`. Ambos se versionan y se sirven desde LukiHub. La página
no consulta APIs externas ni utiliza imágenes remotas. La importación inicial
conserva los 655 regalos marcados con `isGlobalGift: true` de la referencia,
con 651 imágenes diferentes (6.866.988 bytes). Solo guarda IDs de TikTok, nombres,
valores, la marca global y rutas locales de imágenes; omite las listas por país.
La referencia fue facilitada el
15 de diciembre de 2026: `https://lightstream.lat/api/gifts/normalized?all=true`.
La fecha de importación queda en `importedAt`; los datos no se sincronizan solos.

Para una futura importación explícita desde un archivo JSON ya exportado:

```powershell
node scripts/import-gifts.mjs C:/ruta/regalos.json
```

Ejecutar desde la raíz. El archivo de entrada usa los campos `id`, `giftName`,
`pictureUrl`, `diamondCount` e `isGlobalGift`. El importador selecciona únicamente
los globales antes de descargar imágenes, valida la lista y descarga las imágenes
antes de reemplazar el catálogo; reutiliza las imágenes ya importadas y no guarda
URLs externas en los datos finales. Si no hay regalos globales, rechaza el archivo
y conserva la lista anterior. Tras publicar el catálogo elimina los WebP con nombre
de hash que ya no están referenciados, conservando las imágenes compartidas.
No se ejecuta durante la compilación, el despliegue ni al abrir el panel.

Si falla una descarga, el importador termina con error y conserva la lista
anterior; al reintentar reutiliza las imágenes completas. El panel muestra un
respaldo si una imagen no se puede cargar y avisa si el navegador impide copiar
un ID. Un rango de monedas invertido muestra una indicación para corregirlo.

Comprobar con `node --test web/test/gift-catalog.test.cjs`,
`npm run typecheck:web`, `npm test` y `npm run build` desde la raíz. La prueba del
catálogo verifica filtros, ordenación, acceso al estudio, paginación inicial,
validación de la importación, exclusión de regalos regionales y limpieza de
imágenes sin uso, además de la existencia de todas las imágenes locales.
La revisión visual con una cuenta invitada y la comprobación de copia y descarga
en un navegador autenticado siguen siendo comprobaciones manuales.

## Árbol de la comunidad

El editor está en /panel/overlays/arbol. Aplica la migración de live_tree_settings al Supabase del entorno para habilitar el guardado y el enlace privado. Cada cuenta tiene un árbol con cuatro filas. La vista previa refleja los cambios mientras editas.

El editor admite JPG, JPEG, PNG y WebP de hasta 10 MB. El navegador recorta y reduce la foto antes de subirla. El servidor verifica el formato y guarda WebP de hasta 256 × 256 y 64 KiB en el bucket privado live-tree-photos. Las bolas sin foto muestran la imagen predeterminada. Tras guardar, recarga la fuente en OBS o LIVE Studio para ver el árbol actualizado.

## Jarra al abrir

Cada carga del documento empieza vacía y conecta con replay=0. No se descarga el acumulado ni se crean cuerpos físicos históricos. Una reconexión del mismo documento conserva sus regalos, sin recuperar los que llegaron durante el corte. Dos ventanas abiertas en momentos distintos pueden tener cantidades diferentes.

Vaciar mi jarra publica un estado vacío a todas las fuentes de la cuenta. Al cambiar el runtime después de logout o nuevo login, la fuente limpia su contenido local. El enlace permanente no cambia. Node todavía retiene un agregado por compatibilidad; su eliminación está pendiente en ../TODO.md.

diagnostics.js usa sintaxis ES5 para informar incluso si un motor posterior falla. Solo muestra texto con debug=1. El modo normal muestra únicamente la jarra.

## Por qué conservar las escenas autónomas

Los motores actuales controlan nodos, animación, geometría y física directamente. Convertir cada posición física en estado de React añadiría renders sin aportar una función al MVP. Tampoco hace falta cargar React, navegación o el panel dentro de LIVE Studio. El diseño y los motores del árbol y de la jarra se conservan.

El panel de Jarra permite enviar un regalo de prueba a la fuente y vaciarla. La vista previa muestra la escena. La conexión se administra en /panel/configuracion/conexiones. Las imágenes de los regalos proceden de los eventos de TikTok y tienen un respaldo local.

El catálogo usa `OverlayPreview` para mostrar escenas en la portada, el listado y la página de configuración. Registra el enlace de demostración en `preview` dentro de `src/features/catalog/overlays.ts`. Las escenas que usan `OverlayPanel` pueden declarar `?preview=1` para que el componente obtenga sus acciones y controles de simulación.

Si una escena necesita edición o composición en React, su motor debe recibir un elemento raíz y exponer mount, operaciones y destroy. Un componente lo monta con ref y efecto; React controla el contenedor y el motor sus nodos internos. No cargar los scripts actuales directamente dentro de React: hoy dependen del documento completo.

## Configuración y pruebas

Copiar .env.example a .env.local, completar Supabase y APP_URL, y ejecutar npm run setup:live desde la raíz para compartir la clave privada con Node. Nunca usar el secreto OAuth de Google como variable pública. Las migraciones deben estar aplicadas antes de usar esta versión.

Desde la raíz:

```powershell
npm run dev:web
npm run format:web
npm run typecheck:web
npm test
npm run build
```

Las pruebas ejecutan módulos reales de TypeScript y React con límites externos simulados. Verifican identidad, permisos de rutas, comandos, enlace permanente, sesión reemplazada y fuente sin historial. Revisar también [../docs/live-session-control.md](../docs/live-session-control.md) para las pruebas manuales y límites del piloto local.
