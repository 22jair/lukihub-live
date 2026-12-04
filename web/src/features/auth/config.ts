export function getAppOrigin(): string {
  const url = new URL(process.env.APP_URL || 'http://localhost:3000');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('APP_URL debe ser el origen publico de la web, sin rutas.');
  }

  return url.origin;
}

export function getAuthConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    return null;
  }

  if (!publishableKey.startsWith('sb_publishable_')) {
    throw new Error('La web requiere una clave publishable de Supabase.');
  }

  const project = new URL(url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(project.hostname);

  if (
    (project.protocol !== 'https:' && !(local && project.protocol === 'http:')) ||
    project.username ||
    project.password ||
    project.pathname !== '/' ||
    project.search ||
    project.hash
  ) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL no es un origen valido.');
  }

  return { url: project.origin, publishableKey, origin: getAppOrigin() };
}
