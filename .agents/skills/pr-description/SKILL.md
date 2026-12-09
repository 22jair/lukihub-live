---
name: pr-description
description: Redactar y revisar descripciones de Pull Requests de LukiHub Live con una estructura clara, verificable y orientada al caso de uso.
---

# Descripciones de Pull Request

Usa esta skill cada vez que se cree o actualice un Pull Request del proyecto.

La descripción debe contener exactamente estas secciones principales, en este orden:

## Resumen

Explica qué problema se detectó, cuál es el caso de uso y qué resultado busca el cambio. Debe ser comprensible sin leer el diff.

## Implementación

Describe los cambios relevantes que se agregan, modifican o eliminan. Explica decisiones de arquitectura y límites importantes. Incluye un diagrama Mermaid cuando ayude a entender relaciones, flujo de datos, estados o aislamiento entre componentes; no agregues diagramas decorativos.

## Pruebas

Lista los comandos ejecutados, las pruebas automatizadas y sus resultados. Distingue claramente entre pruebas exitosas, fallos introducidos por el cambio y bloqueos preexistentes.

No uses una descripción genérica basada solo en archivos modificados. Enlaza la documentación del repositorio cuando el flujo tenga una guía asociada y menciona cualquier verificación pendiente antes del merge.
