import { expect, test } from "bun:test";
import { join } from "node:path";

const WEB = join(import.meta.dir, "..", "skills", "web", "scripts", "web.mjs");

// `web providers` makes no network call; its output is longer than one byte.
for (const runtime of ["node", "bun"]) {
  test(`${runtime}: a reader that closes the pipe early gets no stack trace and the command exits 0`, () => {
    for (let i = 0; i < 5; i++) {
      const r = Bun.spawnSync(["bash", "-c", `${runtime} '${WEB}' providers | head -c 1 >/dev/null; echo "exit=\${PIPESTATUS[0]}" >&2`], { stderr: "pipe", stdout: "pipe" });
      const err = r.stderr.toString();
      expect(err).not.toContain("EPIPE");
      expect(err.trim()).toBe("exit=0");
    }
  });
}
