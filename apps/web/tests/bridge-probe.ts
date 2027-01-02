import { connectNative } from '../src/adapters/native-bridge';
import { appReadySchema, responseSchemas } from '@fitness/shared';

const late = document.body.id === 'late';
let started = false;
let applied = 0;
function report(message: string) {
  const p = document.createElement('div');
  p.textContent = message;
  document.body.appendChild(p);
}
function start() {
  if (started) return;
  started = true;
  report('listener');
  connectNative(() => {})
    ?.start()
    .then(
      ({ settings }) =>
        report(
          'applied=' +
            ++applied +
            ' rev=' +
            settings.revision +
            ' prep=' +
            settings.quickTimer.prepMode,
        ),
      () => report('failed'),
    );
}
// 관찰용 리스너는 실제 연결 코드에 이벤트를 재전송하지 않음
window.addEventListener(
  'message',
  (event: MessageEvent<string>) => {
    const data: unknown = JSON.parse(event.data);
    if (appReadySchema.safeParse(data).success) {
      report('APP_READY');
      if (late) setTimeout(start, 100);
    } else {
      const response = responseSchemas.SETTINGS_GET.safeParse(data);
      if (response.success)
        report(response.data.ok ? 'GET OK' : response.data.error.code);
    }
  },
  true,
);
report(late ? 'late listener' : 'delayed DB');
if (!late) start();
