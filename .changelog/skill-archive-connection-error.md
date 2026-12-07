fix(tools): raise APIConnectionError when a skill download loses its connection

A connection that drops while `extractSkillArchive()` reads the download used to raise the runtime's own error, which on Node is `TypeError: terminated`.
It now raises `APIConnectionError`, with the original error as its `cause`.
Code that looks for the old error around that call should check for `APIConnectionError` instead.
`setupSkills()` still logs the failure and goes on to the next skill.
