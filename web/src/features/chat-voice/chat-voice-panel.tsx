'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';
import { chatVoices, defaultChatVoice } from '../../../public/shared/chat-voices.mjs';
import { AudienceFields, useAudienceEditor } from '../audience/audience-fields';
import { studioAudioVoices, studioConnections } from '../studio/routes';
import studio from '../studio/studio.module.css';
import type { ReadingMode } from './comments';
import { createVoicePlayer } from './player';
import { VoiceAudienceForm } from './voice-audience-form';
import { saveChatVoiceAudience } from './settings-actions';
import { useChatReader } from './use-chat-reader';
import styles from './chat-voice.module.css';

const autoVoice = '';
const remotePreviewStatus = 'Preparando y reproduciendo la voz…';

function getVoiceError(error: string) {
  if (error === 'voice-not-configured') {
    return 'Esta voz no está disponible. Revisa la configuración del proveedor.';
  }
  if (error === 'voice-failed') {
    return 'No pudimos reproducir la voz. Vuelve a intentar en unos segundos.';
  }
  if (error === 'not-allowed') {
    return 'El navegador bloqueó el audio. Pulsa Probar voz y vuelve a activar la lectura.';
  }
  return 'No se pudo reproducir la voz. Prueba otra voz o revisa la salida de audio.';
}

