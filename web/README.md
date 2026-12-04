# Web de LukiHub Live

La aplicación usa Next.js App Router, React y TypeScript. El catálogo y la conexión con TikTok son parte de la aplicación React. El árbol y la jarra son documentos autónomos servidos desde public/. Esta separación es intencional y se explica abajo.

## Login y sesion

features/auth/ contiene la primera etapa de Supabase Auth. config.ts valida el proyecto, la clave publishable y APP_URL; supabase.ts crea un cliente de servidor por solicitud; server.ts adapta las cookies y valida la identidad con getUser(), deduplicando esa lectura dentro del render mediante React.cache. No se autoriza con getSession() ni con user_metadata. El nombre de presentacion solo se utiliza como texto.

Los Server Actions de actions.ts inician Google con PKCE y cierran la sesion actual. /auth/callback intercambia el codigo y solo redirige a destinos internos fijos. /login muestra errores propios, sin reflejar errores externos o tokens. Los componentes de cuenta y login se renderizan en el servidor; SubmitButton es Client Component unicamente para mostrar el estado pendiente del formulario.

No hay cliente Supabase de navegador en esta etapa. Por eso las cookies pueden ser HttpOnly. Si mas adelante se incorpora createBrowserClient, hay que revisar esta decision: el SDK de navegador necesita leer su almacenamiento. No cambiar HttpOnly sin adaptar el flujo completo. Se usa el nombre de cookie predeterminado de Supabase para que las aplicaciones que comparten este proyecto puedan integrar la misma identidad.

src/proxy.ts excluye overlays, shared y recursos estaticos. features/auth/proxy.ts renueva tokens, conserva todas las cookies y cabeceras de cache entregadas por Supabase y marca las respuestas privadas con no-store. No comparte clientes entre solicitudes. La pagina /live realiza ademas su propia comprobacion de usuario.

APP_URL define un origen canonico. Todas las paginas de la web, incluido el inicio, se redirigen a localhost en desarrollo antes de renderizar cuando se abren desde 127.0.0.1. Asi la navegacion de Next no cambia de origen al cargar el login y se conserva la cookie PKCE. Los overlays y sus recursos quedan fuera de este proxy. Host se consulta porque NextURL normaliza las IP de loopback. No se construye el callback a partir de cabeceras de host o de un next arbitrario enviado por el cliente. En produccion configura APP_URL con HTTPS y conserva el Host y protocolo externos en el proxy de despliegue.

El login no cambia la autenticacion del backend de eventos ni su almacenamiento temporal. El logout termina la sesion de la web; detener TikTok y controlar fuentes por usuario se implementara en el punto 4.

## Configuracion guardada por cuenta

features/live/settings.ts contiene el tipo del resultado y la normalizacion del usuario de TikTok. Acepta el mismo formato que el backend (1 a 32 letras, numeros, puntos o guiones bajos), elimina espacios externos y un @ inicial; el campo vacio permite quitar el nombre guardado.

settings-repository.ts lee y actualiza public.live_settings mediante el cliente autenticado de servidor. settings-actions.ts verifica la identidad en cada envio, valida el campo y utiliza exclusivamente el uid verificado para el upsert. No recibe un propietario del formulario ni necesita una clave service_role. RLS refuerza la propiedad en la base. Los errores propios no filtran detalles de SQL.

/live carga la configuracion despues de verificar la cuenta. Una fila inexistente significa usuario nuevo; un error de lectura muestra Volver a cargar y no se convierte en un formulario vacio. El panel recibe solo initialUsername y usa el uid como key para reiniciar su estado si cambia la cuenta. El formulario usa useActionState para el guardado y conserva el hook de WebSocket separado. Guardar funciona sin el backend de eventos y no llama a connect; solo Conectar LIVE lo hace. La accion revalida /live despues de persistir, sin guardar datos en caches globales ni en localStorage.

