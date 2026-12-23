import type { GuideId, QualityTier, TimeOfDayId, WeatherId } from './contracts';

/**
 * 事件总线契约。
 * 事件名与载荷类型全部收在 AppEventMap 中，禁止在业务代码里用裸字符串 emit，
 * 这样重命名事件或改载荷时 TypeScript 会直接报错，而不是运行时静默失效。
 */
export type EventHandler<T> = (payload: T) => void;

/**
 * 帧事件载荷。
 * 刻意使用**可变字段**：主循环每帧复用同一个实例，避免每帧分配对象造成 GC 抖动。
 * 约定：订阅者只能当场读取，不得保存该引用，也不得修改它。
 */
export interface FrameTick {
  deltaMs: number;
  elapsedMs: number;
}

export interface AppEventMap {
  'land:view': { readonly index: number };
  'land:walk': Record<string, never>;
  'land:visit': { readonly index: number };
  'land:tour': { readonly enabled: boolean };
  'land:modal': { readonly open: boolean };
  'land:suspend': { readonly suspended: boolean };
  'audio:position': { readonly x: number; readonly y: number; readonly z: number };
  'land:state': {
    readonly index: number;
    readonly walking: boolean;
    readonly flying: boolean;
    readonly touring: boolean;
  };
  'land:flightToggle': Record<string, never>;
  'land:flightNotice': { readonly message: string };
  'land:navigation': {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly headingDeg: number;
    readonly direction: string;
    readonly area: string;
    readonly landmark: string;
    readonly distance: number;
    readonly flying: boolean;
  };
  'audio:request': { readonly enabled: boolean };
  'audio:volume': { readonly value: number };
  'app:ready': { readonly startedAt: number };
  'app:frame': FrameTick;
  'app:resize': { readonly width: number; readonly height: number };
  'app:fatal': { readonly error: Error; readonly phase: string };
  'quality:changed': { readonly from: QualityTier; readonly to: QualityTier };
  'tod:request': { readonly to: TimeOfDayId };
  'tod:changed': { readonly from: TimeOfDayId; readonly to: TimeOfDayId };
  'weather:request': { readonly to: WeatherId };
  'weather:changed': { readonly from: WeatherId; readonly to: WeatherId };
  'guide:show': { readonly id: GuideId; readonly title: string; readonly body: string };
  'guide:hide': { readonly id: GuideId };
  'player:step': { readonly surface: 'ground' | 'platform' };
  'player:boundsExceeded': { readonly x: number; readonly z: number };
}

export interface EventBusLike<M extends object> {
  /** 订阅，返回退订函数；推荐优先使用返回值而不是手动 off，避免 handler 引用丢失。 */
  on<K extends keyof M>(type: K, handler: EventHandler<M[K]>): () => void;
  off<K extends keyof M>(type: K, handler: EventHandler<M[K]>): void;
  emit<K extends keyof M>(type: K, payload: M[K]): void;
  clear(): void;
  readonly size: number;
}
