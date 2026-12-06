/* ES5 para informar también cuando un motor embebido no logra ejecutar la escena. */
(function () {
  if (!/(?:^|[?&])debug=1(?:&|$)/.test(location.search)) {
    window.JarDiagnostics = { set: function () {} };
    return;
  }

  var output = document.createElement('output');
  output.setAttribute('role', 'status');
  output.style.cssText =
    'position:fixed;top:8px;left:8px;right:8px;z-index:9999;' +
    'padding:12px;background:#111;color:#fff;border:1px solid #aaa;' +
    'font:14px/1.5 Arial,sans-serif;white-space:normal;overflow-wrap:anywhere';
  document.body.appendChild(output);

  function set(message) {
    if (output.textContent !== message) output.textContent = message;
  }

  window.JarDiagnostics = { set: set };
  window.addEventListener('error', function () {
    set('Error de JavaScript en la fuente. Recarga la fuente o actualiza LIVE Studio.');
  });
  set('Página cargada. Esperando al motor de la jarra.');
})();
