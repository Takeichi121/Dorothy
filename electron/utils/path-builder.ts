import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

/**
 * Build a full PATH string that includes nvm node versions,
 * common binary locations, and the existing process PATH.
 *
 * @param extraPaths - Additional paths to prepend (e.g. user-configured CLI paths)
 * @returns Deduplicated PATH string (uses the platform delimiter: ':' or ';' on Windows)
 */
export function buildFullPath(extraPaths: string[] = []): string {
  const homeDir = process.env.HOME || os.homedir();
  const windows = process.platform === 'win32';
  const existingPath = windows ? Object.entries(process.env).find(([key]) => key.toUpperCase() === 'PATH')?.[1] || '' : process.env.PATH || '';

  const additionalPaths = [...extraPaths];

  if (windows) {
    // npm global bin, Claude Code native installer, nvm-windows / volta
    if (process.env.APPDATA) additionalPaths.push(path.win32.join(process.env.APPDATA, 'npm'));
    additionalPaths.push(path.win32.join(homeDir, '.local', 'bin'));
    if (process.env.NVM_SYMLINK) additionalPaths.push(process.env.NVM_SYMLINK);
    if (process.env.LOCALAPPDATA) additionalPaths.push(path.win32.join(process.env.LOCALAPPDATA, 'Volta', 'bin'));
  } else {
    additionalPaths.push(
      path.join(homeDir, '.nvm/versions/node/v20.11.1/bin'),
      path.join(homeDir, '.nvm/versions/node/v22.0.0/bin'),
      '/usr/local/bin',
      '/opt/homebrew/bin',
      path.join(homeDir, '.local/bin'),
    );

    // Find any nvm node version directories
    const nvmDir = path.join(homeDir, '.nvm/versions/node');
    if (fs.existsSync(nvmDir)) {
      try {
        const versions = fs.readdirSync(nvmDir);
        for (const version of versions) {
          additionalPaths.push(path.join(nvmDir, version, 'bin'));
        }
      } catch {
        // Ignore errors
      }
    }
  }

  if (windows) {
    const seen = new Set<string>();
    return [...additionalPaths, ...existingPath.split(';')].filter(dir => {
      if (!/^[a-z]:[\\/]/i.test(dir) || dir.includes(';')) return false;
      const key = path.win32.normalize(dir).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).join(';');
  }
  return [...new Set([...additionalPaths, ...existingPath.split(path.delimiter)])]
    .filter(Boolean)
    .join(path.delimiter);
}
