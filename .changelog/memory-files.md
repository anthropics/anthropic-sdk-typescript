fix(tools): keep the memory tool and the memory sync inside their folders

Both now refuse absolute symlinks, and the errors of the memory tool for existing files and paths outside `/memories` have a new text. Memory files with a backslash in their name now sync, and ones with a control or text-direction character no longer do.