El SQL versionado y las pruebas de permisos estan en ../supabase/. Por ahora se persiste el usuario de TikTok; la personalizacion del arbol y la jarra se agregara cuando sus opciones sean editables. La desconexion al cerrar sesion o cambiar de dispositivo queda para el punto 4.

## Enlace permanente de la jarra

/live recupera la configuracion y el enlace de cuenta en paralelo despues de verificar la identidad. El panel recibe la URL permanente; un POST autenticado a api/live/session recupera la sesion temporal. Ya no se guardan claves de control en sessionStorage ni se crea una identidad anonima por navegador. La cuenta comparte su sesion publicada y una comparacion atomica evita carreras entre pestanas.

La fuente resuelve sus credenciales de lectura mediante api/overlay-source/[id], con una clave independiente y sin cookies. Ese endpoint queda fuera del proxy de login. El renderer conserva el soporte de enlaces temporales anteriores; los nuevos se recuperan al reconectar sin editar la URL en LIVE Studio. No se modificaron el diseno ni la fisica de la jarra o el arbol.

El flujo completo y las decisiones de permisos estan en [../docs/permanent-jar-links.md](../docs/permanent-jar-links.md). El backend Node sigue usando su registro de sesiones; Next asocia una de ellas al enlace de la cuenta. La siguiente etapa controlara el cierre de esas conexiones.

## Mapa del código

| Ubicación | Responsabilidad |
| --- | --- |
| src/app/layout.tsx | Idioma, metadatos comunes, cabecera, pie y estilos generales. |
| src/app/page.tsx | Composición de la portada, renderizada en el servidor. |
| src/app/live/page.tsx | Ruta /live y sus metadatos; no se indexa. |
| src/components/ | Cabecera y pie compartidos. |
| src/features/catalog/ | Datos tipados del catálogo y componentes de colección y tarjeta. |
| src/features/live/components/ | Formulario React y estilos propios mediante CSS Modules. |
| src/features/live/use-live-session.ts | Estado de la interfaz, comandos y limpieza al desmontar. |
| src/features/live/api.ts | URLs locales, cabeceras de sesión, solicitudes HTTP y mensajes de error. |
| src/features/live/browser-session.ts | Recupera desde Next las credenciales temporales de la cuenta autenticada. |
| src/features/live/protocol.ts | Tipos, validación de estados recibidos y textos para mostrarlos. |
| src/features/live/status-connection.ts | WebSocket, reconexión y cierre de recursos. No depende de React. |
| public/overlays/ | Documentos y motores del árbol y la jarra. |
| public/shared/ | Física, efectos, perfiles y panel de pruebas compartidos entre escenas. |

La ruta anterior /live.html redirige a /live para conservar los enlaces existentes. Ya no existe un segundo panel hecho con HTML y manipulación directa del DOM.

## Qué usa React y por qué

El catálogo, las tarjetas y el layout son Server Components: no necesitan estado del navegador. Next.js entrega su contenido renderizado y solo añade la interactividad necesaria para navegar.

El formulario de TikTok es un Client Component porque tiene estado, eventos y un WebSocket. El hook obtiene las credenciales de la cuenta desde Next y posee el socket; el repositorio mantiene el enlace permanente y la asociacion de la sesion temporal. El backend conserva su registro de sesiones y sus limites del piloto.

El WebSocket es la fuente del estado de TikTok. Las respuestas HTTP confirman acciones y muestran errores, pero no reemplazan un estado más reciente recibido por el socket. El estado de la conexión con el backend se representa por separado: perder el backend no debe seguir mostrando que todo está conectado.

Al desmontar el panel se cierra el socket, se cancela su temporizador de reconexión y se aborta la solicitud HTTP activa. Esto también permite el montaje y desmontaje adicional de React Strict Mode sin dejar conexiones duplicadas.

## Cómo se separan dos navegadores

Next solicita POST /sessions al backend cuando la cuenta no tiene una sesion temporal valida y la asocia a su enlace permanente. El panel obtiene las credenciales desde POST /api/live/session, que verifica la cuenta; despues envia comandos al backend con sus claves temporales. La fuente resuelve solo lectura desde GET /api/overlay-source/[id].

