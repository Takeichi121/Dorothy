import * as path from 'path';
import * as fs from 'fs';
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Cross-platform shell resolution.
 *
 * All agent commands are built with POSIX syntax (single-quote escaping,
 * `export`, `which`, bash scripts). On Windows we run them through Git Bash,
 * which Claude Code already requires there, so the same commands work unchanged.
 * On macOS/Linux the behavior is identical to the historical hardcoded values.
 */

export const isWindows = process.platform === 'win32';

let cachedWindowsBash: string | null | undefined;

/** Keep Windows command resolution away from relative/current-directory executables. */
function absoluteWindowsDrivePath(value: string): boolean {
  return /^[a-z]:[\\/]/i.test(value) && !value.includes('\0');
}

function windowsExistingFile(value: string): boolean {
  try { return absoluteWindowsDrivePath(value) && fs.statSync(value).isFile(); }
  catch { return false; }
}

function windowsSystemTool(name: string): string {
  const root = process.env.SystemRoot || process.env.SYSTEMROOT || process.env.WINDIR || '';
  if (!absoluteWindowsDrivePath(root)) throw Error('Windows system directory unavailable.');
  return path.win32.join(root, 'System32', name);
}

function environmentPath(): string {
  return Object.entries(process.env).find(([key]) => key.toUpperCase() === 'PATH')?.[1] || '';
}

function windowsListedDirectory(file: string, dirs: string[]): boolean {
  const directory = path.win32.resolve(path.win32.dirname(file)).toLowerCase();
  return dirs.filter(absoluteWindowsDrivePath)
    .some(dir => path.win32.resolve(dir).toLowerCase() === directory);
}

/** Locate Git for Windows' bash.exe. Returns null if not found. */
export function findWindowsBash(): string | null {
  if (cachedWindowsBash !== undefined) return cachedWindowsBash;

  const candidates: string[] = [];
  // Same override variable Claude Code itself honors
  if (process.env.CLAUDE_CODE_GIT_BASH_PATH) {
    const explicit = process.env.CLAUDE_CODE_GIT_BASH_PATH;
    if (!windowsExistingFile(explicit) || path.win32.basename(explicit).toLowerCase() !== 'bash.exe') {
      cachedWindowsBash = null;
      return cachedWindowsBash;
    }
    cachedWindowsBash = explicit;
    return cachedWindowsBash;
  }
  for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramW6432]) {
    if (base) candidates.push(path.win32.join(base, 'Git', 'bin', 'bash.exe'));
  }
  if (process.env.LOCALAPPDATA) {
    candidates.push(path.win32.join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe'));
  }

  // Derive from git.exe location (…\Git\cmd\git.exe or …\Git\mingw64\bin\git.exe)
  try {
    const out = execFileSync(windowsSystemTool('where.exe'), ['git.exe'], { encoding: 'utf-8', windowsHide: true, timeout: 3000 });
    for (const gitPath of out.split(/\r?\n/).filter(Boolean)) {
      if (!windowsExistingFile(gitPath.trim()) || !windowsListedDirectory(gitPath.trim(), environmentPath().split(';'))) continue;
      let dir = path.win32.dirname(gitPath.trim());
      for (let i = 0; i < 3; i++) {
        candidates.push(path.win32.join(dir, 'bin', 'bash.exe'));
        dir = path.win32.dirname(dir);
      }
    }
  } catch {
    // git not on PATH
  }

  cachedWindowsBash = candidates.find((p) => {
    return windowsExistingFile(p) && path.win32.basename(p).toLowerCase() === 'bash.exe';
  }) ?? null;

  if (!cachedWindowsBash) {
    console.warn('Git Bash not found — install Git for Windows or set CLAUDE_CODE_GIT_BASH_PATH');
  }
  return cachedWindowsBash;
}

export const GIT_BASH_MISSING_ERROR =
  'Git Bash not found. Install Git for Windows (https://git-scm.com/download/win) or set CLAUDE_CODE_GIT_BASH_PATH.';

/** Git Bash on Windows, or throw — POSIX agent commands cannot run in PowerShell. */
function requireWindowsBash(): string {
  const bash = findWindowsBash();
  if (!bash) throw new Error(GIT_BASH_MISSING_ERROR);
  return bash;
}

