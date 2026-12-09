import type { ScanResult } from './types';

/** Background -> content script. */
export type ToContent =
  | { type: 'viewqr:ping' }
  | { type: 'viewqr:start-snip'; screenshot: string }
  | { type: 'viewqr:show-results'; results: ScanResult[]; origin: 'viewport' | 'image' }
  | { type: 'viewqr:show-none'; origin: 'viewport' | 'image' }
  | { type: 'viewqr:crop-element' }
  | { type: 'viewqr:show-generated'; text: string; svg: string }
  | { type: 'viewqr:settings-changed' };

/** Content script / popup -> background. */
export type ToBackground =
  | { type: 'viewqr:decode'; image: string; region?: Region; pageUrl?: string; pageTitle?: string; record?: boolean }
  | { type: 'viewqr:decode-url'; src: string; pageUrl?: string; pageTitle?: string; record?: boolean }
  | { type: 'viewqr:open'; url: string }
  | { type: 'viewqr:save'; text: string; format: string; label?: string }
  | { type: 'viewqr:generate'; text: string }
  | { type: 'viewqr:start-snip'; tabId: number }
  | { type: 'viewqr:scan-viewport'; tabId: number };

export interface DecodeResponse {
  ok: boolean;
  results: ScanResult[];
  error?: string;
}

/** Rectangle in CSS pixels plus the viewport size it was measured in. */
export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
}

export interface GenerateResponse {
  svg: string;
  /** PNG data URL, for copying the image. */
  png: string;
}

export interface CropResponse {
  ok: boolean;
  region?: Region;
}

export interface PingResponse {
  pong: true;
}
