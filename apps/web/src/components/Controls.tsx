import { tokens } from '@fitness/shared';
import { useId } from 'react';
import type { ComponentProps } from 'react';

const control = {
  minHeight: tokens.touchSize,
  padding: tokens.space,
  borderRadius: tokens.radius,
  fontSize: '1rem',
  maxWidth: '100%',
};

export function Button({
  children,
  disabled,
  ...props
}: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled}
      style={{
        ...control,
        border: 0,
        color: 'var(--surface)',
        backgroundColor: disabled ? 'var(--muted)' : 'var(--rest)',
      }}
    >
      {children}
      {disabled ? ' (사용 불가)' : ''}
    </button>
  );
}

export function Field({
  label,
  error,
  ...props
}: ComponentProps<'input'> & {
  label: string;
  error?: string;
}) {
  const errorId = useId();
  return (
    <div>
      <label style={{ display: 'grid', gap: tokens.space }}>
        {label}
        <input
          {...props}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          style={{
            ...control,
            minWidth: 0,
            boxSizing: 'border-box',
            color: 'inherit',
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--muted)',
          }}
        />
      </label>
      {error && (
        <div role="alert" id={errorId} style={{ color: 'var(--error)' }}>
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
  style.backgroundColor = colors.surface;
  style.color = colors.text;
}
