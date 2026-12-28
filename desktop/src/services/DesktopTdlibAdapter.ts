import fs from 'fs';
import path from 'path';

/**
 * Desktop TDLib native shared library adapter (`libtdjson.so` on Linux,
 * `tdjson.dll` on Windows, `libtdjson.dylib` on macOS).
 * Detects whether official desktop TDLib binaries are bundled alongside the app.
 */
export class DesktopTdlibAdapter {
  private readonly libPath: string | null;

  constructor(resourcesDir: string) {
    const libName =
      process.platform === 'win32'
        ? 'tdjson.dll'
        : process.platform === 'darwin'
          ? 'libtdjson.dylib'
          : 'libtdjson.so';
    const candidate = path.join(resourcesDir, 'tdlib', libName);
    this.libPath = fs.existsSync(candidate) ? candidate : null;
  }

  isAvailable(): boolean {
    return this.libPath !== null;
  }

  getLibraryPath(): string | null {
    return this.libPath;
  }
}
