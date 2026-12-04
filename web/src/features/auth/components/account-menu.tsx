import Link from 'next/link';
import { signOut } from '../actions';
import { getAuthState } from '../server';
import { SubmitButton } from './submit-button';
import styles from './auth.module.css';

export async function AccountMenu() {
  const state = await getAuthState();

  if (state.status !== 'authenticated') {
    return (
      <Link className={styles.loginLink} href="/login" prefetch={false}>
        Iniciar sesión
      </Link>
    );
  }

  return (
    <div className={styles.account} aria-label="Tu cuenta de LukiHub">
      <span className={styles.avatar} aria-hidden="true">
        {state.user.displayName.charAt(0).toUpperCase()}
      </span>
      <div className={styles.identity}>
        <span className={styles.name}>{state.user.displayName}</span>
        <span className={styles.email}>{state.user.email}</span>
      </div>
      <form action={signOut}>
        <SubmitButton className={styles.signOut} pendingLabel="Cerrando…">
          Cerrar sesión
        </SubmitButton>
      </form>
    </div>
  );
}
