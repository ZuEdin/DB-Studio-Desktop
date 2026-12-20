import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface MonitorDescriptor {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor: number;
}

export interface MonitorLayoutInfo {
  monitorCount: number;
  isSpanningAll: boolean;
  isMaximized: boolean;
  monitors: MonitorDescriptor[];
  combinedBounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface SpanToggleResult {
  monitorCount: number;
  isSpanningAll: boolean;
  isMaximized: boolean;
}

export async function exitDesktopApp(): Promise<void> {
  if (isTauriRuntime()) {
    await invokeIpc<void>('exit_app');
  } else if (typeof window !== 'undefined') {
    window.close();
  }
}

export async function getMonitorInfo(): Promise<MonitorLayoutInfo | null> {
  if (!isTauriRuntime()) {
    return {
      monitorCount: 1,
      isSpanningAll: false,
      isMaximized: false,
      monitors: [],
      combinedBounds: { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight },
    };
  }
  return invokeIpc<MonitorLayoutInfo>('get_monitor_info');
}

export async function toggleSpanAllMonitors(): Promise<SpanToggleResult | null> {
  if (!isTauriRuntime()) {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
      return { monitorCount: 1, isSpanningAll: false, isMaximized: false };
    }
    await document.documentElement.requestFullscreen?.().catch(() => undefined);
    return { monitorCount: 1, isSpanningAll: false, isMaximized: true };
  }
  return invokeIpc<SpanToggleResult>('toggle_span_all_monitors');
}
