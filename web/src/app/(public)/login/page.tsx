import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { signInWithGoogle, signOut } from '../../../features/auth/actions';
import { getAuthState } from '../../../features/auth/server';
import { SubmitButton } from '../../../features/auth/components/submit-button';
import styles from '../../../features/auth/components/auth.module.css';

import { studioDestination } from '../../../features/studio/routes';

export const metadata: Metadata = {
  title: 'Iniciar sesión',
  robots: { index: false, follow: false },
};

interface LoginPageProps {
  searchParams: Promise<{ error?: string; state?: string; next?: string }>;
}

const messages: Record<string, string> = {
  'session-replaced':
    'Tu sesión de Live se cerró o se abrió en otro dispositivo. Continúa con Google para tomar el control nuevamente.',
  'live-unavailable':
    'Tu cuenta está lista, pero no pudimos preparar Live. Comprueba el backend y vuelve a entrar al panel.',
  configuration: 'El acceso con Google todavía no está configurado.',
  signin: 'No pudimos iniciar el acceso con Google. Vuelve a intentarlo.',
  callback:
    'No se completó el acceso. El enlace pudo vencer o cancelarse. Intenta otra vez.',
  signout: 'No pudimos cerrar la sesión. Vuelve a intentarlo.',
  beta: 'LukiHub Live está en beta. Por ahora solo pueden entrar las cuentas invitadas.',
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [params, state] = await Promise.all([searchParams, getAuthState()]);
  const destination = studioDestination(params.next);
  const errorCode = typeof params.error === 'string' ? params.error : '';
  const signOutFailed = errorCode === 'signout';
  const reauthenticate =
    errorCode === 'session-replaced' || errorCode === 'live-unavailable';

  if (state.status === 'authenticated' && !signOutFailed && !reauthenticate) {
    redirect(destination);
  }

  const unavailable = state.status === 'unavailable';
  const unconfigured = state.status === 'unconfigured';
  const error =
    (Object.hasOwn(messages, errorCode) ? messages[errorCode] : '') ||
    (unavailable
      ? 'No pudimos verificar tu sesión. Comprueba tu conexión y vuelve a intentar.'
      : '') ||
    (unconfigured ? messages.configuration : '');

  return (
    <main className={`page-width ${styles.page}`}>
      <section className={styles.card} aria-labelledby="login-title">
        <p className="eyebrow">TU CUENTA DE LUKIHUB</p>
        <h1 className={styles.title} id="login-title">
          Tu comunidad empieza aquí.
        </h1>
        <p className={styles.description}>
          Estamos en beta y el acceso está disponible solo para cuentas invitadas.
          Continúa con tu cuenta de Google.
        </p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {errorCode === 'live-unavailable' ? (
          <a href={destination} className={styles.loginLink}>
            Reintentar Mi estudio
          </a>
        ) : null}
        {params.state === 'signed-out' && state.status === 'anonymous' ? (
          <p className={styles.notice} role="status">
            Cerraste tu sesión de LukiHub.
          </p>
        ) : null}
        {signOutFailed ? (
          <form action={signOut}>
            <SubmitButton className={styles.googleButton} pendingLabel="Cerrando sesión…">
              Reintentar cierre de sesión
            </SubmitButton>
          </form>
        ) : (
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={destination} />
            <SubmitButton
              className={styles.googleButton}
              pendingLabel="Abriendo Google…"
              disabled={unconfigured}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
                />
                <path
                  fill="#34A853"
                  d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.41 13.92a6 6 0 0 1 0-3.84V7.49H3.07a10 10 0 0 0 0 9.02l3.34-2.59Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.96c1.47 0 2.79.5 3.82 1.49l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z"
                />
              </svg>
              Continuar con Google
            </SubmitButton>
          </form>
        )}
        <p className={styles.footnote}>
          Esta es tu cuenta de LukiHub. La conexión con TikTok LIVE se configura por
          separado.
        </p>
      </section>
    </main>
  );
}
