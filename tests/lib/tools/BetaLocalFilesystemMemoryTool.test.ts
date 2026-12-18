import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { BetaLocalFilesystemMemoryTool, betaMemoryTool } from '../../../src/tools/memory/node';

async function getDirectorySnapshot(basePath: string): Promise<Record<string, string>> {
  const snapshot: Record<string, string> = {};

  async function walk(dir: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const relativePath = path.relative(basePath, fullPath);
        const content = await fs.readFile(fullPath, 'utf-8');
        snapshot[relativePath] = content;
      }
    }
  }

  try {
    await walk(basePath);
  } catch (error) {
    // Directory might not exist or be empty
  }

  return snapshot;
}

describe('BetaLocalFilesystemMemoryTool', () => {
  const itPosix = process.platform === 'win32' ? it.skip : it;
  let tempDir: string;
  let tool: BetaLocalFilesystemMemoryTool;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-test-'));
    tool = await BetaLocalFilesystemMemoryTool.init(tempDir);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  describe('create', () => {
    it('should create a file successfully', async () => {
      const result = await tool.create({
        command: 'create',
        file_text: 'Hello, World!',
        path: '/memories/test_file.txt',
      });

      expect(result).toBe('File created successfully at: /memories/test_file.txt');

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({
        'memories/test_file.txt': 'Hello, World!',
      });
    });

    it('should error if file already exists', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Original',
        path: '/memories/existing.txt',
      });

      await expect(
        tool.create({
          command: 'create',
          file_text: 'New',
          path: '/memories/existing.txt',
        }),
      ).rejects.toThrow('memory: already exists: "existing.txt"');
    });
  });

  describe('view', () => {
    it('should view a file with line numbers', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nLine 2\nLine 3',
        path: '/memories/view_test.txt',
      });

      const result = await tool.view({
        command: 'view',
        path: '/memories/view_test.txt',
      });

      expect(result).toMatchInlineSnapshot(`
"Here's the content of /memories/view_test.txt with line numbers:
     1	Line 1
     2	Line 2
     3	Line 3"
`);
    });

    it('should view a directory', async () => {
      await tool.create({
        command: 'create',
        file_text: 'File 1',
        path: '/memories/dir/file1.txt',
      });

      await tool.create({
        command: 'create',
        file_text: 'File 2',
        path: '/memories/dir/file2.txt',
      });

      const result = await tool.view({
        command: 'view',
        path: '/memories/dir',
      });

      expect(result).toContain("Here're the files and directories up to 2 levels deep in /memories/dir");
      expect(result).toContain('/memories/dir');
      expect(result).toContain('/memories/dir/file1.txt');
      expect(result).toContain('/memories/dir/file2.txt');
    });

    it('should view file with range', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nLine 2\nLine 3\nLine 4\nLine 5',
        path: '/memories/range_test.txt',
      });

      const result = await tool.view({
        command: 'view',
        path: '/memories/range_test.txt',
        view_range: [2, 4],
      });

      expect(result).toMatchInlineSnapshot(`
"Here's the content of /memories/range_test.txt with line numbers:
     2	Line 2
     3	Line 3
     4	Line 4"
`);
    });

    it('should error for non-existent file', async () => {
      await expect(
        tool.view({
          command: 'view',
          path: '/memories/nonexistent.txt',
        }),
      ).rejects.toThrow('The path /memories/nonexistent.txt does not exist. Please provide a valid path.');
    });

    it('should error for files with too many lines', async () => {
      const tooManyLines = Array(1000000).fill('line').join('\n');
      await tool.create({
        command: 'create',
        file_text: tooManyLines,
        path: '/memories/huge.txt',
      });

      await expect(
        tool.view({
          command: 'view',
          path: '/memories/huge.txt',
        }),
      ).rejects.toThrow(/Maximum is 999,999 lines/);
    });
  });

  describe('str_replace', () => {
    it('should replace string in file', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nOld Text\nLine 3',
        path: '/memories/replace_test.txt',
      });

      const result = await tool.str_replace({
        command: 'str_replace',
        path: '/memories/replace_test.txt',
        old_str: 'Old Text',
        new_str: 'New Text',
      });

      expect(result).toMatchInlineSnapshot(`
"The memory file has been edited. Here is the snippet showing the change (with line numbers):
     1	Line 1
     2	New Text
     3	Line 3"
`);

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({
        'memories/replace_test.txt': 'Line 1\nNew Text\nLine 3',
      });
    });

    it('should write $ sequences in new_str literally', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nOld Text\nLine 3',
        path: '/memories/replace_test.txt',
      });

      await tool.str_replace({
        command: 'str_replace',
        path: '/memories/replace_test.txt',
        old_str: 'Old Text',
        new_str: "$$x^2$$ $& $` $'",
      });

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({
        'memories/replace_test.txt': "Line 1\n$$x^2$$ $& $` $'\nLine 3",
      });
    });

    it.each([
      {
        name: 'an old_str that spans lines',
        file_text: 'Line 1\nLine 2\nLine 3',
        old_str: 'Line 1\nLine 2',
        expected: 'New\nLine 3',
      },
      {
        name: 'an old_str that spans CRLF lines',
        file_text: 'Line 1\r\nLine 2\r\nLine 3',
        old_str: 'Line 1\r\nLine 2',
        expected: 'New\r\nLine 3',
      },
      { name: 'an old_str that is only a line break', file_text: 'a\nb', old_str: '\n', expected: 'aNewb' },
      { name: 'an old_str that overlaps itself', file_text: 'aaa', old_str: 'aa', expected: 'Newa' },
      { name: 'an empty old_str in an empty file', file_text: '', old_str: '', expected: 'New' },
    ])('should replace $name', async ({ file_text, old_str, expected }) => {
      await tool.create({ command: 'create', file_text, path: '/memories/replace_test.txt' });

      await tool.str_replace({
        command: 'str_replace',
        path: '/memories/replace_test.txt',
        old_str,
        new_str: 'New',
      });

      expect(await getDirectorySnapshot(tempDir)).toEqual({ 'memories/replace_test.txt': expected });
    });

    it('should show the snippet around the line where a multi-line old_str started', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7',
        path: '/memories/replace_test.txt',
      });

      const result = await tool.str_replace({
        command: 'str_replace',
        path: '/memories/replace_test.txt',
        old_str: 'Line 4\nLine 5',
        new_str: 'New Text',
      });

      expect(result).toMatchInlineSnapshot(`
"The memory file has been edited. Here is the snippet showing the change (with line numbers):
     2	Line 2
     3	Line 3
     4	New Text
     5	Line 6
     6	Line 7"
`);
    });

    it('should delete old_str when the model leaves new_str out', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nOld Text\nLine 3',
        path: '/memories/replace_test.txt',
      });

      const memory = betaMemoryTool(tool);
      await memory.run(
        memory.parse({ command: 'str_replace', path: '/memories/replace_test.txt', old_str: 'Old ' }),
      );

      expect(await getDirectorySnapshot(tempDir)).toEqual({
        'memories/replace_test.txt': 'Line 1\nText\nLine 3',
      });
    });

    it('should throw error when string not found', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Hello, World!',
        path: '/memories/replace_test.txt',
      });

      await expect(
        tool.str_replace({
          command: 'str_replace',
          path: '/memories/replace_test.txt',
          old_str: 'NotFound',
          new_str: 'Python',
        }),
      ).rejects.toThrow(
        'No replacement was performed, old_str `NotFound` did not appear verbatim in /memories/replace_test.txt.',
      );
    });

    it.each([
      { name: 'on separate lines', file_text: 'Hello\nMiddle\nHello', old_str: 'Hello', lines: '1, 3' },
      { name: 'on one line', file_text: 'Hello Hello', old_str: 'Hello', lines: '1' },
      { name: 'on one line and another', file_text: 'Hello Hello\nHello', old_str: 'Hello', lines: '1, 2' },
      { name: 'spanning lines', file_text: 'a\nb\nc\na\nb', old_str: 'a\nb', lines: '1, 4' },
      { name: 'side by side', file_text: 'aaaa', old_str: 'aa', lines: '1' },
      { name: 'of an empty old_str in one line', file_text: 'abc', old_str: '', lines: '1' },
      { name: 'of an empty old_str in several lines', file_text: 'a\nb', old_str: '', lines: '1, 2' },
    ])('should throw error for multiple occurrences $name', async ({ file_text, old_str, lines }) => {
      await tool.create({ command: 'create', file_text, path: '/memories/replace_test.txt' });

      await expect(
        tool.str_replace({
          command: 'str_replace',
          path: '/memories/replace_test.txt',
          old_str,
          new_str: 'Hi',
        }),
      ).rejects.toThrow(
        `No replacement was performed. Multiple occurrences of old_str \`${old_str}\` in lines: ${lines}. Please ensure it is unique`,
      );

      expect(await getDirectorySnapshot(tempDir)).toEqual({ 'memories/replace_test.txt': file_text });
    });

    it('should throw error for non-existent file', async () => {
      await expect(
        tool.str_replace({
          command: 'str_replace',
          path: '/memories/nonexistent.txt',
          old_str: 'old',
          new_str: 'new',
        }),
      ).rejects.toThrow('The path /memories/nonexistent.txt does not exist. Please provide a valid path.');
    });
  });

  describe('insert', () => {
    it('should insert text at specified line', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nLine 2',
        path: '/memories/insert_test.txt',
      });

      const result = await tool.insert({
        command: 'insert',
        path: '/memories/insert_test.txt',
        insert_line: 1,
        insert_text: 'Inserted Line',
      });

      expect(result).toBe('The file /memories/insert_test.txt has been edited.');

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({
        'memories/insert_test.txt': 'Line 1\nInserted Line\nLine 2',
      });
    });

    it('should insert at beginning of file', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nLine 2',
        path: '/memories/insert_test.txt',
      });

      await tool.insert({
        command: 'insert',
        path: '/memories/insert_test.txt',
        insert_line: 0,
        insert_text: 'First Line',
      });

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({
        'memories/insert_test.txt': 'First Line\nLine 1\nLine 2',
      });
    });

    it('should insert at end of file', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nLine 2',
        path: '/memories/insert_test.txt',
      });

      await tool.insert({
        command: 'insert',
        path: '/memories/insert_test.txt',
        insert_line: 2,
        insert_text: 'Last Line',
      });

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({
        'memories/insert_test.txt': 'Line 1\nLine 2\nLast Line',
      });
    });

    it('should throw error for non-existent file', async () => {
      await expect(
        tool.insert({
          command: 'insert',
          path: '/memories/nonexistent.txt',
          insert_line: 0,
          insert_text: 'text',
        }),
      ).rejects.toThrow('The path /memories/nonexistent.txt does not exist. Please provide a valid path.');
    });

    it('should throw error for invalid insert_line', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Line 1\nLine 2',
        path: '/memories/insert_test.txt',
      });

      await expect(
        tool.insert({
          command: 'insert',
          path: '/memories/insert_test.txt',
          insert_line: 10,
          insert_text: 'text',
        }),
      ).rejects.toThrow(
        'Invalid `insert_line` parameter: 10. It should be within the range of lines of the file: [0, 2]',
      );
    });
  });

  describe('delete', () => {
    it('should delete a file', async () => {
      await tool.create({
        command: 'create',
        file_text: 'To be deleted',
        path: '/memories/delete_me.txt',
      });

      const result = await tool.delete({
        command: 'delete',
        path: '/memories/delete_me.txt',
      });

      expect(result).toBe('Successfully deleted /memories/delete_me.txt');

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({});
    });

    it('should delete a directory', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Content',
        path: '/memories/subdir/file.txt',
      });

      const result = await tool.delete({
        command: 'delete',
        path: '/memories/subdir',
      });

      expect(result).toBe('Successfully deleted /memories/subdir');

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({});
    });

    it('should throw error when file not found', async () => {
      await expect(
        tool.delete({
          command: 'delete',
          path: '/memories/nonexistent.txt',
        }),
      ).rejects.toThrow('The path /memories/nonexistent.txt does not exist');
    });

    it('should not allow deleting /memories', async () => {
      await expect(
        tool.delete({
          command: 'delete',
          path: '/memories',
        }),
      ).rejects.toThrow('memory: not a path');
      expect(await fs.readdir(path.join(tempDir, 'memories'))).toEqual([]);
    });
  });

  describe('rename', () => {
    it('should rename to a nested path', async () => {
      await tool.create({
        command: 'create',
        file_text: 'Content',
        path: '/memories/file.txt',
      });

      const result = await tool.rename({
        command: 'rename',
        old_path: '/memories/file.txt',
        new_path: '/memories/nested/dir/file.txt',
      });

      expect(result).toBe('Successfully renamed /memories/file.txt to /memories/nested/dir/file.txt');

      const dirSnapshot = await getDirectorySnapshot(tempDir);
      expect(dirSnapshot).toEqual({
        'memories/nested/dir/file.txt': 'Content',
      });
    });
  });

  describe('calls made at the same time', () => {
    const file = '/memories/shared.txt';

    it('should keep every edit to one file', async () => {
      await tool.create({ command: 'create', file_text: 'a\nb\nc', path: file });

      await Promise.all([
        tool.str_replace({ command: 'str_replace', path: file, old_str: 'a', new_str: 'A' }),
        tool.str_replace({ command: 'str_replace', path: file, old_str: 'b', new_str: 'B' }),
        tool.insert({ command: 'insert', path: file, insert_line: 3, insert_text: 'd' }),
      ]);

      expect(await getDirectorySnapshot(tempDir)).toEqual({ 'memories/shared.txt': 'A\nB\nc\nd' });
    });

    it('should change files in the order the calls were made', async () => {
      await Promise.all([
        tool.create({ command: 'create', file_text: 'a', path: file }),
        tool.str_replace({ command: 'str_replace', path: file, old_str: 'a', new_str: 'A' }),
        tool.rename({ command: 'rename', old_path: file, new_path: '/memories/renamed.txt' }),
        tool.create({ command: 'create', file_text: 'b', path: file }),
        tool.insert({ command: 'insert', path: '/memories/renamed.txt', insert_line: 1, insert_text: 'c' }),
        tool.delete({ command: 'delete', path: file }),
      ]);

      expect(await getDirectorySnapshot(tempDir)).toEqual({ 'memories/renamed.txt': 'A\nc' });
    });

    it('should run the calls that follow one that fails', async () => {
      await tool.create({ command: 'create', file_text: 'a', path: file });

      const results = await Promise.allSettled([
        tool.str_replace({ command: 'str_replace', path: file, old_str: 'missing', new_str: 'A' }),
        tool.str_replace({ command: 'str_replace', path: file, old_str: 'a', new_str: 'A' }),
      ]);

      expect(results.map((result) => result.status)).toEqual(['rejected', 'fulfilled']);
      expect(await getDirectorySnapshot(tempDir)).toEqual({ 'memories/shared.txt': 'A' });
    });
  });

  it.each([
    { name: 'a Proxy of the tool', wrap: () => new Proxy(tool, {}) },
    { name: 'an object that inherits from the tool', wrap: (): typeof tool => Object.create(tool) },
  ])('should change files through $name', async ({ wrap }) => {
    const memory = betaMemoryTool(wrap());

    await memory.run({ command: 'create', file_text: 'a', path: '/memories/wrapped.txt' });
    await memory.run({ command: 'str_replace', path: '/memories/wrapped.txt', old_str: 'a', new_str: 'A' });

    expect(await getDirectorySnapshot(tempDir)).toEqual({ 'memories/wrapped.txt': 'A' });
  });

  it('should refuse a command that is not a memory command', async () => {
    await tool.create({ command: 'create', file_text: 'a', path: '/memories/kept.txt' });
    const memory = betaMemoryTool(tool);

    expect(() => memory.run(memory.parse({ command: 'runDelete', path: '/memories/kept.txt' }))).toThrow(
      'runDelete not implemented',
    );

    expect(await getDirectorySnapshot(tempDir)).toEqual({ 'memories/kept.txt': 'a' });
  });

  describe('path validation', () => {
    it('should reject paths not starting with /memories', async () => {
      await expect(
        tool.create({
          command: 'create',
          file_text: 'Invalid',
          path: '/invalid/path.txt',
        }),
      ).rejects.toThrow('Path must start with /memories');
    });
  });

  describe('symlink validation', () => {
    let outsideDir: string;

    beforeEach(async () => {
      outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), 'outside-'));
      await fs.writeFile(path.join(outsideDir, 'secret.txt'), 'sensitive data', 'utf-8');
    });

    afterEach(async () => {
      await fs.rm(outsideDir, { recursive: true, force: true });
    });

    it('should reject symlink pointing outside /memories', async () => {
      const memoriesPath = path.join(tempDir, 'memories');
      const symlinkPath = path.join(memoriesPath, 'escape_link');

      await fs.symlink(outsideDir, symlinkPath, 'dir');

      await expect(
        tool.view({
          command: 'view',
          path: '/memories/escape_link/secret.txt',
        }),
      ).rejects.toThrow('memory: path leads outside the root: "escape_link/secret.txt"');
    });

    it('should list symlinks only when they stay inside /memories', async () => {
      const memoriesPath = path.join(tempDir, 'memories');
      await fs.mkdir(path.join(memoriesPath, 'sub'));
      await fs.writeFile(path.join(memoriesPath, 'sub', 'notes.txt'), 'hello', 'utf-8');
      await fs.symlink(path.join('sub', 'notes.txt'), path.join(memoriesPath, 'inside_file'), 'file');
      await fs.symlink(outsideDir, path.join(memoriesPath, 'outside_dir'), 'dir');
      await fs.symlink(path.join(outsideDir, 'secret.txt'), path.join(memoriesPath, 'outside_file'), 'file');
      await fs.symlink(outsideDir, path.join(memoriesPath, 'sub', 'nested_outside_dir'), 'dir');

      const result = await tool.view({ command: 'view', path: '/memories' });

      const listed = result
        .split('\n')
        .slice(2)
        .map((line) => line.split('\t')[1]);
      expect(listed).toEqual(['/memories/inside_file', '/memories/sub/', '/memories/sub/notes.txt']);
    });
  });

  describe('line endings', () => {
    const CRLF_CONTENT = 'line1\r\nline2\r\nline3\r\n';

    async function writeRaw(name: string, content: string): Promise<string> {
      const filePath = path.join(tempDir, 'memories', name);
      await fs.writeFile(filePath, Buffer.from(content, 'utf-8'));
      return filePath;
    }

    it('view returns CRLF line endings intact', async () => {
      await writeRaw('crlf.txt', CRLF_CONTENT);

      const result = await tool.view({ command: 'view', path: '/memories/crlf.txt' });

      // view splits on '\n' only, so each numbered line keeps its trailing '\r'.
      expect(result).toBe(
        "Here's the content of /memories/crlf.txt with line numbers:\n" +
          '     1\tline1\r\n' +
          '     2\tline2\r\n' +
          '     3\tline3\r\n' +
          '     4\t',
      );
      expect(result).toContain('line1\r\n');
      expect(result).not.toMatch(/line\d(?!\r)\n/);
    });

    it("insert does not rewrite the other lines' CRLF endings", async () => {
      const filePath = await writeRaw('crlf.txt', CRLF_CONTENT);

      await tool.insert({
        command: 'insert',
        path: '/memories/crlf.txt',
        insert_line: 1,
        insert_text: 'inserted',
      });

      // The inserted line is joined with '\n'; the pre-existing lines keep their '\r\n'.
      const onDisk = await fs.readFile(filePath);
      expect(onDisk.equals(Buffer.from('line1\r\ninserted\nline2\r\nline3\r\n', 'utf-8'))).toBe(true);
    });
  });

  itPosix('should keep an edited file private to its owner', async () => {
    const filePath = path.join(tempDir, 'memories', 'shared.txt');
    await fs.writeFile(filePath, 'old', { mode: 0o644 });

    await tool.str_replace({
      command: 'str_replace',
      path: '/memories/shared.txt',
      old_str: 'old',
      new_str: 'new',
    });

    expect((await fs.stat(filePath)).mode & 0o777).toBe(0o600);
  });
});