export function ChatVoicePanel({
  initialAudience,
  initialVoiceAudiences,
  section,
}: {
  initialAudience: AudienceRule | null;
  initialVoiceAudiences: Record<string, AudienceRule> | null;
  section: 'reader' | 'catalog';
}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[] | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [voice, setVoice] = useState(autoVoice);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(100);
  const [mode, setMode] = useState<ReadingMode>('command');
  const [error, setError] = useState('');
  const [previewStatus, setPreviewStatus] = useState('');
  const [previewPhrase, setPreviewPhrase] = useState('Esta es una prueba de voz.');
  const [voiceSearch, setVoiceSearch] = useState('');
  const [sendingToSource, setSendingToSource] = useState(false);
  const [savedAudience, setSavedAudience] = useState(initialAudience);
  const [savingAudience, setSavingAudience] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState({ message: '', error: false });
  const [last, setLast] = useState<{ text: string; username: string } | null>(null);
  const player = useRef<ReturnType<typeof createVoicePlayer> | null>(null);
  const sourceRequest = useRef<AbortController | null>(null);
  useEffect(() => () => sourceRequest.current?.abort(), []);
  const stopReader = useRef<(() => void) | null>(null);
  const audienceEditor = useAudienceEditor(initialAudience ?? undefined);
  const [previewVoiceKey, setPreviewVoiceKey] = useState(defaultChatVoice.key);
  const draftAudience = audienceEditor.rule;
  const filteredVoices = chatVoices.filter((item) =>
    `${item.label} ${item.command}`
      .toLocaleLowerCase('es')
      .includes(voiceSearch.trim().toLocaleLowerCase('es')),
  );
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

  async function sendVoiceToSource() {
    if (sourceRequest.current) return;
    const controller = new AbortController();
    sourceRequest.current = controller;
    setSendingToSource(true);
    setError('');
    setPreviewStatus('');
    try {
      const response = await fetch('/api/chat-voice/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: previewPhrase.trim().replace(/\s+/g, ' '),
          source: true,
          voice: previewVoiceKey,
        }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
      });
      if (controller.signal.aborted) return;
      if (response.status === 409) {
        setError('Abre el enlace privado de Sonidos en LIVE Studio y vuelve a probar.');
      } else if (response.status === 503) {
        setError(getVoiceError('voice-not-configured'));
      } else if (!response.ok) {
        setError(
          'No se pudo enviar la prueba. Revisa la frase o vuelve a intentar en unos segundos.',
        );
      } else {
        setPreviewStatus('Prueba de voz enviada a la fuente de Sonidos.');
      }
    } catch {
      if (!controller.signal.aborted)
        setError('No se pudo conectar con la fuente de Sonidos.');
    } finally {
      sourceRequest.current = null;
      if (!controller.signal.aborted) setSendingToSource(false);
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

  return (
    <div className={styles.grid}>
      {section === 'reader' && (
        <>
          <section
            className={`${studio.card} ${styles.liveCard}`}
            aria-labelledby="lectura-chat"
          >
            <div className={styles.sectionHeading}>
              <div>
                <span className={styles.eyebrow}>01 · En directo</span>
                <h2 id="lectura-chat">Lectura del chat</h2>
              </div>
              <span className={styles.liveBadge} data-active={reader.reading}>
                {reader.reading ? 'En vivo' : 'En pausa'}
              </span>
            </div>
            <div className={styles.status} data-active={reader.reading} role="status">
              {reader.status}
            </div>
            <div className={styles.liveActions}>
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
                Revisar conexión
              </Link>
            </div>
            <p className={styles.hint}>
              Mantén abierta esta pestaña durante el directo. Para que tu audiencia oiga
              la voz, captura el audio del navegador en LIVE Studio u OBS.
            </p>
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
                <option value="command">Solo comandos de voz</option>
                <option value="all">Todo el chat</option>
              </select>
              <p>
                {mode === 'command' ? (
                  <>
                    Escribe !voz en TikTok para usar la voz del navegador.{' '}
                    <Link href={studioAudioVoices} target="_blank" rel="noreferrer">
                      Abrir voces del catálogo en otra pestaña
                    </Link>
                    .
                  </>
                ) : (
                  'Se omiten enlaces comunes, otros comandos y mensajes repetidos.'
                )}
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
                  <p role={saveFeedback.error ? 'alert' : 'status'}>
                    {saveFeedback.message}
                  </p>
                )}
              </form>
            ) : (
              <p role="alert">
                No pudimos cargar la audiencia. Recarga la página para volver a intentar.
              </p>
            )}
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

          <section
            className={`${studio.card} ${styles.browserCard}`}
            aria-labelledby="voz-chat"
          >
            <span className={styles.eyebrow}>02 · Sonido</span>
            <h2 id="voz-chat">Voz del navegador</h2>
            <p className={styles.sectionIntro}>
              Ajusta cómo sonarán los mensajes leídos en este equipo.
            </p>
            <div className={styles.field}>
              <label htmlFor="chat-voice">Voz</label>
              <select
                id="chat-voice"
                value={
                  voices?.some((item) => item.voiceURI === voice) ? voice : autoVoice
                }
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
          </section>
        </>
      )}
      {section === 'catalog' && (
        <section
          className={`${studio.card} ${styles.catalogCard}`}
          aria-labelledby="catalog-voices"
        >
          <span className={styles.eyebrow}>Voces del chat</span>
          <h2 id="catalog-voices">Voces del catálogo</h2>
          <p className={styles.sectionIntro}>
            Busca una voz, prueba cómo suena y define quién puede usar su comando.
          </p>
          <div className={styles.previewSection}>
            <form
              className={styles.audience}
              onSubmit={(event) => {
                event.preventDefault();
                setError('');
                if (
                  player.current?.previewVoice(previewPhrase, settings, previewVoiceKey)
                ) {
                  setPreviewStatus(remotePreviewStatus);
                } else {
                  setPreviewStatus('');
                  setError('Escribe una frase sin enlaces para probar la voz.');
                }
              }}
            >
              <h3>Probar una voz</h3>
              <label htmlFor="preview-voice">Voz</label>
              <select
                id="preview-voice"
                value={previewVoiceKey}
                disabled={sendingToSource || previewStatus === remotePreviewStatus}
                onChange={(event) => setPreviewVoiceKey(event.target.value)}
              >
                {chatVoices.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label} · !{item.command}
                  </option>
                ))}
              </select>
              <label htmlFor="voice-phrase">Frase de prueba</label>
              <input
                id="voice-phrase"
                type="text"
                value={previewPhrase}
                onChange={(event) => setPreviewPhrase(event.target.value)}
                maxLength={140}
                required
              />
              <button
                type="submit"
                className="secondary-link"
                disabled={
                  !supported ||
                  reader.enabled ||
                  sendingToSource ||
                  !previewPhrase.trim() ||
                  previewStatus === remotePreviewStatus
                }
              >
                Escuchar voz
              </button>
              <button
                type="button"
                className="secondary-link"
                disabled={
                  sendingToSource ||
                  !previewPhrase.trim() ||
                  previewStatus === remotePreviewStatus
                }
                onClick={() => void sendVoiceToSource()}
              >
                {sendingToSource ? 'Enviando…' : 'Probar en la fuente de Sonidos'}
              </button>
            </form>
            {previewStatus && (
              <p className={styles.hint} role="status">
                {previewStatus}
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          <div className={styles.catalogSearch}>
            <label htmlFor="catalog-voice-search">Buscar voz o comando</label>
            <input
              id="catalog-voice-search"
              type="search"
              value={voiceSearch}
              onChange={(event) => setVoiceSearch(event.target.value)}
              placeholder="Ej. Stitch o vst"
            />
            <span role="status">
              {filteredVoices.length} de {chatVoices.length} voces
            </span>
          </div>
          <div className={styles.voiceGrid}>
            {filteredVoices.map((item) => (
              <VoiceAudienceForm
                key={item.key}
                voiceKey={item.key}
                command={item.command}
                label={item.label}
                avatar={item.avatar}
                initialRule={initialVoiceAudiences?.[item.key] ?? null}
                onPending={reader.stop}
              />
            ))}
          </div>
          {filteredVoices.length === 0 && (
            <p>No encontramos voces con ese nombre o comando.</p>
          )}
        </section>
      )}
    </div>
  );
}
