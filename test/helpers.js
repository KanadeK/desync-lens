import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve, sep } from "node:path";

const TEMP_ROOT = resolve(".tmp", "tests");

export async function makeTempDirectory(prefix = "case-") {
  await mkdir(TEMP_ROOT, { recursive: true });
  return mkdtemp(`${TEMP_ROOT}${sep}${prefix}`);
}

export async function removeTempDirectory(path) {
  const absolute = resolve(path);
  if (!absolute.startsWith(`${TEMP_ROOT}${sep}`)) {
    throw new Error(`Refusing to remove test path outside ${TEMP_ROOT}`);
  }
  await rm(absolute, { recursive: true, force: true });
}

export class TextSink {
  constructor() {
    this.value = "";
  }

  write(chunk) {
    this.value += String(chunk);
    return true;
  }
}
