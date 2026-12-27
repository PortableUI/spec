import { linkNxIrProgram, prepareNxIrModule } from '@nx-lang/ir-runtime';
import { startSession, type NxSession } from '@nx-lang/ir-runtime/session';
import { HostMirror } from '@nx-lang/value-stream';
import { elementHtml } from '@portableui/renderer/html.ts';
import type { Element as UIElement } from '@portableui/renderer/types.ts';
import { toElement } from './values.ts';

/** A compiled program: the bytes of each module, by name. */
export type Modules = Record<string, Uint8Array>;

export interface ProgramOptions {
  /** The component to show. It is in the entry module. */
  root: string;
  arguments?: Record<string, never>;
}

/** Starts a program, and applies what it shows first. */
export function start(modules: Modules, entry: string, options: ProgramOptions): { session: NxSession; mirror: HostMirror } {
  const prepared = new Map(Object.entries(modules).map(([name, bytes]) => [name, prepareNxIrModule(bytes)]));
  const program = linkNxIrProgram(prepared.get(entry)!, { resolve: (name) => prepared.get(name) });
  const session = startSession(program, options);
  const mirror = new HostMirror();
  mirror.apply(session.firstBatch);
  return { session, mirror };
}

/** What a program shows first, for a page to have before its scripts run. */
export const firstHtml = (modules: Modules, entry: string, options: ProgramOptions, prefix: string): string =>
  elementHtml(toElement(start(modules, entry, options).mirror) as UIElement, prefix);

/** Modules that were written as base64, because that can go in a script. */
export const fromBase64 = (modules: Record<string, string>): Modules =>
  Object.fromEntries(
    Object.entries(modules).map(([name, text]) => [name, Uint8Array.from(atob(text), (c) => c.charCodeAt(0))])
  );
