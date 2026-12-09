import { describe, expect, it } from 'vitest';
import {
  listRunningWindowsProcesses,
  matchSupportedGame
} from '../src/main/telemetry/processWatcher';

describe('processWatcher (Win32 Toolhelp32Snapshot via koffi)', () => {
  it('lists live Windows processes without spawning external shells', () => {
    if (process.platform !== 'win32') return;
    const procs = listRunningWindowsProcesses();
    expect(procs.length).toBeGreaterThan(5);
    const lower = procs.map((p) => p.toLowerCase());
    expect(lower.some((p) => p === 'node.exe' || p === 'explorer.exe' || p === 'svchost.exe')).toBe(
      true
    );
  });

  it('prioritizes FH6 > FH5 > ACC > RL cleanly', () => {
    expect(matchSupportedGame(['RocketLeague.exe', 'ForzaHorizon5.exe']).game).toBe('fh5');
    expect(matchSupportedGame(['ForzaHorizon5.exe', 'ForzaHorizon6.exe']).game).toBe('fh6');
    expect(matchSupportedGame(['RocketLeague.exe']).game).toBe('rl');
  });
});
