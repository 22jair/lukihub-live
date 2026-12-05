(() => {
  'use strict';
  const id = new URLSearchParams(location.search).get('tree');
  if (id === null) return;
  const key = new URLSearchParams(location.hash.slice(1)).get('key');
  const status = document.getElementById('tree-source-status');

  async function loadTree() {
    if (
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ||
      !/^[0-9a-f]{64}$/.test(key || '')
    ) {
      throw new Error('Enlace inválido');
    }
    const response = await fetch(`/api/overlay-source/${id}/tree`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('No se pudo cargar el árbol');
    window.ModTree.applySettings(await response.json());
    status.hidden = true;
  }

  status.hidden = false;
  loadTree().catch(() => {
    status.textContent =
      'No se pudo cargar el árbol. Revisa el enlace en Mi estudio y recarga la fuente.';
  });
})();
