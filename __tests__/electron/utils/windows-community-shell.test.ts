import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { execSync, execAsync, stat } = vi.hoisted(() => ({
  execSync: vi.fn(), execAsync: vi.fn(), stat: vi.fn(),
}));
vi.mock('child_process', () => ({
  execFileSync: (...args: unknown[]) => execSync(...args),
  execFile: (...args: unknown[]) => execAsync(...args),
}));
vi.mock('fs', async importOriginal => ({
  ...(await importOriginal<typeof import('fs')>()),
  statSync: (...args: unknown[]) => stat(...args),
}));
const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
const variables = ['CLAUDE_CODE_GIT_BASH_PATH','ProgramFiles','ProgramFiles(x86)','ProgramW6432','LOCALAPPDATA','SystemRoot','SYSTEMROOT','WINDIR','PATH','Path'];
beforeEach(() => {
  vi.resetModules();
  Object.defineProperty(process,'platform',{...platform,value:'win32'});
  for(const key of variables) vi.stubEnv(key,undefined);
  vi.stubEnv('SystemRoot','C:\\Windows');
  vi.stubEnv('PATH','C:\\Tools;D:\\Tools');
  execSync.mockReset().mockReturnValue('');
  execAsync.mockReset();
  stat.mockReset().mockImplementation(()=>({isFile:()=>false}));
});
afterEach(()=>{
  Object.defineProperty(process,'platform',platform);
  vi.unstubAllEnvs();
});
describe('Community Windows shell adapter; synthetic resolver only',()=>{
  it('retains PR binary preference and PowerShell args',async()=>{
    const {binaryNames,loginShellArgs} = await import('../../../electron/utils/shell');
    expect(binaryNames('claude')).toEqual(['claude.exe','claude','claude.cmd']);
    expect(loginShellArgs('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')).toEqual(['-NoLogo']);
    expect(loginShellArgs('C:\\Program Files\\Git\\bin\\bash.exe')).toEqual(['-l']);
  });
  it('normalizes case-insensitive PATH without inheriting conflicting variants',async()=>{
    const {envWithPath}=await import('../../../electron/utils/shell');
    expect(envWithPath({Path:'old',PATH:'older',Other:'x'},'C:\\One;D:\\Two')).toEqual({Other:'x',PATH:'C:\\One;D:\\Two'});
  });
  it('accepts existing absolute explicit Git Bash path; rejects relative',async()=>{
    const valid='C:\\Program Files\\Git\\bin\\bash.exe';
    vi.stubEnv('CLAUDE_CODE_GIT_BASH_PATH',valid);
    stat.mockImplementation((file)=>({isFile:()=>file===valid}));
    let module=await import('../../../electron/utils/shell');
    expect(module.findWindowsBash()).toBe(valid);expect(module.getBashShell()).toBe(valid);
    vi.resetModules();vi.stubEnv('CLAUDE_CODE_GIT_BASH_PATH','bash.exe');module=await import('../../../electron/utils/shell');
    expect(module.findWindowsBash()).toBeNull();expect(()=>module.getBashShell()).toThrow(/Git Bash not found/);
    expect(execSync).not.toHaveBeenCalled();
  });
  it('looks up Git through absolute system where.exe, never PATH-relative command',async()=>{
    const git='C:\\Git\\cmd\\git.exe',bash='C:\\Git\\bin\\bash.exe';
    vi.stubEnv('PATH','C:\\Git\\cmd;C:\\Tools');
    execSync.mockReturnValue(git+'\r\n');
    stat.mockImplementation((file)=>({isFile:()=>[git,bash].includes(file)}));
    const {findWindowsBash}=await import('../../../electron/utils/shell');
    expect(findWindowsBash()).toBe(bash);
    expect(execSync).toHaveBeenCalledWith('C:\\Windows\\System32\\where.exe',['git.exe'],expect.objectContaining({timeout:3000,windowsHide:true}));
  });
  it('ignores relative/directory candidates and chooses native executable',async()=>{
    const shim='C:\\Tools\\claude.cmd', exe='C:\\Tools\\claude.exe';
    stat.mockImplementation((file)=>({isFile:()=>[shim,exe].includes(file)}));
    const {findInDirs}=await import('../../../electron/utils/shell');
    expect(findInDirs('claude',['relative','C:\\Tools'])).toBe(exe);
  });
  it('refuses unsafe resolver names and filters unrelated/relative where matches',async()=>{
    const exe='C:\\Tools\\claude.exe',shim='D:\\Tools\\claude.cmd',cwdExe='C:\\Repo\\claude.exe';
    stat.mockImplementation((file)=>({isFile:()=>[exe,shim,cwdExe].includes(file)}));
    execAsync.mockImplementation((_file,_args,_opts,cb)=>cb(null,{stdout:cwdExe+'\r\n'+shim+'\r\nrelative.exe\r\n'+exe+'\r\n',stderr:''}));
    const {whichBinary}=await import('../../../electron/utils/shell');
    expect(await whichBinary('claude;whoami',['C:\\Tools'])).toBe('');
    expect(await whichBinary('claude',['relative','C:\\Tools'])).toBe(exe);
    expect(execAsync).toHaveBeenCalledWith('C:\\Windows\\System32\\where.exe',['claude'],expect.objectContaining({env:expect.objectContaining({PATH:expect.stringContaining('C:\\Tools')})}),expect.any(Function));
  });
});

it('Windows PATH uses semicolons, protects drive roots and deduplicates case', async()=>{
 const {buildFullPath}=await import('../../../electron/utils/path-builder');
 const p=buildFullPath(['C:\\Tools','c:\\tools','relative','D:\\Space ไทย']);
 expect(p.split(';')).toContain('C:\\Tools');
 expect(p.split(';')).not.toContain('c:\\tools');
 expect(p.split(';')).not.toContain('relative');
 expect(p.split(';')).toContain('D:\\Space ไทย');
 expect(p.split(';').every(part=>/^[a-z]:[\\/]/i.test(part))).toBe(true);
});
