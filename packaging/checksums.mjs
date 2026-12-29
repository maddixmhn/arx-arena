import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function checksum(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const names = ['exe','dmg','deb','rpm','pkg.tar.zst','tar.gz','apk'];
  const lines = names.map(ext => {
    const name = 'arena.'+ext;
    return checksum(readFileSync('out/'+name))+'  '+name+'\n';
  });
  writeFileSync('out/SHA256SUMS', lines.join(''));
}