La URL permanente contiene overlay y key. Esa clave autoriza exclusivamente la resolucion de lectura. Los enlaces anteriores con session/token en consulta o fragmento siguen siendo compatibles, pero caducan con su sesion. Referrer-Policy no-referrer evita enviar la clave como referente al cargar recursos. No compartir el enlace privado.

Una URL genérica de jarra solo muestra la escena. El catálogo dirige Conectar mi jarra a /live para generar el enlace correcto; el panel manual de efectos sigue funcionando sin sesión.

Recargar /live comprueba la sesion publicada de la cuenta. Si vencio, Next crea otra y actualiza la asociacion sin modificar el enlace permanente. Un fallo temporal no crea otra identidad. La fuente resuelve las credenciales de lectura antes de cada reconexion; el panel detecta el cierre 4401 y recupera su sesion desde Next.

Dos paneles de la misma cuenta comparten su sesion publicada. Para probar aislamiento inicia sesion con cuentas de Google diferentes. Cerrar la cuenta todavia no detiene TikTok ni revoca el control en otro dispositivo; esa politica corresponde al punto 4.

## Diagnóstico de fuentes externas

diagnostics.js se ejecuta antes de los motores y usa sintaxis ES5 para poder informar incluso si un script posterior no se puede ejecutar. Solo muestra texto con debug=1. live.js distingue enlace incompleto, conexión abierta, restauración del contenido, recepción de regalos, fallo de red y rechazo de sesión u origen (cierres 4401 y 4403).

El modo normal sigue mostrando solo la jarra. No se leen cookies ni sessionStorage en la escena: el enlace contiene toda la autorización de lectura.

## Por qué las escenas conservan HTML, CSS y JavaScript

El árbol y la jarra se abren como fuentes web independientes en LIVE Studio u OBS. No necesitan el menú, el catálogo ni navegación interna de la aplicación. Conservar sus documentos evita cargar el runtime de React y los estilos de la aplicación en esa fuente; no implica que HTML sea siempre más rápido que React.

Los motores actuales controlan nodos, animaciones, geometría y acumulación de regalos directamente. Convertir cada posición de la física en estado de React añadiría renders sin aportar una función al MVP. Reutilizar estos motores también permite servir la escena desde otro framework o un servidor estático, siempre que siga disponible el backend que recibe los eventos.

El panel manual ?panel=1 pertenece al documento de pruebas de cada motor. Se mantiene para probar efectos sin montar la aplicación y para poder trasladar una escena completa. No sustituye al panel /live, que sí está en React y administra la sesión de TikTok.

Los enlaces a las escenas usan a en lugar de next/link porque deben cargar un documento nuevo, con sus propios estilos y ciclo de vida. Para navegar entre / y /live se usa next/link.

## Tamaño y centrado de la fuente

La jarra usa un lienzo de 420 × 680 px. El recipiente conserva su tamaño, queda centrado y el rebose se limita a ese ancho. Configura la fuente de LIVE Studio con ese tamaño para evitar espacio transparente adicional en su marco.

Si la aplicación asigna un viewport más ancho o más alto, createViewport centra la escena y conserva sus proporciones. El árbol de 360 × 590 px y la jarra activan el centrado explícitamente con { center: true }. La opción predeterminada de createViewport sigue siendo center: false, para que otros diseños puedan conservar la alineación superior izquierda. Cada escena decide su alineación al crear el viewport. El tamaño del marco externo de LIVE Studio se configura en esa aplicación, no desde el HTML.

Las recomendaciones se muestran en la tarjeta de cada overlay, en su panel de pruebas y, para la jarra, junto a su configuración de LIVE Studio. Cada guía indica la resolución estándar y la alternativa 2× (árbol: 720 × 1180; jarra: 840 × 1360), con la instrucción de activar resolución personalizada y ajustar después el tamaño visual conservando la proporción.

