import {
  appReadySchema,
  cacheEventSchema,
  bridgeLimit,
  bridgeTimeout,
  bridgeRequestSchema,
  requestIdSchema,
  responseSchemas,
  type BridgeRequest,
  type BridgeCode,
  type InitialData,
  type UpdatePayload,
} from '@fitness/shared';
import type { CacheEventHandler } from '../types/bridge.ts';

export class BridgeError extends Error {
  constructor(code: BridgeCode) {
    super(code);
  }
}

type Response = ReturnType<
  (typeof responseSchemas)[keyof typeof responseSchemas]['parse']
>;
type Pending = {
  type: BridgeRequest['type'];
  resolve: (value: Response) => void;
  reject: (error: BridgeError) => void;
  timer: ReturnType<typeof setTimeout>;
};

export function createBridge(
  send: (raw: string) => void,
  timeout = bridgeTimeout,
  onChange?: CacheEventHandler,
) {
  const pending = new Map<string, Pending>();
  let disposed = false;
  let wake: (() => void) | undefined;
  let startup: Promise<InitialData> | undefined;
  let ready = false;

  function receive(raw: unknown) {
    if (
      typeof raw !== 'string' ||
      disposed ||
      new TextEncoder().encode(raw).length > bridgeLimit
    )
      return;
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      return;
    }
    // 요청 ID 없이 도착하는 변경 알림과 준비 신호를 일반 응답과 분리
    const change = cacheEventSchema.safeParse(value);
    if (change.success) {
      onChange?.(change.data);
      return;
    }
    if (appReadySchema.safeParse(value).success) {
      ready = true;
      wake?.();
      return;
    }
    if (!value || typeof value !== 'object' || !('requestId' in value)) return;
    const id = requestIdSchema.safeParse(value.requestId);
    if (!id.success) return;
    // 응답 대기 목록에서 제거된 요청의 지연 응답과 중복 응답 무시
    const task = pending.get(id.data);
    if (!task) return;
    pending.delete(id.data);
    clearTimeout(task.timer);
    const response = responseSchemas[task.type].safeParse(value);
    if (!response.success)
      task.reject(
        new BridgeError(
          'version' in value && value.version !== 1
            ? 'UNSUPPORTED_VERSION'
            : 'VALIDATION_ERROR',
        ),
      );
    else if (!response.data.ok)
      task.reject(new BridgeError(response.data.error.code));
    else task.resolve(response.data);
  }

  async function request(
    command:
      | Pick<
          Extract<BridgeRequest, { type: 'SETTINGS_GET' }>,
          'type' | 'payload'
        >
      | { type: 'SETTINGS_UPDATE'; payload: UpdatePayload },
  ) {
    if (disposed) throw new BridgeError('INVALID_STATE');
    // 이전 시도의 응답과 구분하기 위해 재전송마다 새 요청 ID 발급
    const requestId = crypto.randomUUID();
    const parsed = bridgeRequestSchema.safeParse({
      ...command,
      version: 1,
      requestId,
    });
    if (!parsed.success) throw new BridgeError('VALIDATION_ERROR');
    const raw = JSON.stringify(parsed.data);
    if (new TextEncoder().encode(raw).length > bridgeLimit)
      throw new BridgeError('VALIDATION_ERROR');
    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(requestId);
        reject(new BridgeError('TIMEOUT'));
      }, timeout);
      // 전송 직후 응답이 도착해도 요청을 찾을 수 있도록 전송 전에 등록
      pending.set(requestId, {
        type: parsed.data.type,
        resolve,
        reject,
        timer,
      });
      try {
        send(raw);
      } catch {
        clearTimeout(timer);
        pending.delete(requestId);
        reject(new BridgeError('INTERNAL_ERROR'));
      }
    });
  }

  async function readSettings() {
    const result = await request({ type: 'SETTINGS_GET', payload: {} });
    if (!result.ok || !('permissions' in result.data))
      throw new BridgeError('VALIDATION_ERROR');
    return result.data;
  }
  async function handshake(): Promise<InitialData> {
    // 초기 조회 중 BUSY 또는 TIMEOUT 발생 시에만 최대 3회 재시도
    for (let attempt = 0; ; attempt++) {
      try {
        return await readSettings();
      } catch (error) {
        if (
          disposed ||
          attempt >= 3 ||
          !(error instanceof BridgeError) ||
          !['BUSY', 'TIMEOUT'].includes(error.message)
        )
          throw error;
        // 준비 이벤트를 놓쳐도 재조회하며 대기 중 수신한 신호는 한 번만 소비
        if (!ready)
          await new Promise<void>((resolve) => {
            const timer = setTimeout(done, 200 * 2 ** attempt);
            function done() {
              clearTimeout(timer);
              wake = undefined;
              resolve();
            }
            wake = done;
          });
        ready = false;
      }
    }
  }
  return {
    receive,
    readSettings,
    request,
    // 중복 호출로 설정을 여러 번 조회하지 않도록 최초 연결 작업 공유
    start: () => (startup ??= handshake()),
    dispose() {
      disposed = true;
      // 연결 종료 시 재시도 대기를 즉시 해제해 남은 타이머 정리
      wake?.();
      for (const task of pending.values()) {
        clearTimeout(task.timer);
        task.reject(new BridgeError('INVALID_STATE'));
      }
      pending.clear();
    },
  };
}
