# LukiHub Live - MVP

Árbol de la comunidad y jarra de regalos. Web en Next.js/React; backend Node para eventos de TikTok y WebSocket. El piloto usa una PC y un único proceso Node. La guía ../lukihub-live-basic/ permanece intacta.

## Iniciar

Requiere Node.js 22.12 o posterior. Desde la raíz:

```powershell
npm install
npm run setup:live
```

Configurar web/.env.local a partir de web/.env.example con la URL y clave publishable de Supabase y APP_URL=http://localhost:3000. El secreto OAuth de Google se configura solo en Supabase. setup:live genera el mismo LIVE_CONTROL_SECRET privado en web y backend; no se sube a Git.

En dos terminales:

```powershell
npm run dev:backend
```

```powershell
npm run dev:web
```

Abrir http://localhost:3000/login, continuar con Google y entrar a Mi estudio en /panel. Aplicar las migraciones pendientes de supabase/migrations/ en orden al proyecto de pruebas. En Supabase, autorizar APP_URL/auth/callback. Google usa el callback HTTPS de Supabase.

## Flujo actual

Para configurar y probar la fuente de audio de stickers del chat, consulta [Sonidos de emotes](docs/emote-sounds.md).

1. **Login y sesión:** Google mediante Supabase, cookies HttpOnly y validación de identidad en Next. La cuenta puede compartirse con LukiHub principal, aunque cada dominio requiere su integración.
2. **Configuración:** guardar el usuario de TikTok por cuenta. Guardar no conecta TikTok. Los pagos y la personalización quedan para etapas posteriores.
3. **Enlace permanente:** copiar una vez la URL privada de la jarra en LIVE Studio. No depende de cookies, puede abrirse en incógnito y permanece tras logout, nuevo login o reinicio del backend. Cambiar de dominio sí cambia el origen de la URL.
4. **Control de sesiones:** cerrar sesión detiene TikTok y revoca sus sockets. Un login nuevo en otro dispositivo reemplaza el anterior y requiere pulsar Conectar LIVE. Cerrar una pestaña no equivale a cerrar sesión. La cuenta principal de LukiHub no se cierra globalmente.
5. **Jarra ligera al abrir:** cada ventana nueva o recarga comienza en cero, sin transferir el historial. Una reconexión del mismo documento conserva sus regalos locales, pero no recupera regalos del corte. Abrir otra jarra no limpia la anterior.

El navegador envía comandos autenticados a Next. Next verifica la sesión vigente y firma órdenes privadas a Node; el navegador no recibe claves de control. La fuente solo resuelve sus credenciales de lectura y recibe eventos por WebSocket.

Supabase guarda configuración, enlace y estado de sesión; no guarda regalos. Node aún conserva cantidades agregadas en RAM para compatibilidad, pero las fuentes nuevas no las solicitan. La decisión sobre eliminar esa retención está en [TODO.md](TODO.md).

## Documentación

| Documento                                                    | Contenido                                                      |
| ------------------------------------------------------------ | -------------------------------------------------------------- |
| [docs/live-session-control.md](docs/live-session-control.md) | Flujo vigente, errores parciales y pruebas en dos navegadores. |
| [docs/permanent-jar-links.md](docs/permanent-jar-links.md)   | Enlace estable y permisos de lectura.                          |
| [web/README.md](web/README.md)                               | React, rutas, responsabilidades y escenas autónomas.           |
| [backend/README.md](backend/README.md)                       | Archivos, eventos y API interna.                               |
| [supabase/README.md](supabase/README.md)                     | Migraciones y pruebas de permisos.                             |

## Fuentes de LIVE Studio

| Fuente | URL                                                      | Tamaño recomendado                 |
| ------ | -------------------------------------------------------- | ---------------------------------- |
| Árbol  | http://127.0.0.1:3000/overlays/arbol-navideno/index.html | 360 × 590; más nitidez: 720 × 1180 |
| Jarra  | Copiar el enlace personal desde /panel/overlays/jarra     | 420 × 680; más nitidez: 840 × 1360 |

Cada escena mantiene ?panel=1 para sus pruebas manuales. La jarra solo abre WebSocket con live=1 y credenciales válidas. Vaciar mi jarra limpia todas las fuentes conectadas de esa sesión.

Si falla una fuente, abrir el diagnóstico desde /panel/overlays/jarra. Con debug=1 informa de conexión, enlace inválido y origen rechazado. El enlace normal muestra solo la jarra.

## Límites del piloto

- Los servidores y el WebSocket están configurados para localhost. Para usar celular, otra PC o publicar, configurar dominio, red y HTTPS/WSS para ambos servicios. Esta rama no despliega el proyecto.
- Después de reiniciar Node, preparar el panel y conectar TikTok otra vez. La fuente reintenta con la misma URL.
- Si TikTok termina o se desconecta, el panel informa del estado. Volver a pulsar Conectar; no se reconecta al proveedor automáticamente.
- Si Node no confirma un logout, la web muestra el fallo y conserva la sesión para reintentar. Una fuente existente puede recibir hasta que llegue la orden; no hay transacción distribuida.
- Hasta 100 sesiones temporales en RAM. Sin sockets ni actividad caducan después de cinco minutos, revisados cada minuto. Una fuente abierta mantiene su sesión.
- El conector TikTok es no oficial y puede requerir SIGN_API_KEY en backend/.env. Google identifica la cuenta de LukiHub y no autentica el proveedor de eventos TikTok.
- Se aceptan hasta 10000 regalos por evento. La física y las imágenes siguen consumiendo recursos a medida que se acumulan objetos; abrir vacío no equivale a un límite de CPU o memoria medido.

## Comprobar

```powershell
npm test
npm run typecheck:web
npm run format:backend:check
npm run format:web:check
npm run build
```

Los tests usan proveedores simulados y no requieren un LIVE. Las pruebas SQL usan roles reales y ROLLBACK. Hace falta validar manualmente Google, TikTok y LIVE Studio; seguir [docs/live-session-control.md](docs/live-session-control.md).
