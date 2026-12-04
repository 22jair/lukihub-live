# TODO - LukiHub Live

## Consulta pendiente: memoria e historial de la jarra

- [ ] Decidir: **¿la jarra debe conservar los regalos en memoria de Node para reconstruirlos al abrir su enlace, o debe comenzar vacía y mostrar solo los regalos nuevos?**

La decisión sigue abierta. Por ahora se mantiene el comportamiento actual; este documento no cambia el código.

### Comportamiento actual

- Supabase conserva la configuración, el enlace permanente y su asociación con las credenciales temporales del backend.
- Node conserva en RAM un acumulado por tipo de regalo e imagen, con sus cantidades. No guarda cada evento individual ni la posición física de cada regalo.
- Al abrir el mismo enlace, incluso en incógnito o LIVE Studio, el backend envía ese acumulado y el navegador reconstruye la jarra.
- El navegador mantiene sus propios objetos, posiciones y animaciones en memoria.
- Terminar el LIVE o pulsar Desconectar todavía no vacía la jarra. Se vacía con Vaciar mi jarra, al perderse la sesión temporal o al reiniciar el backend.

### Caso de uso por evaluar: abrir una jarra vacía

Un usuario inicia o retoma su transmisión y abre el enlace permanente en LIVE Studio. La sesión del backend todavía conserva regalos anteriores. En lugar de reconstruirlos todos, podría preferir empezar con una jarra vacía y recibir solo los regalos que lleguen desde ese momento.

Esto evitaría descargar el acumulado y crear de golpe numerosos objetos físicos en el navegador. Puede reducir el tiempo de inicio, la memoria del navegador y el trabajo de renderizado al abrir la fuente.

**Desventajas:** al recargar o reconectar se perdería el contenido visual previo. Dos ventanas abiertas en momentos diferentes podrían mostrar cantidades distintas. Los regalos recibidos mientras la fuente estaba cerrada no aparecerían después. Habría que decidir si eso es aceptable durante un mismo LIVE.

**Importante para evaluar memoria:** abrir la fuente vacía no reduce por sí solo la RAM de Node si el backend continúa manteniendo su acumulado. Para ahorrar también esa memoria habría que dejar de acumular, limitar la retención o limpiar el estado con una regla explícita. El consumo del acumulado de Node depende de los tipos e imágenes diferentes; el de la física del navegador depende de los objetos representados. Medirlos por separado antes de decidir.

### Alternativas y consecuencias

| Alternativa | Ventaja | Desventaja |
| --- | --- | --- |
| Conservar el acumulado actual en Node | Recupera la jarra tras recargas y mantiene sincronizadas las fuentes de la sesión. | Usa RAM por sesión y requiere transferir y representar el acumulado al abrir. Se pierde al reiniciar Node. |
| Empezar vacía en cada fuente y mostrar solo eventos nuevos | Inicio más ligero, sin reconstrucción del acumulado. | Recargas y cortes pierden el contenido visual; distintas ventanas pueden divergir. Ahorrar RAM en Node exige cambiar también su retención. |
| Vaciar al comenzar un LIVE nuevo y conservar dentro del mismo LIVE | Evita arrastrar regalos de otra transmisión y permite recuperar cortes temporales. | Requiere identificar un LIVE nuevo y distinguirlo de una reconexión. Sigue conservando estado durante la transmisión. |

### Preguntas antes de implementar

- [ ] ¿Vacía significa solo una fuente nueva o vaciar la sesión compartida? Abrir un enlace no debería borrar por accidente lo que muestran otras fuentes.
- [ ] ¿Una recarga de LIVE Studio debe recuperar el contenido o empezar de cero?
- [ ] ¿Al confirmar TikTok que terminó el LIVE se vacía la jarra? Distinguir ese evento de un corte de red o una desconexión temporal.
- [ ] ¿Se necesita un límite de retención o basta con limpiar entre transmisiones?
- [ ] Medir RAM del backend, tamaño del estado transferido y carga de la física del navegador con varias cuentas y transmisiones prolongadas.
- [ ] Probar la política elegida con dos fuentes, incógnito, recargas, cortes de red y reinicio del backend. El enlace permanente debe conservarse.

## Siguiente etapa: ciclo de vida de la conexión

- [ ] Detener TikTok al cerrar sesión explícitamente.
- [ ] Al iniciar sesión desde otro navegador o dispositivo, detener la conexión anterior y exigir Conectar LIVE para reactivarla.
- [ ] Mantener la configuración y el enlace permanente al aplicar esas reglas.

El flujo implementado y sus límites están en [docs/permanent-jar-links.md](docs/permanent-jar-links.md).