En React, OverlayResolutionGuide calcula la alternativa a partir de size en los datos del catálogo. El panel autónomo la calcula a partir de size recibido en OverlayPanel.mount. Así, nuevos diseños heredan las recomendaciones sin escribir sus valores 2× a mano. Las fuentes limpias siguen mostrando únicamente la escena.

## Imágenes reales de los regalos

El backend conserva imageUrl cuando el evento de TikTok incluye la imagen. El puente live.js envía giftId, name e imageUrl a GiftJar.dropLiveGift, agrupando la cola por identificador e imagen en lugar de adivinar el icono a partir del nombre.

gifts.js conserva los seis iconos del panel manual y construye una apariencia independiente para cada regalo del LIVE. El motor guarda esa apariencia en el cuerpo físico para que se mantenga al rebosar; no registra todo el catálogo ni mezcla sus imágenes con los iconos de prueba.

El radio y el tamaño físico siguen siendo los mismos para todos los regalos. La imagen usa object-fit: contain, carga asíncrona y referrerPolicy: no-referrer. Solo se aceptan URLs HTTPS sin credenciales. Si falta la imagen o falla al cargar, se usa la caja local una sola vez, sin reintentar en bucle ni cambiar el número de regalos.

El botón de regalo de prueba y el panel ?panel=1 siguen siendo demostraciones locales. Para comprobar imágenes reales hace falta conectar un LIVE y recibir un regalo con su URL. Al abrir o reconectar una fuente, el servidor envía jar-state con cantidades agregadas por regalo e imagen. La fuente limpia su pila local y la reconstruye por lotes, sin duplicar el contenido de una conexión anterior. La disposición física puede variar entre ventanas. Los regalos siguientes se añaden normalmente. Vaciar mi jarra envía un estado vacío a todas las fuentes de esa sesión.

## Cómo repetir esta decisión en otra función

| Necesidad | Enfoque |
| --- | --- |
| Página, contenido público, navegación o metadatos | Ruta de Next y Server Components. |
| Formulario, selección, filtros o estado visible de la aplicación | Client Component con estado React. |
| HTTP, validación, cola de eventos o cálculo puro | Módulo independiente; un hook lo adapta a la interfaz si hace falta. |
| Fuente visual autónoma con animación y física | Escena independiente, con una API pequeña y pruebas propias. |

Si más adelante una escena necesita edición dentro de la aplicación, configuración compartida o composición con otros componentes, se puede migrar su estructura visual a React. Antes hay que cambiar el motor para que reciba un elemento raíz y exponga mount, operaciones y destroy. El componente obtiene la raíz con un ref y monta y destruye el motor desde un efecto. React controla el contenedor; el motor controla únicamente sus nodos internos. No se deben cargar los scripts actuales directamente dentro de React: hoy usan document, variables globales y ciclos de vida de documento completo.

No se anaden contextos globales, una libreria de estado o paquetes de contratos. Cada hook posee su conexion y sus recursos; los tipos validan los limites HTTP y WebSocket. La base es la autoridad para recuperar el enlace de cada cuenta.

## Guías y comprobación

La carpeta .agents/skills/vercel-react-best-practices/ de la raíz contiene una copia local de la guía de Vercel, con el documento compilado completo. La entrada se adapta para consultar ese documento sin depender de archivos de reglas separados. No es una instalación global. Next.js aporta además documentación de su versión instalada en node_modules/next/dist/docs/; consultar esa documentación antes de aplicar ejemplos de otras versiones.

Desde la raíz:

```powershell
npm run format:web
npm run format:web:check
npm run typecheck:web
npm test
npm run build
```

Las pruebas originales de escenas, física y puente de regalos usan solo Node. Las pruebas nuevas de la aplicación transpilan TypeScript con la dependencia del proyecto y verifican el protocolo, HTTP, reconexión y cierre de recursos. La compilación de Next verifica además los componentes y las rutas.

La compilación y las pruebas automatizadas no sustituyen una revisión visual en LIVE Studio ni una conexión a un LIVE real.
