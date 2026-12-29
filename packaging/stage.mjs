import {cpSync, readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {version} from './update.js';
const [tag, file] = process.argv.slice(2);
const [major, minor, patch] = version(tag);
if (major > 2099 || minor > 999 || patch > 999 || !(major || minor || patch))
  throw Error('Tag cannot be represented as an Android version code');
const current = [major,minor,patch].join('.');
const dest = 'packaging/dist';
cpSync('web', dest, {recursive:true, filter: path => path !== 'web/shots'});
for (const name of readdirSync(dest).filter(n => /\.(html|js)$/.test(n))) {
  const path = dest + '/' + name;
  let source = readFileSync(path,'utf8').replace(/(['"`])\/(desk|live|arena|seer|traders)(?=['"`#?])/g,'$1/$2.html');
  if (name.endsWith('.html')) source = source.replace('<title>', '<script src="/network.js"></script><title>');
  writeFileSync(path,source);
}
for (const name of ['prompt.js','update.js','update.css','network.js']) cpSync('packaging/'+name,dest+'/'+name);
writeFileSync(dest+'/target.js', `import {check} from './prompt.js';
const current = ${JSON.stringify(current)}, file = ${JSON.stringify(file)};
check(current, file).catch(() => {});`);
writeFileSync(dest+'/home.html',readFileSync(dest+'/index.html'));
writeFileSync(dest+'/index.html',readFileSync(dest+'/live.html','utf8')
  .replace('href="/"','href="/home.html"')
  .replace('src="/live.js"></script>', 'src="/live.js"></script><link rel="stylesheet" href="/update.css"><script type="module" src="/target.js"></script>'));
console.log(major*1000000+minor*1000+patch);
