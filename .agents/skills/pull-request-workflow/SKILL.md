---
name: pull-request-workflow
description: Publicar cambios de LukiHub Live en GitHub con un pull request nuevo por cada cambio o flujo. Usar al solicitar subir, publicar, abrir un PR o fusionar trabajo.
---

# Publicar mediante pull requests

1. Agrupa los archivos y commits de un solo cambio o flujo en una rama propia basada en `main`.
2. Antes de publicar, verifica que cada feature o flujo nuevo tenga documentación en el repositorio. Actualiza la guía existente o crea una en `docs/`, y enlázala desde el README o índice correspondiente para que sea fácil encontrarla.
3. Documenta propósito, uso, configuración, recorrido del flujo, errores relevantes y comprobaciones. Incluye diagramas Mermaid cuando permitan explicar arquitectura, decisiones, secuencias entre componentes o cambios de estado; mantenlos alineados con el código. Para un cambio tan simple que un diagrama no aporte claridad, explica el flujo en texto.
4. Incluye la documentación y sus diagramas en el mismo PR que implementa la feature o el flujo. Si cambia un flujo documentado, actualiza también su guía y los diagramas afectados. En la descripción del PR enlaza la documentación y señala las verificaciones pendientes.
5. Publica esa rama y abre un PR nuevo hacia `main`. Usa un PR existente solo para revisiones del mismo cambio.
6. Verifica el alcance del PR y comparte su enlace. Fusiona únicamente cuando el usuario lo pida.
