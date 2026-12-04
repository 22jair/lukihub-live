# TODO - LukiHub Live

## Decisiones aplicadas

- [x] Cada apertura o recarga de la jarra empieza vacía y recibe solo regalos nuevos.
- [x] Abrir una fuente no vacía las demás fuentes de la cuenta.
- [x] Una reconexión del mismo documento conserva su contenido visual, sin recuperar regalos del corte.
- [x] Cerrar sesión explícitamente detiene TikTok y revoca sus fuentes.
- [x] Un login nuevo de la misma cuenta reemplaza el anterior y requiere Conectar LIVE.
- [x] Mantener configuración y enlace permanente al cerrar, volver a entrar o reiniciar Node.

El detalle, las pruebas y los fallos parciales están en [docs/live-session-control.md](docs/live-session-control.md).

## Consulta pendiente: ¿seguir conservando regalos en RAM de Node?

Las fuentes nuevas piden replay=0: no descargan ni reconstruyen regalos anteriores. Node todavía conserva un acumulado por tipo e imagen para compatibilidad con clientes anteriores; no guarda transacciones ni posiciones físicas. Supabase no almacena regalos.

- [ ] Decidir si eliminar ese acumulado o limitar su retención. Abrir vacío mejora la carga del navegador pero no ahorra por sí solo esa memoria del backend.
- [ ] Medir RAM de Node, objetos físicos del navegador y carga con varias cuentas antes de decidir.
- [ ] Decidir si terminar el LIVE o pulsar Desconectar debe vaciar también las fuentes abiertas. Hoy no las vacía; el cierre de sesión o cambio de login retira el runtime, y el siguiente empieza vacío.
- [ ] Evaluar límite de cuentas recordadas por el controlador y despliegue con más de un proceso Node. El MVP usa un único proceso; su registro en RAM no se comparte entre réplicas.

### Ventaja y desventaja de abrir vacío

Evita descargar el historial y crear numerosos cuerpos físicos al abrir el enlace en LIVE Studio. El arranque es más ligero.

La recarga pierde el contenido visual; dos ventanas abiertas en momentos distintos pueden mostrar cantidades diferentes. Los regalos recibidos mientras una fuente estaba cerrada o sin conexión no se recuperan. No hay un total histórico sincronizado entre ventanas.

El botón Vaciar mi jarra sí limpia todas las fuentes conectadas de esa sesión y el acumulado de Node. Reiniciar Node elimina ese acumulado. El enlace permanente se conserva.
