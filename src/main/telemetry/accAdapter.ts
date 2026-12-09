import koffi from 'koffi';
import { createEmptyTelemetryFrame } from '@shared/helpers';
import type { NormalizedTelemetryFrame } from '@shared/types';
import {
  ACC_GRAPHICS_SIZE,
  ACC_PHYSICS_SIZE,
  ACC_STATIC_SIZE,
  buildAccTelemetryFrame,
  parseAccGraphics,
  parseAccPhysics,
  parseAccStatic,
  type AccStaticData
} from './accParser';

const FILE_MAP_READ = 0x0004;

interface Win32ShmApi {
  OpenFileMappingW: (access: number, inherit: number, name: string) => unknown;
  MapViewOfFile: (
    handle: unknown,
    access: number,
    offsetHigh: number,
    offsetLow: number,
    bytes: number
  ) => unknown;
  UnmapViewOfFile: (baseAddress: unknown) => number;
  CloseHandle: (handle: unknown) => number;
}

let cachedShmApi: Win32ShmApi | null = null;
let shmInitFailed = false;

function getWin32ShmApi(): Win32ShmApi | null {
  if (process.platform !== 'win32' || shmInitFailed) return null;
  if (cachedShmApi) return cachedShmApi;

  try {
    const kernel32 = koffi.load('kernel32.dll');
    const HANDLE = koffi.pointer('HANDLE_SHM', koffi.opaque());
    const LPVOID = koffi.pointer('LPVOID_SHM', koffi.opaque());

    cachedShmApi = {
      OpenFileMappingW: kernel32.func('OpenFileMappingW', HANDLE, ['uint32_t', 'int32_t', 'str16']),
      MapViewOfFile: kernel32.func('MapViewOfFile', LPVOID, [
        HANDLE,
        'uint32_t',
        'uint32_t',
        'uint32_t',
        'size_t'
      ]),
      UnmapViewOfFile: kernel32.func('UnmapViewOfFile', 'int32_t', [LPVOID]),
      CloseHandle: kernel32.func('CloseHandle', 'int32_t', [HANDLE])
    };
    return cachedShmApi;
  } catch {
    shmInitFailed = true;
    return null;
  }
}

interface MappedRegion {
  handle: unknown;
  view: unknown;
  size: number;
}

function openReadOnlyMapping(name: string, size: number): MappedRegion | null {
  const api = getWin32ShmApi();
  if (!api) return null;

  const handle = api.OpenFileMappingW(FILE_MAP_READ, 0, name);
  if (!handle) return null;

  const view = api.MapViewOfFile(handle, FILE_MAP_READ, 0, 0, size);
  if (!view) {
    api.CloseHandle(handle);
    return null;
  }

  return { handle, view, size };
}

function readRegionBytes(region: MappedRegion): Buffer {
  const arr = koffi.decode(region.view, koffi.array('uint8_t', region.size)) as Uint8Array;
  return Buffer.from(arr);
}

function closeMapping(region: MappedRegion | null): void {
  if (!region) return;
  const api = getWin32ShmApi();
  if (!api) return;
  try {
    api.UnmapViewOfFile(region.view);
  } catch {
    // ignore
  }
  try {
    api.CloseHandle(region.handle);
  } catch {
    // ignore
  }
}

export class AccSharedMemoryAdapter {
  private active = false;
  private timer: NodeJS.Timeout | null = null;
  private physicsMap: MappedRegion | null = null;
  private graphicsMap: MappedRegion | null = null;
  private staticMap: MappedRegion | null = null;
  private cachedStatic: AccStaticData | null = null;
  private lastPacketId = -1;
  private connected = false;
  private latestFrame: NormalizedTelemetryFrame = createEmptyTelemetryFrame('acc');

  public start(): void {
    if (this.active) return;
    this.active = true;
    this.lastPacketId = -1;
    this.cachedStatic = null;
    this.latestFrame = createEmptyTelemetryFrame('acc');
    this.latestFrame.sourceLabel = 'Waiting for ACC Shared Memory';
    this.poll();
    this.timer = setInterval(() => this.poll(), 50); // 20 Hz
  }

  public stop(): void {
    this.active = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.releaseMaps();
    this.connected = false;
  }

  private releaseMaps(): void {
    closeMapping(this.physicsMap);
    closeMapping(this.graphicsMap);
    closeMapping(this.staticMap);
    this.physicsMap = null;
    this.graphicsMap = null;
    this.staticMap = null;
  }

  private ensureMaps(): boolean {
    if (!this.physicsMap) {
      this.physicsMap = openReadOnlyMapping('Local\\acpmf_physics', ACC_PHYSICS_SIZE);
    }
    if (!this.graphicsMap) {
      this.graphicsMap = openReadOnlyMapping('Local\\acpmf_graphics', ACC_GRAPHICS_SIZE);
    }
    if (!this.staticMap) {
      this.staticMap = openReadOnlyMapping('Local\\acpmf_static', ACC_STATIC_SIZE);
    }
    return Boolean(this.physicsMap && this.graphicsMap);
  }

  private poll(): void {
    if (!this.active) return;

    if (!this.ensureMaps() || !this.physicsMap || !this.graphicsMap) {
      this.connected = false;
      this.latestFrame = {
        ...createEmptyTelemetryFrame('acc'),
        inMenuOrPaused: true,
        sourceLabel: 'Waiting for ACC session'
      };
      return;
    }

    try {
      const physBuf = readRegionBytes(this.physicsMap);
      const gfxBuf = readRegionBytes(this.graphicsMap);
      const physics = parseAccPhysics(physBuf);
      const graphics = parseAccGraphics(gfxBuf);
      if (!physics || !graphics) return;

      this.connected = true;

      if (this.staticMap && (!this.cachedStatic || graphics.packetId !== this.lastPacketId)) {
        const staticBuf = readRegionBytes(this.staticMap);
        const parsedStatic = parseAccStatic(staticBuf);
        if (parsedStatic && (parsedStatic.carModel || parsedStatic.track)) {
          this.cachedStatic = parsedStatic;
        }
      }

      this.lastPacketId = graphics.packetId;
      this.latestFrame = buildAccTelemetryFrame(physics, graphics, this.cachedStatic, Date.now());
    } catch {
      this.releaseMaps();
      this.connected = false;
    }
  }

  public getFrame(nowMs = Date.now()): NormalizedTelemetryFrame {
    return {
      ...this.latestFrame,
      timestampMs: nowMs
    };
  }

  public getDiagnostics() {
    return {
      connected: this.connected,
      packetId: Math.max(0, this.lastPacketId)
    };
  }
}
