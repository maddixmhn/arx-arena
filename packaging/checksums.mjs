import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function checksum(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Without these there is no release. The Mac image joins when a Mac runner came.
  const names = ['exe','deb','rpm','pkg.tar.zst','tar.gz'];
  if (existsSync('out/arena.dmg')) names.push('dmg');
  const lines = names.map(ext => {
    const name = 'arena.'+ext;
    return checksum(readFileSync('out/'+name))+'  '+name+'\n';
  });
  writeFileSync('out/SHA256SUMS', lines.join(''));
}
