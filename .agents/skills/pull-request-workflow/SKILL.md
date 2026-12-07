---
name: pull-request-workflow
description: Publicar cambios de LukiHub Live en GitHub con un pull request nuevo por cada cambio o flujo. Usar al solicitar subir, publicar, abrir un PR o fusionar trabajo.
---

# Publicar mediante pull requests

## Estado local obligatorio

Antes de editar, parte de `main` actualizado y crea una rama propia con prefijo `codex/` para el cambio. Todo archivo modificado, commit y publicación debe quedar en esa rama; nunca trabajes ni dejes cambios sin commit en `main`.

Al terminar, verifica que el PR apunte a `main`, cambia la copia local de vuelta a `main`, actualízala con `origin/main` y comprueba que `git status` esté limpio. Si existen cambios locales previos del usuario, guárdalos en un stash recuperable antes de sincronizar, sin eliminarlos.

1. Agrupa los archivos y commits de un solo cambio o flujo en una rama propia basada en `main`.
2. Antes de publicar, verifica que cada feature o flujo nuevo tenga documentación en el repositorio. Actualiza la guía existente o crea una en `docs/`, y enlázala desde el README o índice correspondiente para que sea fácil encontrarla.
3. Documenta propósito, uso, configuración, recorrido del flujo, errores relevantes y comprobaciones. Incluye diagramas Mermaid cuando permitan explicar arquitectura, decisiones, secuencias entre componentes o cambios de estado; mantenlos alineados con el código. Para un cambio tan simple que un diagrama no aporte claridad, explica el flujo en texto.
4. Incluye la documentación y sus diagramas en el mismo PR que implementa la feature o el flujo. Si cambia un flujo documentado, actualiza también su guía y los diagramas afectados. En la descripción del PR enlaza la documentación y señala las verificaciones pendientes.
5. Publica esa rama y abre un PR nuevo hacia `main`. Usa un PR existente solo para revisiones del mismo cambio.
6. Verifica el alcance del PR y comparte su enlace. Fusiona únicamente cuando el usuario lo pida.
