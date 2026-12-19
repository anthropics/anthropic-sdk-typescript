export { betaMemoryTool } from '../../helpers/beta/memory';
export type { MemoryToolHandlers } from '../../helpers/beta/memory';

import type { MemoryToolHandlers } from '../../helpers/beta/memory';
import { Root, SecureFSError, TrustedPath } from '../../internal/secure-fs/node';
import { CallQueue } from '../../lib/internal/toolsets/core';
import { ToolError } from '../../lib/tools/ToolError';
import {
  BetaMemoryTool20250818CreateCommand,
  BetaMemoryTool20250818DeleteCommand,
  BetaMemoryTool20250818InsertCommand,
  BetaMemoryTool20250818RenameCommand,
  BetaMemoryTool20250818StrReplaceCommand,
  BetaMemoryTool20250818ViewCommand,
} from '../../resources/beta';

const ROOT_OPTIONS = { replacedFiles: 'owner-only' } as const;

function pathInMemories(memoryPath: string): string {
  if (!memoryPath.startsWith('/memories')) {
    throw new Error(`Path must start with /memories, got: ${memoryPath}`);
  }
  return memoryPath.slice('/memories'.length).replace(/^\/+/, '');
}

function refused(e: unknown): never {
  if (!(e instanceof SecureFSError)) throw e;
  throw Object.assign(new ToolError(`memory: ${e.message}`), { cause: e });
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0B';
  const k = 1024;
  const sizes = ['B', 'K', 'M', 'G'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const size = bytes / Math.pow(k, i);

  return (size % 1 === 0 ? size.toString() : size.toFixed(1)) + sizes[i];
}

const MAX_LINES = 999999;
const LINE_NUMBER_WIDTH = String(MAX_LINES).length;

export class BetaLocalFilesystemMemoryTool implements MemoryToolHandlers {
  private readonly root: Root;
  /** Calls that change files run one at a time, in the order they were made. */
  private readonly changeQueue = new CallQueue();

  constructor(basePath: string = './memory') {
    this.root = Root.at(TrustedPath.trust(basePath).child('memories'), ROOT_OPTIONS);
  }

  static async init(basePath: string = './memory'): Promise<BetaLocalFilesystemMemoryTool> {
    await Root.ensure(TrustedPath.trust(basePath).child('memories'), ROOT_OPTIONS);

    return new BetaLocalFilesystemMemoryTool(basePath);
  }

  private async read(memoryPath: string): Promise<string> {
    const data = await this.root.read(pathInMemories(memoryPath), { maxBytes: null }).catch(refused);
    if (!data) {
      throw new Error(`The path ${memoryPath} does not exist. Please provide a valid path.`);
    }
    return Buffer.from(data).toString('utf-8');
  }

  private async write(memoryPath: string, content: string, ifExists: 'replace' | 'refuse'): Promise<void> {
    await this.root.write(pathInMemories(memoryPath), content, { ifExists }).catch(refused);
  }

  async view(command: BetaMemoryTool20250818ViewCommand): Promise<string> {
    const target = pathInMemories(command.path);
    const stat = await this.root.stat(target).catch(refused);

    if (stat?.kind === 'dir') {
      const items: Array<{ size: string; path: string }> = [];

      await this.root
        .walk(target, { ifUnlistable: 'skip', maxEntries: null, maxDepth: 2 }, async (entry) => {
          const name = entry.path.split('/').pop()!;
          if (name.startsWith('.') || name === 'node_modules') {
            return 'skip';
          }
          const found =
            entry.kind === 'link' ? await this.root.stat(entry.path).catch(() => undefined) : entry;
          if (found?.kind === 'dir') {
            items.push({ size: formatFileSize(found.size), path: `${entry.path}/` });
          } else if (found?.kind === 'file') {
            items.push({ size: formatFileSize(found.size), path: entry.path });
          }
          return undefined;
        })
        .catch(refused);

      const header = `Here're the files and directories up to 2 levels deep in ${command.path}, excluding hidden items and node_modules:`;
      const dirSize = formatFileSize(stat.size);
      const lines = [
        `${dirSize}\t${command.path}`,
        ...items.map((item) => `${item.size}\t/memories/${item.path}`),
      ];

      return `${header}\n${lines.join('\n')}`;
    } else {
      const content = await this.read(command.path);
      const lines = content.split('\n');

      if (lines.length > MAX_LINES) {
        throw new Error(
          `File ${command.path} has too many lines (${
            lines.length
          }). Maximum is ${MAX_LINES.toLocaleString()} lines.`,
        );
      }

      let displayLines = lines;
      let startNum = 1;

      if (command.view_range && command.view_range.length === 2) {
        const startLine = Math.max(1, command.view_range[0]!) - 1;
        const endLine = command.view_range[1] === -1 ? lines.length : command.view_range[1];
        displayLines = lines.slice(startLine, endLine);
        startNum = startLine + 1;
      }

      const numberedLines = displayLines.map(
        (line, i) => `${String(i + startNum).padStart(LINE_NUMBER_WIDTH, ' ')}\t${line}`,
      );

      return `Here's the content of ${command.path} with line numbers:\n${numberedLines.join('\n')}`;
    }
  }

  create(command: BetaMemoryTool20250818CreateCommand): Promise<string> {
    return this.changeQueue.enqueue(null, async () => {
      await this.write(command.path, command.file_text, 'refuse');

      return `File created successfully at: ${command.path}`;
    });
  }

  str_replace(command: BetaMemoryTool20250818StrReplaceCommand): Promise<string> {
    return this.changeQueue.enqueue(null, async () => {
      const content = await this.read(command.path);

      const matchingLines: number[] = [];
      let line = 1;
      let previousMatch = 0;
      let searchFrom = 0;
      while (searchFrom <= content.length) {
        const match = content.indexOf(command.old_str, searchFrom);
        if (match === -1) break;
        line += content.slice(previousMatch, match).split('\n').length - 1;
        matchingLines.push(line);
        previousMatch = match;
        // An empty old_str matches at every position.
        searchFrom = match + Math.max(command.old_str.length, 1);
      }

      if (matchingLines.length === 0) {
        throw new Error(
          `No replacement was performed, old_str \`${command.old_str}\` did not appear verbatim in ${command.path}.`,
        );
      } else if (matchingLines.length > 1) {
        const lines = [...new Set(matchingLines)].join(', ');
        throw new Error(
          `No replacement was performed. Multiple occurrences of old_str \`${command.old_str}\` in lines: ${lines}. Please ensure it is unique`,
        );
      }

      const newContent = content.replace(command.old_str, () => command.new_str ?? '');
      await this.write(command.path, newContent, 'replace');

      const newLines = newContent.split('\n');
      const changedLineIndex = matchingLines[0]! - 1;
      const contextStart = Math.max(0, changedLineIndex - 2);
      const contextEnd = Math.min(newLines.length, changedLineIndex + 3);
      const snippet = newLines.slice(contextStart, contextEnd).map((line, i) => {
        const lineNum = contextStart + i + 1;
        return `${String(lineNum).padStart(LINE_NUMBER_WIDTH, ' ')}\t${line}`;
      });

      return `The memory file has been edited. Here is the snippet showing the change (with line numbers):\n${snippet.join(
        '\n',
      )}`;
    });
  }

  insert(command: BetaMemoryTool20250818InsertCommand): Promise<string> {
    return this.changeQueue.enqueue(null, async () => {
      const content = await this.read(command.path);
      const lines = content.split('\n');

      if (command.insert_line < 0 || command.insert_line > lines.length) {
        throw new Error(
          `Invalid \`insert_line\` parameter: ${command.insert_line}. It should be within the range of lines of the file: [0, ${lines.length}]`,
        );
      }

      lines.splice(command.insert_line, 0, command.insert_text.replace(/\n$/, ''));
      await this.write(command.path, lines.join('\n'), 'replace');
      return `The file ${command.path} has been edited.`;
    });
  }

  delete(command: BetaMemoryTool20250818DeleteCommand): Promise<string> {
    return this.changeQueue.enqueue(null, async () => {
      const target = pathInMemories(command.path);
      await this.root
        .remove(target)
        .catch((e) => {
          if (e.code === 'not-found') throw new Error(`The path ${command.path} does not exist`);
          if (e.code !== 'not-a-file') throw e;
          return this.root.removeTree(target);
        })
        .catch(refused);

      return `Successfully deleted ${command.path}`;
    });
  }

  rename(command: BetaMemoryTool20250818RenameCommand): Promise<string> {
    return this.changeQueue.enqueue(null, async () => {
      await this.root
        .rename(pathInMemories(command.old_path), pathInMemories(command.new_path))
        .catch(refused);

      return `Successfully renamed ${command.old_path} to ${command.new_path}`;
    });
  }
}
