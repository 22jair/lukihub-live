'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';
import { homeroSimpson, paisanaJacinta } from '../../../public/shared/chat-voices.mjs';
import { AudienceFields, useAudienceEditor } from '../audience/audience-fields';
import { studioConnections } from '../studio/routes';
import studio from '../studio/studio.module.css';
import type { ReadingMode } from './comments';
import { createVoicePlayer } from './player';
import { saveChatVoiceAudience } from './settings-actions';
import { useChatReader } from './use-chat-reader';
import styles from './chat-voice.module.css';

const autoVoice = '';
const fishPreviewStatus = 'Preparando y reproduciendo la prueba de Fish Audio…';

function getVoiceError(error: string) {
  if (error === 'fish-audio-not-configured') {
    return 'Falta configurar FISH_AUDIO_API_KEY en el servidor de LukiHub.';
  }
  if (error === 'fish-audio-failed') {
    return 'No pudimos reproducir !vpj. Revisa la clave de Fish Audio o vuelve a intentar en unos segundos.';
  }
  if (error === 'not-allowed') {
    return 'El navegador bloqueó el audio. Pulsa Probar voz y vuelve a activar la lectura.';
  }
  return 'No se pudo reproducir la voz. Prueba otra voz o revisa la salida de audio.';
}

export function ChatVoicePanel({
  initialAudience,
  initialPjAudience,
  initialHsAudience,
}: {
  initialAudience: AudienceRule | null;
  initialPjAudience: AudienceRule | null;
  initialHsAudience: AudienceRule | null;
}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[] | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [voice, setVoice] = useState(autoVoice);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(100);
  const [mode, setMode] = useState<ReadingMode>('command');
  const [error, setError] = useState('');
  const [previewStatus, setPreviewStatus] = useState('');
  const [fishPhrase, setFishPhrase] = useState('hola ari');
  const [sendingToSource, setSendingToSource] = useState(false);
  const [savedAudience, setSavedAudience] = useState(initialAudience);
  const [savingAudience, setSavingAudience] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState({ message: '', error: false });
  const [last, setLast] = useState<{ text: string; username: string } | null>(null);
  const player = useRef<ReturnType<typeof createVoicePlayer> | null>(null);
  const stopReader = useRef<(() => void) | null>(null);
  const audienceEditor = useAudienceEditor(initialAudience ?? undefined);
  const pjEditor = useAudienceEditor(initialPjAudience ?? undefined);
  const [savedPjAudience, setSavedPjAudience] = useState(initialPjAudience);
  const [pjFeedback, setPjFeedback] = useState('');
  const hsEditor = useAudienceEditor(initialHsAudience ?? undefined);
  const [savedHsAudience, setSavedHsAudience] = useState(initialHsAudience);
  const [hsFeedback, setHsFeedback] = useState('');
  const pjChanged =
    pjEditor.rule?.audience !== savedPjAudience?.audience ||
    pjEditor.rule?.minimumFanLevel !== savedPjAudience?.minimumFanLevel;
  const hsChanged =
    hsEditor.rule?.audience !== savedHsAudience?.audience ||
    hsEditor.rule?.minimumFanLevel !== savedHsAudience?.minimumFanLevel;
  const draftAudience = audienceEditor.rule;
  const audienceChanged =
    draftAudience?.audience !== savedAudience?.audience ||
    draftAudience?.minimumFanLevel !== savedAudience?.minimumFanLevel;
  const settings = {
    voice:
      voices?.find((item) => item.voiceURI === voice) ??
      voices?.find((item) => /^(es-pe|es-419)$/i.test(item.lang)) ??
      voices?.find((item) => item.default) ??
      voices?.[0],
    volume: volume / 100,
    rate,
  };
  const reader = useChatReader({
    readComment: (comment) => player.current?.enqueue(comment, mode, settings),
    clearAudio: () => player.current?.clear(),
  });

  useEffect(() => {
    const synthesis = window.speechSynthesis;
    const available = Boolean(
      synthesis && typeof SpeechSynthesisUtterance === 'function',
    );
    setSupported(available);
    if (!available) return;
    function loadVoices() {
      setVoices(synthesis.getVoices().filter((item) => /^es(?:-|$)/i.test(item.lang)));
    }
    loadVoices();
    synthesis.addEventListener('voiceschanged', loadVoices);
    const activePlayer = createVoicePlayer({
      synthesis,
      onRead: setLast,
      onPreviewEnd: () => setPreviewStatus('Prueba de voz completada.'),
      onError: (reason) => {
        stopReader.current?.();
        setPreviewStatus('');
        setError(getVoiceError(reason));
      },
    });
    player.current = activePlayer;
    return () => {
      synthesis.removeEventListener('voiceschanged', loadVoices);
      activePlayer.clear();
      player.current = null;
    };
  }, []);

  function toggleReader() {
    setError('');
    setPreviewStatus('');
    if (reader.enabled) {
      reader.stop();
      return;
    }
    player.current?.clear();
    stopReader.current = reader.stop;
    setLast(null);
    reader.start();
  }

  async function sendFishToSource() {
    setSendingToSource(true);
    setError('');
    setPreviewStatus('');
    try {
      const response = await fetch('/api/chat-voice/pj', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: fishPhrase.trim().replace(/\s+/g, ' '),
          source: true,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 409) {
        setError('Abre el enlace privado de Sonidos en LIVE Studio y vuelve a probar.');
      } else if (response.status === 503) {
        setError(getVoiceError('fish-audio-not-configured'));
      } else if (!response.ok) {
        setError(
          'No se pudo enviar la prueba. Revisa la frase o vuelve a intentar en unos segundos.',
        );
      } else {
        setPreviewStatus('Prueba de !vpj enviada a la fuente de Sonidos.');
      }
    } catch {
      setError('No se pudo conectar con la fuente de Sonidos.');
    } finally {
      setSendingToSource(false);
    }
  }

  async function saveAudience(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draftAudience || !audienceChanged || savingAudience) return;
    setSavingAudience(true);
    setSaveFeedback({ message: '', error: false });
    try {
      const result = await saveChatVoiceAudience(draftAudience);
      if (result.status !== 'error') {
        setSavedAudience(result.rule);
        if (result.status === 'pending') reader.stop();
      }
      setSaveFeedback({ message: result.message, error: result.status === 'error' });
    } catch {
      setSaveFeedback({
        message: 'No pudimos guardar la audiencia. Intenta otra vez.',
        error: true,
      });
    } finally {
      setSavingAudience(false);
    }
  }

  async function savePjAudience(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pjEditor.rule || !pjChanged || savingAudience) return;
    setSavingAudience(true);
    setPjFeedback('');
    try {
      const result = await saveChatVoiceAudience(pjEditor.rule, paisanaJacinta.key);
      if (result.status !== 'error') {
        setSavedPjAudience(result.rule);
        if (result.status === 'pending') reader.stop();
      }
      setPjFeedback(result.message);
    } catch {
      setPjFeedback('No se pudo guardar la audiencia de !vpj.');
    } finally {
      setSavingAudience(false);
    }
  }
  async function saveHsAudience(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hsEditor.rule || !hsChanged || savingAudience) return;
    setSavingAudience(true);
    setHsFeedback('');
    try {
      const result = await saveChatVoiceAudience(hsEditor.rule, homeroSimpson.key);
      if (result.status !== 'error') {
        setSavedHsAudience(result.rule);
        if (result.status === 'pending') reader.stop();
      }
      setHsFeedback(result.message);
    } catch {
      setHsFeedback('No se pudo guardar la audiencia de !vhs.');
    } finally {
      setSavingAudience(false);
    }
  }

  return (
    <div className={styles.grid}>
      <section className={studio.card} aria-labelledby="lectura-chat">
        <h2 id="lectura-chat">Lectura en directo</h2>
        <div className={styles.status} data-active={reader.reading} role="status">
          {reader.status}
        </div>
        <div className={styles.field}>
          <label htmlFor="chat-reading-mode">Qué leer</label>
          <select
            id="chat-reading-mode"
            value={mode}
            onChange={(event) => {
              player.current?.clear();
              setMode(event.target.value === 'all' ? 'all' : 'command');
            }}
          >
            <option value="command">Solo comandos !voz, !vpj o !vhs</option>
            <option value="all">Todo el chat</option>
          </select>
          <p>
            {mode === 'command'
              ? 'En TikTok, escribe !voz para la voz del navegador, !vpj para la Paisana Jacinta o !vhs para Homero Simpson.'
              : 'Se omiten enlaces comunes, otros comandos y mensajes repetidos.'}
          </p>
        </div>
        {initialAudience ? (
          <form className={styles.audience} onSubmit={saveAudience}>
            <AudienceFields
              editor={audienceEditor}
              legend="De quién se leen los mensajes"
              publicHint="Se pueden leer mensajes de cualquier espectador."
              disabled={savingAudience}
            />
            <button
              type="submit"
              className="secondary-link"
              disabled={!audienceEditor.valid || !audienceChanged || savingAudience}
            >
              {savingAudience ? 'Guardando…' : 'Guardar audiencia'}
            </button>
            {saveFeedback.message && (
              <p role={saveFeedback.error ? 'alert' : 'status'}>{saveFeedback.message}</p>
            )}
          </form>
        ) : (
          <p role="alert">
            No pudimos cargar la audiencia. Recarga la página para volver a intentar.
          </p>
        )}
        <div className={studio.actions}>
          <button
            type="button"
            className={reader.enabled ? 'secondary-link' : 'primary-link'}
            disabled={
              !supported || !initialAudience || (!reader.enabled && savingAudience)
            }
            onClick={toggleReader}
          >
            {reader.enabled ? 'Detener lectura' : 'Activar lectura'}
          </button>
          <Link className={studio.textLink} href={studioConnections}>
            Conexiones
          </Link>
        </div>
        <p className={styles.hint}>
          Mantén abierta esta pestaña en la PC que transmite. Para que tu audiencia oiga
          la voz, captura el audio del navegador en LIVE Studio u OBS.
        </p>
        {last && (
          <p className={styles.last}>
            <strong>Último mensaje leído</strong>
            <span>
              @{last.username} · {last.text}
            </span>
          </p>
        )}
        {supported === false && (
          <p role="alert">Este navegador no ofrece síntesis de voz.</p>
        )}
        {(error || reader.error) && <p role="alert">{error || reader.error}</p>}
      </section>

      <section className={studio.card} aria-labelledby="voz-chat">
        <h2 id="voz-chat">Voz del navegador</h2>
        <div className={styles.field}>
          <label htmlFor="chat-voice">Voz</label>
          <select
            id="chat-voice"
            value={voices?.some((item) => item.voiceURI === voice) ? voice : autoVoice}
            onChange={(event) => setVoice(event.target.value)}
            disabled={!supported}
          >
            <option value={autoVoice}>Español · automática</option>
            {voices?.map((item) => (
              <option key={item.voiceURI} value={item.voiceURI}>
                {item.name} ({item.lang})
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor="chat-voice-volume">Volumen · {volume}%</label>
          <input
            id="chat-voice-volume"
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(event) => setVolume(event.target.valueAsNumber)}
            disabled={!supported}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="chat-voice-rate">Velocidad · {rate.toFixed(1)}×</label>
          <input
            id="chat-voice-rate"
            type="range"
            min="0.7"
            max="1.5"
            step="0.1"
            value={rate}
            onChange={(event) => setRate(event.target.valueAsNumber)}
            disabled={!supported}
          />
        </div>
        <div className={studio.actions}>
          <button
            type="button"
            className="secondary-link"
            disabled={!supported || reader.enabled}
            onClick={() => {
              setError('');
              setPreviewStatus('Reproduciendo la prueba de voz…');
              player.current?.preview(settings);
            }}
          >
            Probar voz
          </button>
        </div>
        {initialPjAudience && (
          <form className={styles.audience} onSubmit={savePjAudience}>
            <h3>
              {paisanaJacinta.label} · !{paisanaJacinta.command}
            </h3>
            <AudienceFields
              editor={pjEditor}
              legend="Quién puede usar !vpj"
              publicHint="Cualquier espectador puede usar !vpj."
              disabled={savingAudience}
            />
            <button
              type="submit"
              className="secondary-link"
              disabled={!pjEditor.valid || !pjChanged || savingAudience}
            >
              Guardar audiencia de !vpj
            </button>
            {pjFeedback && <p role="status">{pjFeedback}</p>}
          </form>
        )}
        {initialHsAudience && (
          <form className={styles.audience} onSubmit={saveHsAudience}>
            <h3>
              {homeroSimpson.label} · !{homeroSimpson.command}
            </h3>
            <AudienceFields
              editor={hsEditor}
              legend="Quién puede usar !vhs"
              publicHint="Cualquier espectador puede usar !vhs."
              disabled={savingAudience}
            />
            <button
              type="submit"
              className="secondary-link"
              disabled={!hsEditor.valid || !hsChanged || savingAudience}
            >
              Guardar audiencia de !vhs
            </button>
            {hsFeedback && <p role="status">{hsFeedback}</p>}
          </form>
        )}
        <form
          className={styles.audience}
          onSubmit={(event) => {
            event.preventDefault();
            setError('');
            if (player.current?.previewFish(fishPhrase, settings)) {
              setPreviewStatus(fishPreviewStatus);
            } else {
              setPreviewStatus('');
              setError('Escribe una frase sin enlaces para probar !vpj.');
            }
          }}
        >
          <h3>Probar !vpj con Fish Audio</h3>
          <label htmlFor="fish-phrase">Frase de prueba</label>
          <input
            id="fish-phrase"
            type="text"
            value={fishPhrase}
            onChange={(event) => setFishPhrase(event.target.value)}
            maxLength={140}
            required
          />
          <button
            type="submit"
            className="secondary-link"
            disabled={
              !supported ||
              reader.enabled ||
              !fishPhrase.trim() ||
              previewStatus === fishPreviewStatus
            }
          >
            Escuchar !vpj
          </button>
          <button
            type="button"
            className="secondary-link"
            disabled={
              sendingToSource || !fishPhrase.trim() || previewStatus === fishPreviewStatus
            }
            onClick={() => void sendFishToSource()}
          >
            {sendingToSource ? 'Enviando…' : 'Probar en la fuente de Sonidos'}
          </button>
        </form>
        {previewStatus && (
          <p className={styles.hint} role="status">
            {previewStatus}
          </p>
        )}
      </section>
    </div>
  );
}
