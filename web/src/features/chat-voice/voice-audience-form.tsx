'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';
import {
  AUDIENCE_GROUPS,
  audienceGroups,
} from '../../../public/shared/live-audience.mjs';
import { AudienceFields, useAudienceEditor } from '../audience/audience-fields';
import { saveChatVoiceAudience } from './settings-actions';
import styles from './chat-voice.module.css';
export function VoiceAudienceForm({
  voiceKey,
  command,
  label,
  avatar,
  initialRule,
  onPending,
}: {
  voiceKey: string;
  command: string;
  label: string;
  avatar: string;
  initialRule: AudienceRule | null;
  onPending: () => void;
}) {
  const editor = useAudienceEditor(initialRule ?? undefined);
  const [saved, setSaved] = useState(initialRule);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ message: '', error: false });
  const changed =
    editor.rule?.audience !== saved?.audience ||
    editor.rule?.minimumFanLevel !== saved?.minimumFanLevel;
  const audienceLabel =
    saved?.audience === 'public'
      ? 'Público'
      : saved
        ? audienceGroups(saved.audience)
            .map((group) => AUDIENCE_GROUPS[group])
            .join(', ')
        : 'Audiencia no disponible';
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor.rule || !changed || saving) return;
    setSaving(true);
    setFeedback({ message: '', error: false });
    try {
      const result = await saveChatVoiceAudience(editor.rule, voiceKey);
      if (result.status !== 'error') {
        setSaved(result.rule);
        if (result.status === 'pending') onPending();
      }
      setFeedback({ message: result.message, error: result.status === 'error' });
    } catch {
      setFeedback({ message: 'No se pudo guardar la audiencia.', error: true });
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className={styles.voiceItem}>
      <summary>
        <span>
          <img className={styles.voiceAvatar} src={avatar} alt="" aria-hidden="true" />
          <strong>{label}</strong>
          <code>!{command}</code>
        </span>
        <small>{audienceLabel}</small>
      </summary>
      <form className={styles.audience} onSubmit={save}>
        {initialRule ? (
          <>
            <AudienceFields
              editor={editor}
              legend={'Quién puede usar !' + command}
              publicHint={'Cualquier espectador puede usar !' + command + '.'}
              disabled={saving}
            />
            <button
              type="submit"
              className="secondary-link"
              disabled={!editor.valid || !changed || saving}
            >
              {saving ? 'Guardando…' : 'Guardar audiencia de !' + command}
            </button>
          </>
        ) : (
          <p role="alert">No pudimos cargar la audiencia. Recarga la página.</p>
        )}
        {feedback.message && (
          <p role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>
        )}
      </form>
    </details>
  );
}
