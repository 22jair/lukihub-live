# LukiHub Live — MVP

Solo el arbol de la comunidad y la jarra de regalos. El piloto funciona en una PC y admite sesiones independientes por pestaña o navegador. La guia ../lukihub-live-basic/ permanece intacta.

## Estructura minima

| Carpeta | Contenido |
| --- | --- |
| web/ | Aplicacion Next.js/React para catalogo y conexion; escenas autonomas HTML/CSS/JavaScript para LIVE Studio. |
| backend/ | Servidor Node, WebSocket, conexion con TikTok y boton de regalo de prueba. |

Incluye login con Google mediante Supabase Auth y guarda el usuario de TikTok por cuenta. Los pagos, la personalizacion de overlays y los enlaces permanentes se implementaran en las siguientes etapas.

La estructura de React y la justificacion de las escenas autonomas estan en [web/README.md](web/README.md). El mapa de archivos y el flujo de eventos del backend estan explicados en [backend/README.md](backend/README.md).

## Iniciar

Requiere Node.js 22.12 o posterior.

Desde lukihub-live/ instala una vez:

```powershell
npm install
```

En una terminal, desde la misma carpeta:

```powershell
npm run dev:backend
```

En otra terminal:

```powershell
npm run dev:web
```

Abre http://localhost:3000/login, pulsa Continuar con Google y accede a Conectar TikTok LIVE (/live). La ruta anterior /live.html redirige a /live. Cada pestaña crea su sesión. Ingresa el usuario de TikTok en vivo y utiliza Abrir mi jarra o copia Tu enlace para LIVE Studio. Abre esa jarra antes de enviar regalos de prueba.

## Login con Google: primera etapa

La web usa el mismo proyecto de Supabase que puede utilizar LukiHub principal. La identidad es el uid de Supabase Auth; no se crea una segunda cuenta ni una tabla de perfiles para este primer punto. Compartir el proyecto permite reutilizar las cuentas, pero no inicia sesion automaticamente en otros dominios: cada aplicacion necesita su integracion y sus URLs autorizadas.

Configura web/.env.local a partir de web/.env.example: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY y APP_URL. Solo se utiliza la clave publica; el secreto OAuth de Google permanece en el proveedor Google de Supabase. El archivo local esta excluido de Git.

En desarrollo, APP_URL=http://localhost:3000. En Supabase, Site URL debe tener ese origen y Redirect URLs debe incluir http://localhost:3000/auth/callback. En Google Cloud, registra el callback HTTPS de Supabase, no el callback de Next. Al publicar, configura APP_URL con el origen HTTPS de la web y autoriza sus correspondientes direcciones.

/login inicia OAuth con Google mediante PKCE. /auth/callback intercambia el codigo y vuelve a /live. Las cookies HttpOnly mantienen los tokens fuera de JavaScript del navegador. Proxy renueva la sesion; las paginas validan al usuario con getUser(). La cabecera muestra nombre y correo verificados. Cerrar sesion usa scope local: termina esta sesion de Supabase, sin cerrar las de otros dispositivos.

El acceso a la pagina /live requiere login. Este paso no vincula todavia las sesiones temporales del backend con la cuenta de Google ni detiene TikTok al cerrar sesion; eso corresponde al punto 4. La configuracion persistente se explica a continuacion; los enlaces permanentes corresponden al punto 3. Los overlays conservan sus URLs y su funcionamiento actual.

Prueba manual: entra a /login, inicia sesion con una cuenta de prueba autorizada en Google, verifica nombre y correo en la cabecera, recarga /live y cierra sesion. Intenta entrar otra vez a /live: debe volver a /login. Repite en otro navegador con otra cuenta. La compilacion y las pruebas con proveedores simulados no sustituyen este consentimiento real de Google.

## Configuracion de Live: segunda etapa

En /live, escribe tu usuario de TikTok y pulsa Guardar configuracion. Se guarda en Supabase asociado al uid autenticado, no a una pestana ni al dispositivo. Se recupera al recargar, cerrar sesion y volver a entrar con la misma cuenta. Dejar el campo vacio y guardar quita el usuario anterior.

Guardar y Conectar LIVE son acciones separadas: guardar no llama al backend de TikTok ni abre un LIVE. Puedes guardar aunque el backend de eventos este apagado. Si la configuracion no se pudo cargar, la pagina muestra un reintento en vez de presentar un formulario vacio que pueda sobrescribirla por error.

La migracion de supabase/migrations/ ya esta aplicada al proyecto de pruebas conectado. Para otro proyecto debe aplicarse antes. Las politicas RLS aislan cada fila por su propietario y no requieren una clave privada de servicio. El esquema y la prueba SQL que se revierte al finalizar estan en [supabase/README.md](supabase/README.md).

Prueba manual: guarda un usuario sin conectar TikTok, recarga /live y comprueba que permanece. Cierra sesion y vuelve con la misma cuenta: debe aparecer el mismo valor. Otra cuenta debe comenzar con su campo vacio y conservar sus propios cambios. Los enlaces y el ciclo de vida de las conexiones siguen siendo temporales hasta los puntos 3 y 4.

## Fuentes de LIVE Studio

| Fuente | URL | Tamano |
| --- | --- | --- |
| Arbol | http://127.0.0.1:3000/overlays/arbol-navideno/index.html | 360 x 590; mayor nitidez: 720 x 1180 |
| Jarra con eventos | Copiar el enlace personal desde /live; incluye la sesión y su clave de lectura. | 420 x 680; mayor nitidez: 840 x 1360 |

