import koffi from 'koffi';
import type { GameId } from '@shared/types';

export interface DetectedGameProcess {
  game: GameId;
  processName: string | null;
}

const PROCESS_GAME_MAP: Record<string, GameId> = {
  'forzahorizon5.exe': 'fh5',
  'forzahorizon6.exe': 'fh6',
  'ac2-win64-shipping.exe': 'acc',
  'acc.exe': 'acc',
  'rocketleague.exe': 'rl'
};

// Priority order if more than one supported process happens to exist
const GAME_PRIORITY: GameId[] = ['fh6', 'fh5', 'acc', 'rl'];

const TH32CS_SNAPPROCESS = 0x00000002;

interface Win32ProcessApi {
  CreateToolhelp32Snapshot: (flags: number, pid: number) => unknown;
  Process32FirstW: (snapshot: unknown, entry: Record<string, unknown>) => number;
  Process32NextW: (snapshot: unknown, entry: Record<string, unknown>) => number;
  CloseHandle: (handle: unknown) => number;
  entrySize: number;
}

let cachedWin32Api: Win32ProcessApi | null = null;
let initFailed = false;

function getWin32ProcessApi(): Win32ProcessApi | null {
  if (process.platform !== 'win32' || initFailed) return null;
  if (cachedWin32Api) return cachedWin32Api;

  try {
    const kernel32 = koffi.load('kernel32.dll');
    const HANDLE = koffi.pointer('HANDLE_PROC', koffi.opaque());
    const PROCESSENTRY32W = koffi.struct('PROCESSENTRY32W', {
      dwSize: 'uint32_t',
      cntUsage: 'uint32_t',
      th32ProcessID: 'uint32_t',
      th32DefaultHeapID: 'uintptr_t',
      th32ModuleID: 'uint32_t',
      cntThreads: 'uint32_t',
      th32ParentProcessID: 'uint32_t',
      pcPriClassBase: 'int32_t',
      dwFlags: 'uint32_t',
      szExeFile: koffi.array('uint16_t', 260)
    });

    const CreateToolhelp32Snapshot = kernel32.func(
      'CreateToolhelp32Snapshot',
      HANDLE,
      ['uint32_t', 'uint32_t']
    );
    const Process32FirstW = kernel32.func(
      'Process32FirstW',
      'int32_t',
      [HANDLE, koffi.inout(koffi.pointer(PROCESSENTRY32W))]
    );
    const Process32NextW = kernel32.func(
      'Process32NextW',
      'int32_t',
      [HANDLE, koffi.inout(koffi.pointer(PROCESSENTRY32W))]
    );
    const CloseHandle = kernel32.func('CloseHandle', 'int32_t', [HANDLE]);

    cachedWin32Api = {
      CreateToolhelp32Snapshot,
      Process32FirstW,
      Process32NextW,
      CloseHandle,
      entrySize: koffi.sizeof(PROCESSENTRY32W)
    };
    return cachedWin32Api;
  } catch {
    initFailed = true;
    return null;
  }
}

function decodeUtf16Array(codes: number[] | Uint16Array): string {
  let end = 0;
  while (end < codes.length && codes[end] !== 0) {
    end++;
  }
  return String.fromCharCode(...Array.from(codes.slice(0, end)));
}

export function listRunningWindowsProcesses(): string[] {
  const api = getWin32ProcessApi();
  if (!api) return [];

  const snapshot = api.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (!snapshot) return [];

  const names: string[] = [];
  try {
    const entry: Record<string, unknown> = {
      dwSize: api.entrySize,
      cntUsage: 0,
      th32ProcessID: 0,
      th32DefaultHeapID: 0,
      th32ModuleID: 0,
      cntThreads: 0,
      th32ParentProcessID: 0,
      pcPriClassBase: 0,
      dwFlags: 0,
      szExeFile: new Uint16Array(260)
    };

    if (api.Process32FirstW(snapshot, entry) !== 0) {
      do {
        const exeName = decodeUtf16Array(entry.szExeFile as Uint16Array);
        if (exeName) {
          names.push(exeName);
        }
      } while (api.Process32NextW(snapshot, entry) !== 0);
    }
  } finally {
    api.CloseHandle(snapshot);
  }
  return names;
}

export function matchSupportedGame(processNames: string[]): DetectedGameProcess {
  const found = new Map<GameId, string>();
  for (const rawName of processNames) {
    const lower = rawName.toLowerCase();
    const mapped = PROCESS_GAME_MAP[lower];
    if (mapped && !found.has(mapped)) {
      found.set(mapped, rawName);
    }
  }

  for (const game of GAME_PRIORITY) {
    const proc = found.get(game);
    if (proc) {
      return { game, processName: proc };
    }
  }
  return { game: 'none', processName: null };
}

export class ProcessWatcher {
  private timer: NodeJS.Timeout | null = null;
  private current: DetectedGameProcess = { game: 'none', processName: null };
  private onChange: (detected: DetectedGameProcess) => void;
  private pollIntervalMs: number;

  constructor(onChange: (detected: DetectedGameProcess) => void, pollIntervalMs = 2000) {
    this.onChange = onChange;
    this.pollIntervalMs = pollIntervalMs;
  }

  public start(): void {
    if (this.timer) return;
    this.pollNow();
    this.timer = setInterval(() => this.pollNow(), this.pollIntervalMs);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public getCurrent(): DetectedGameProcess {
    return this.current;
  }

  public pollNow(): DetectedGameProcess {
    const procs = listRunningWindowsProcesses();
    const next = matchSupportedGame(procs);
    if (next.game !== this.current.game || next.processName !== this.current.processName) {
      this.current = next;
      this.onChange(next);
    }
    return this.current;
  }
}
