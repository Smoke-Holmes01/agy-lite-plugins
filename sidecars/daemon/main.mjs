import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ROOT_DIR } from '../../src/daemon/constants.mjs';
import { AgyLiteDaemon } from '../../src/daemon/daemon.mjs';
import { isMainEntry, registerDaemonShutdownSignals } from '../../src/daemon/pid-lock.mjs';

export function parseDaemonArgs(argv = process.argv) {
  const args = argv.slice(2);
  let once = false;
  let port = null;
  let rootDir = DEFAULT_ROOT_DIR;
  let portFile = null;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--once') once = true;
    else if (a === '--port' && args[i + 1]) port = parseInt(args[++i], 10);
    else if (a === '--root' && args[i + 1]) rootDir = path.resolve(args[++i]);
    else if (a === '--port-file' && args[i + 1]) portFile = path.resolve(args[++i]);
  }
  return { once, port, rootDir, portFile };
}

export async function runMain(argv = process.argv) {
  const opts = parseDaemonArgs(argv);
  const daemon = new AgyLiteDaemon({
    rootDir: opts.rootDir,
    overridePort: opts.port,
    portFile: opts.portFile,
    once: opts.once,
  });
  const sig = registerDaemonShutdownSignals(daemon);
  try {
    await daemon.start();
    if (opts.once) sig.dispose();
  } catch (err) {
    sig.dispose();
    console.error(`[agy-lite-daemon] fatal: ${err?.message || err}`);
    process.exitCode = 1;
  }
  return daemon;
}

const __filename = fileURLToPath(import.meta.url);
if (isMainEntry(process.argv[1], __filename)) {
  void runMain(process.argv);
}