Cada overlay conserva su panel de pruebas con ?panel=1. El modo de prueba manual de la jarra no abre WebSocket: los regalos del backend solo llegan con live=1. Las ventanas que usan el mismo enlace reciben los mismos eventos y recuperan los regalos acumulados de esa sesión. Las posiciones físicas pueden variar entre ventanas. Otros enlaces pertenecen a otras sesiones y no reciben esos eventos. La URL genérica sin sesión no abre WebSocket.

## TikTok

El backend usa tiktok-live-connector y acepta las exportaciones moderna TikTokLiveConnection o anterior WebcastPushConnection. Se necesita verificar la version instalada y una conexion real antes de dar por validada la integracion.

Es un conector no oficial que depende de un proveedor de firma. Puede requerir una clave del proveedor: copia backend/.env.example a backend/.env y completa SIGN_API_KEY si corresponde. El conector de TikTok no usa las credenciales de Google; el login identifica al usuario de LukiHub en la web.

El contador de rachas se toma al finalizar, sin sumar sus actualizaciones acumuladas. Los regalos se deduplican con su identificador y se envian por WebSocket a la jarra. Un paquete sin identificador o tipo de regalo reconocible se omite para evitar cantidades falsas. Los regalos del LIVE conservan la URL de imagen que envía TikTok y la jarra la muestra directamente, también al rebosar. Si falta una URL HTTPS válida o la imagen falla al cargar, usa un icono local de caja sin alterar la cantidad. Los botones de simulación y el panel manual mantienen los iconos de muestra; no representan una transacción real.

## Sesiones por navegador

1. Abre /live en una pestaña y conecta una cuenta de TikTok.
2. Abre su enlace personal de jarra y prueba un regalo.
3. Abre otra pestaña nueva o un navegador distinto, conecta otra cuenta y abre su jarra.
4. Cada jarra recibe solo los regalos de su sesión. Cambiar o desconectar una cuenta no modifica la otra.

Las credenciales se guardan en sessionStorage: una recarga conserva la sesión. Duplicar una pestaña puede copiar ese almacenamiento y compartir la misma sesión; para una sesión independiente usa una pestaña nueva sin duplicarla. El enlace de la jarra se puede usar en LIVE Studio aunque sea otro navegador: identifica explícitamente qué sesión observar y no depende de cookies.

Las sesiones son anónimas y se guardan solo en memoria del backend. Reiniciarlo invalida los enlaces: recarga el panel y copia el nuevo. Al cerrar todas las ventanas de una sesión, se libera después de cinco minutos sin actividad, revisados una vez por minuto. Una jarra abierta mantiene su sesión aunque cierres el panel. Hay un límite de 100 sesiones en memoria para este piloto; no representa una capacidad de carga medida.

## Si una fuente externa aparece vacía

El enlace nuevo lleva session y token en la consulta de la URL, sin depender del fragmento #. Se siguen aceptando los enlaces antiguos con fragmento. La clave es únicamente de lectura; nunca copies la clave de control a una fuente.

1. Recarga /live, conecta de nuevo si el backend reinició y copia Tu enlace para LIVE Studio.
2. Reemplaza la URL anterior de la fuente y actualízala. Usa un tamaño de 420 x 680.
3. El enlace recupera los regalos acumulados mientras el backend conserva la sesión.
4. Para diagnosticar, abre Abrir diagnóstico de la fuente y copia esa URL en LIVE Studio. El texto aparece solo en ese modo: confirma si la página ejecutó sus scripts, si conectó al backend y si el enlace venció o el origen fue rechazado.
5. Cuando funcione, vuelve al enlace normal para mostrar únicamente la jarra.

Esta configuración usa localhost: LIVE Studio y ambos servidores deben estar en la misma PC. Las pruebas automatizadas verifican fuentes independientes y orígenes opacos, pero no controlan el navegador real de LIVE Studio.

## Limites del piloto

- Servidores enlazados a 127.0.0.1: esta configuracion es para una PC local. La web usa el puerto 3000 y el backend el 4100. Las claves separan las sesiones, pero el login de la web aun no autoriza las sesiones de la API de TikTok. La asociacion al usuario corresponde al punto 4 y todavia no hay una configuracion de despliegue publico.
- Si TikTok se desconecta, el panel muestra el estado; se debe volver a pulsar Conectar. Los overlays reintentan su conexion con el backend automaticamente.
- El contenido de cada jarra se conserva en memoria del backend mientras exista su sesión. Al abrir o reconectar una fuente se recuperan sus cantidades e imágenes. Reiniciar el backend o vencer la sesión elimina ese contenido. Vaciar mi jarra lo borra de todas las fuentes de esa sesión.
- Solo se aceptan eventos de hasta 10000 regalos por paquete. El dibujo se procesa por lotes para no lanzar toda la animacion de golpe. La cantidad de objetos acumulados sigue afectando al rendimiento y requiere medicion durante el piloto.

## Comprobar

```powershell
npm test
npm run test:backend
npm run typecheck:web
npm run format:web:check
npm run build
```

Las pruebas originales de eventos, del puente de la jarra y de los motores existentes usan solo Node. Las pruebas nuevas del panel y del transporte usan TypeScript y React instalados con npm install. El formato y la compilacion tambien requieren esas dependencias.

La conexion con TikTok requiere una prueba en un LIVE real. La compilacion y las pruebas automatizadas no validan al proveedor externo ni sustituyen la revision visual en LIVE Studio.
