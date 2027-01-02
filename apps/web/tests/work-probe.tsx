import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { TimerConfig } from '@fitness/shared';
import { applyTheme } from '../src/components/Controls';
import { TimerTimeForm } from '../src/components/TimerTimeForm';
import { connectNative } from '../src/adapters/native-bridge';

const media = matchMedia('(prefers-color-scheme: dark)');
const update = () => applyTheme(media.matches);
media.addEventListener('change', update);
update();
function Trial({ config }: { config: TimerConfig }) {
  const [result, setResult] = useState('Web');
  return (
    <div style={{ padding: 'var(--space)' }}>
      <div>{result}</div>
      <TimerTimeForm
        config={config}
        onApply={(next) =>
          setResult(
            'Web ' +
              (next.workDurationMs ?? 'OFF') +
              ' / ' +
              (next.restDurationMs ?? 'OFF'),
          )
        }
      />
    </div>
  );
}
const root = createRoot(document.body);
// Native 시험 폼과 같은 초기 조건을 맞추기 위해 Bridge에서 빠른 타이머 설정 조회
connectNative(() => {})
  ?.start()
  .then(
    ({ settings }) => root.render(<Trial config={settings.quickTimer} />),
    () => root.render('연결 실패'),
  );
