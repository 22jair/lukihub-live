const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const ts = require('typescript');

// Ejecuta los módulos reales con sus importaciones. No sustituye sus implementaciones.
function createModuleLoader(browser = {}, modules = {}) {
  const context = vm.createContext({
    console,
    URL,
    URLSearchParams,
    TextDecoder,
    Blob,
    TextEncoder,
    AbortController,
    AbortSignal,
    Error,
    TypeError,
    setTimeout,
    clearTimeout,
    ...browser,
  });
  const cache = new Map();

  function load(filename) {
    filename = path.resolve(__dirname, filename);

    if (cache.has(filename)) {
      return cache.get(filename).exports;
    }

    const module = { exports: {} };
    cache.set(filename, module);
    const source = fs.readFileSync(filename, 'utf8');
    const result = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    const nativeRequire = createRequire(filename);

    function importModule(specifier) {
      if (Object.hasOwn(modules, specifier)) {
        return modules[specifier];
      }

      if (specifier.endsWith('.css')) {
        return { __esModule: true, default: {} };
      }

      if (specifier.startsWith('.')) {
        const target = path.resolve(path.dirname(filename), specifier);
        const file = ['.ts', '.tsx']
          .map((extension) => target + extension)
          .find((candidate) => fs.existsSync(candidate));

        if (file) {
          return load(file);
        }
      }

      return nativeRequire(specifier);
    }

    const initialize = vm.runInContext(
      `(function(exports, require, module, __filename, __dirname) {\n${result.outputText}\n})`,
      context,
      { filename },
    );
    initialize(module.exports, importModule, module, filename, path.dirname(filename));

    return module.exports;
  }

  return { load, context };
}

module.exports = { createModuleLoader };
