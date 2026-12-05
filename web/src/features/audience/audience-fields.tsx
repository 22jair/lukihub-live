'use client';

import { useState } from 'react';
import {
  AUDIENCE_GROUPS,
  DEFAULT_AUDIENCE,
  MAX_FAN_LEVEL,
  audienceFromGroups,
  audienceGroups,
  parseAudienceRule,
} from '../../../public/shared/live-audience.mjs';
import type {
  AudienceGroup,
  AudienceRule,
} from '../../../public/shared/live-audience.mjs';
import styles from './audience-fields.module.css';

export function useAudienceEditor(initial?: AudienceRule) {
  const [isPublic, setIsPublic] = useState(initial?.audience === 'public');
  const [groups, setGroups] = useState(() =>
    audienceGroups(isPublic ? DEFAULT_AUDIENCE : (initial?.audience ?? DEFAULT_AUDIENCE)),
  );
  const [minimumFanLevel, setMinimumFanLevel] = useState(
    String(initial?.minimumFanLevel ?? 1),
  );
  const audience = isPublic ? 'public' : audienceFromGroups(groups);
  const rule = parseAudienceRule(audience, Number(minimumFanLevel));

  return {
    audience,
    rule,
    valid: rule !== null,
    isPublic,
    setIsPublic,
    groups,
    setGroups,
    minimumFanLevel,
    setMinimumFanLevel,
  };
}

export function AudienceFields({
  editor,
  legend,
  publicHint,
  disabled = false,
}: {
  editor: ReturnType<typeof useAudienceEditor>;
  legend: string;
  publicHint: string;
  disabled?: boolean;
}) {
  return (
    <fieldset className={styles.fields} disabled={disabled || undefined}>
      <legend>{legend}</legend>
      <input type="hidden" name="audience" value={editor.audience ?? ''} />
      <div className={styles.choices}>
        {(Object.keys(AUDIENCE_GROUPS) as AudienceGroup[]).map((group) => (
          <label key={group}>
            <input
              type="checkbox"
              checked={!editor.isPublic && editor.groups.includes(group)}
              disabled={editor.isPublic}
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                editor.setGroups((current) =>
                  checked
                    ? [...current, group]
                    : current.filter((item) => item !== group),
                );
              }}
            />
            {AUDIENCE_GROUPS[group]}
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={editor.isPublic}
            onChange={(event) => editor.setIsPublic(event.currentTarget.checked)}
          />
          Público
        </label>
      </div>
      <p className={styles.hint} aria-live="polite">
        {editor.isPublic
          ? publicHint
          : editor.audience
            ? 'Basta con cumplir una de las opciones marcadas.'
            : 'Marca al menos una audiencia o elige Público.'}
      </p>
      {!editor.isPublic && editor.groups.includes('fan_club') && (
        <label className={styles.level}>
          Nivel mínimo de Quiéreme
          <input
            type="number"
            name="minimumFanLevel"
            min="1"
            max={MAX_FAN_LEVEL}
            value={editor.minimumFanLevel}
            onChange={(event) => editor.setMinimumFanLevel(event.currentTarget.value)}
            required
          />
        </label>
      )}
    </fieldset>
  );
}