/**
 * Bash binary used to run agent commands (was hardcoded '/bin/bash').
 * Throws on Windows when Git Bash is missing.
 */
export function getBashShell(): string {
  if (isWindows) return requireWindowsBash();
  return '/bin/bash';
}

/**
 * Shell that receives POSIX command strings (`cd '…' && …`): the user's shell
 * on macOS/Linux (was `process.env.SHELL || '/bin/zsh'`), Git Bash on Windows.
 * Throws on Windows when Git Bash is missing.
 */
export function getCommandShell(): string {
  if (isWindows) return requireWindowsBash();
  return process.env.SHELL || '/bin/zsh';
}

/**
 * User's interactive terminal shell (was `process.env.SHELL || '/bin/zsh'`).
 * Only for terminals the user types into — falls back to PowerShell on Windows.
 */
export function getUserShell(): string {
  if (isWindows) {
    const bash = findWindowsBash();
    if (bash) return bash;
    const powershell = windowsSystemTool('WindowsPowerShell\\v1.0\\powershell.exe');
    if (!windowsExistingFile(powershell)) throw Error('Windows interactive shell not available.');
    return powershell;
  }
  return process.env.SHELL || '/bin/zsh';
}

/** Arguments to start a login shell, adapted when falling back to PowerShell. */
export function loginShellArgs(shell: string): string[] {
  return /powershell(\.exe)?$/i.test(shell) ? ['-NoLogo'] : ['-l'];
}

/**
 * Build a PTY environment with the given PATH.
 * On Windows, process.env exposes PATH as "Path"; spreading it and adding "PATH"
 * would produce two conflicting keys, so drop every case variant first.
 */
export function envWithPath(
  base: NodeJS.ProcessEnv | Record<string, string | undefined>,
  fullPath: string
): { [key: string]: string } {
  const env: { [key: string]: string } = {};
  for (const [key, value] of Object.entries(base)) {
    if (value === undefined) continue;
    if (isWindows && key.toUpperCase() === 'PATH') continue;
    env[key] = value;
  }
  env.PATH = fullPath;
  return env;
}

/**
 * Candidate file names for a binary. On Windows, commands run through Git Bash, so prefer a
 * native .exe, then npm's extensionless sh shim (calls node directly), and only then the .cmd
 * shim — a .cmd routes arguments through cmd.exe, which mangles prompts containing & | % etc.
 */
export function binaryNames(name: string): string[] {
  return isWindows ? [`${name}.exe`, name, `${name}.cmd`] : [name];
}

/** First existing binary `name` in `dirs`, or ''. */
export function findInDirs(name: string, dirs: string[]): string {
  for (const dir of dirs) {
    for (const file of binaryNames(name)) {
      const candidate = (isWindows ? path.win32 : path).join(dir, file);
      if (isWindows ? windowsExistingFile(candidate) : fs.existsSync(candidate)) return candidate;
    }
  }
  return '';
}

/** Resolve `name` via `which` (`where` on Windows) with `dirs` prepended to PATH, or ''. */
export async function whichBinary(name: string, dirs: string[]): Promise<string> {
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) return '';
  try {
    const delimiter = isWindows ? ';' : path.delimiter;
    const lookupDirs = isWindows
      ? [...dirs, ...environmentPath().split(delimiter)].filter(absoluteWindowsDrivePath)
      : [...dirs, environmentPath()].filter(Boolean);
    const { stdout } = await execFileAsync(isWindows ? windowsSystemTool('where.exe') : 'which', [name], {
      env: envWithPath(process.env, lookupDirs.join(delimiter)),
      timeout: 5000,
    });
    if (isWindows) {
      // `where` lists every match; apply the same preference order as binaryNames()
      const acceptable = new Set(binaryNames(name).map(n => n.toLowerCase()));
      const lines = stdout.split(/\r?\n/).map(l => l.trim())
        .filter(l => windowsExistingFile(l) && windowsListedDirectory(l, lookupDirs) && acceptable.has(path.win32.basename(l).toLowerCase()));
      return lines.find(l => /\.exe$/i.test(l)) || lines.find(l => !path.win32.extname(l)) || lines[0] || '';
    }
    return stdout.trim();
  } catch {
    return '';
  }
}
