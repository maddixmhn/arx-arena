export const repo = 'maddixmhn/arx-arena';
export function version(tag) {
  const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(tag);
  if (!match) throw Error('Expected a stable version');
  const parts = match.slice(1).map(Number);
  if (!parts.every(Number.isSafeInteger)) throw Error('Version overflow');
  return parts;
}

export function newer(tag, current) {
  const a = version(tag), b = version(current);
  const i = a.findIndex((n, i) => n !== b[i]);
  return i !== -1 && a[i] > b[i];
}

export function offer(release, current, file) {
  if (release.draft || release.prerelease || !newer(release.tag_name, current)) return null;
  const tag = release.tag_name;
  const asset = release.assets.find(a => a.name === file);
  const url = `https://github.com/${repo}/releases/download/${tag}/${file}`;
  if (!tag.startsWith('v') || asset?.browser_download_url !== url ||
      !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) return null;
  return {tag, notes: release.body || '', digest: asset.digest.slice(7), url};
}
