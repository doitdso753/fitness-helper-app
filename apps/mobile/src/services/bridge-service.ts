import {
  bridgeLimit,
  bridgeRequestSchema,
  requestIdSchema,
  responseSchemas,
  type BridgeCode,
  type Settings,
  type UpdatePayload,
} from '@fitness/shared';
import { CommandConflict } from '../database/repositories/bridge-repository.ts';
import { embeddedHome, isHomeRequest } from '../navigation/web-home.ts';

const messages = {
  VALIDATION_ERROR: '메시지 형식을 확인해 주세요.',
  UNSUPPORTED_VERSION: '앱을 업데이트해 주세요.',
  UNKNOWN_TYPE: '지원하지 않는 요청입니다.',
  BUSY: '저장소를 준비하고 있습니다.',
  CONFLICT: '설정이 변경되었습니다. 다시 확인해 주세요.',
  STORAGE_ERROR: '저장소에 접근할 수 없습니다.',
  INTERNAL_ERROR: '요청을 처리할 수 없습니다.',
} satisfies Partial<Record<BridgeCode, string>>;

export async function dispatchBridge(
  event: { url: string; isTopFrame?: boolean; data: string },
  read: (() => Promise<Settings>) | null,
  update?: (payload: UpdatePayload) => Promise<Settings>,
) {
  // 신뢰할 수 없는 문서의 요청은 본문 해석 전에 차단
  if (!isHomeRequest(embeddedHome, event)) return;
  const raw = event.data;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return;
  }
  if (!value || typeof value !== 'object' || !('requestId' in value)) return;
  // 응답을 원래 요청과 연결할 수 있도록 유효한 요청 ID가 있는 경우에만 오류 응답 허용
  const id = requestIdSchema.safeParse(value.requestId);
  if (!id.success) return;
  const base = { version: 1, requestId: id.data };
  const fail = (code: keyof typeof messages) =>
    JSON.stringify(
      responseSchemas.SETTINGS_GET.parse({
        ...base,
        ok: false,
        error: {
          code,
          message: messages[code],
          retryable: code === 'BUSY' || code === 'STORAGE_ERROR',
        },
      }),
    );
  // 한글 등 다중 바이트 문자를 포함한 요청도 UTF-8 바이트 기준으로 크기 제한
  if (new TextEncoder().encode(raw).length > bridgeLimit)
    return fail('VALIDATION_ERROR');
  if (!('version' in value) || typeof value.version !== 'number')
    return fail('VALIDATION_ERROR');
  if (value.version !== 1) return fail('UNSUPPORTED_VERSION');
  if (!('type' in value) || typeof value.type !== 'string')
    return fail('VALIDATION_ERROR');
  if (
    // 저장 처리기가 없는 일반 앱에서는 설정 조회만 허용
    value.type !== 'SETTINGS_GET' &&
    !(value.type === 'SETTINGS_UPDATE' && update)
  )
    return fail('UNKNOWN_TYPE');
  const parsed = bridgeRequestSchema.safeParse(value);
  if (!parsed.success) return fail('VALIDATION_ERROR');
  if (!read) return fail('BUSY');
  const request = parsed.data;
  try {
    const data =
      request.type === 'SETTINGS_GET'
        ? {
            settings: await read(),
            permissions: { notifications: 'UNKNOWN', exactAlarm: 'UNKNOWN' },
          }
        : update
          ? { settings: await update(request.payload) }
          : null;
    // 저장소의 반환값도 전송 전에 요청 유형별 응답 규격으로 검증
    const checked = responseSchemas[request.type].safeParse({
      ...base,
      ok: true,
      data,
    });
    if (!checked.success) return fail('INTERNAL_ERROR');
    const result = JSON.stringify(checked.data);
    return new TextEncoder().encode(result).length <= bridgeLimit
      ? result
      : fail('INTERNAL_ERROR');
  } catch (error) {
    // 저장소 오류 원문 노출을 막기 위해 충돌과 저장 실패를 공통 오류 코드로 변환
    return fail(
      error instanceof CommandConflict ? 'CONFLICT' : 'STORAGE_ERROR',
    );
  }
}
