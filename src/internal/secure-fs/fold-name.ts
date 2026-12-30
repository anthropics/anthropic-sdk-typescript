/** One spelling for the names that some file system takes for one entry. Only for refusing: it folds too much. */
export function foldName(name: string, windows: boolean): string {
  // Lower case alone keeps the long s, the dotless i and the final sigma apart, upper case alone the capital sharp s.
  const folded = name
    .replace(/[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g, '')
    .normalize('NFD')
    .toLowerCase()
    .toUpperCase()
    .toLowerCase();
  return windows ? folded.replace(/:.*$/s, '').replace(/[. ]+$/, '') : folded;
}
