import { tokens } from '@fitness/shared';
import { useId, type ComponentProps } from 'react';

export function Button({
  children,
  checked,
  disabled,
  ...props
}: ComponentProps<'button'> & { checked?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={['control', props.className].filter(Boolean).join(' ')}
      disabled={disabled}
    >
      {children}
      {checked === undefined ? '' : checked ? ' · ON' : ' · OFF'}
      {disabled ? ' (사용 불가)' : ''}
    </button>
  );
}

export function Field({
  label,
  error,
  ...props
}: ComponentProps<'input'> & { label: string; error?: string }) {
  const errorId = useId();
  return (
    <div className="field">
      <label>
        {label}
        {props.disabled ? ' (사용 불가)' : ''}
        <input
          {...props}
          className={['control', props.className].filter(Boolean).join(' ')}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
        />
      </label>
      {error && (
        <div role="alert" id={errorId}>
          오류 · {error}
        </div>
      )}
    </div>
  );
}

export function applyTheme(dark: boolean) {
  const colors = dark ? tokens.dark : tokens.light;
  const style = document.documentElement.style;
  for (const [key, value] of Object.entries(colors))
    style.setProperty('--' + key, value);
  for (const key of [
    'space',
    'gap',
    'radius',
    'touchSize',
    'focusWidth',
  ] as const)
    style.setProperty('--' + key, tokens[key] + 'px');
  style.setProperty('--titleSize', tokens.titleSize / tokens.fontSize + 'rem');
  style.colorScheme = dark ? 'dark' : 'light';
  style.backgroundColor = colors.surface;
  style.color = colors.text;
}
