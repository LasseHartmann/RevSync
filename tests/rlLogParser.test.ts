import { describe, expect, it } from 'vitest';
import { RlLogStateMachine, classifyRlLogLine } from '../src/main/telemetry/rlLogParser';

describe('rlLogParser (Rocket League Epic Games EAC-safe Launch.log)', () => {
  it('detects main menu, free play, online match, and replay transitions', () => {
    const sm = new RlLogStateMachine();
    expect(sm.getMode()).toBe('rl_menu');

    sm.feedChunk('[0012.34] DevNet: Browse: Park_P?Game=TAGame.GameInfo_Tutorial_TA?Freeplay');
    expect(sm.getMode()).toBe('rl_freeplay');

    sm.feedChunk('[0045.12] DevNet: Browse: 185.40.64.122:7777?Name=Player');
    expect(sm.getMode()).toBe('rl_match');

    sm.feedChunk('[0390.00] Log: LoadMap: MENU_Main_p');
    expect(sm.getMode()).toBe('rl_menu');

    sm.feedChunk('[0412.50] Log: LoadMap: Stadium_P?Game=TAGame.GameInfo_Replay_TA');
    expect(sm.getMode()).toBe('rl_replay');
  });

  it('ignores unrelated engine log noise', () => {
    expect(classifyRlLogLine('[0001.10] Log: Texture streaming pool size 2048MB')).toBeNull();
  });
});
