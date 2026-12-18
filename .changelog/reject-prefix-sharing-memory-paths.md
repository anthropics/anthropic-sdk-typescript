fix(memory): reject memory paths that only share the /memories prefix

Paths such as /memories2/notes.txt and /memoriesXYZ are now rejected instead of being remapped under the memory root. /memories itself and paths under /memories/ are unchanged.
