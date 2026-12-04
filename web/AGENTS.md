<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Reglas de la web de LukiHub Live

- Leer y aplicar [Vercel React Best Practices](../.agents/skills/vercel-react-best-practices/SKILL.md); la copia local contiene la guía completa en su AGENTS.md.
- Consultar [README.md](README.md) antes de migrar escenas o crear nuevas funciones.
- app/ compone rutas y metadatos; components/ comparte estructura visual; features/ reúne cada función con sus componentes, datos y lógica.
- Mantener Server Components por defecto. Usar use client solo para estado, eventos o APIs del navegador.
- Usar React para formularios y estado de la aplicación; no modificar sus nodos con querySelector, innerHTML o textContent.
- Cada efecto que abra sockets o cree temporizadores debe devolver su limpieza. Cancelar las solicitudes al desmontar.
- Conservar los overlays de public/ como documentos autónomos mientras solo necesiten animación y una fuente web. No envolver HTML en un iframe solo para llamarlo React.
- Si una escena migra, React y el motor no deben escribir sobre los mismos nodos. El motor debe exponer montaje, operaciones y destrucción antes de integrarse mediante un ref y un efecto.
- Formatear con npm run format:web. Comprobar npm run typecheck:web, npm test y npm run build desde la raíz.
