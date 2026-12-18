// Preloaded for every test file (bunfig.toml): removes the temporary folders the file's tests made.
import { afterAll } from "bun:test";
import { cleanScratch } from "./helpers.ts";

afterAll(cleanScratch);
