import {repo, offer} from './update.js';


export async function check(current, file) {
  const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    cache: 'no-store', signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) return;
  const update = offer(await response.json(), current, file);
  if (!update) return;
  const fa = document.documentElement.lang === 'fa';
  const t = (en, persian) => fa ? persian : en;
  const dialog = document.createElement('dialog');
  dialog.id = 'arx-update';
  dialog.dir = fa ? 'rtl' : 'ltr';
  dialog.setAttribute('aria-labelledby','update-title');
  dialog.innerHTML = `<h2 id="update-title"></h2><p dir="ltr" lang="en"></p>
    <div role="status"></div><footer><button></button><button></button></footer>`;
  dialog.querySelector('h2').textContent = t('ARX Arena update ', 'به‌روزرسانی آرنا ') + update.tag;
  dialog.querySelector('p').textContent = update.notes;
  const [later, open] = dialog.querySelectorAll('button');
  const status = dialog.querySelector('div');
  later.textContent = t('Later','بعداً');
  later.onclick = () => dialog.close();
  open.textContent = t('Download and open', 'دریافت و باز کردن');
  open.onclick = async () => {
    open.disabled = later.disabled = true;
    dialog.oncancel = e => e.preventDefault();
    status.textContent = t('Downloading and checking the file…','در حال دریافت و بررسی فایل…');
    try {
      const {url, digest} = update;
      if (window.__TAURI__) await window.__TAURI__.core.invoke('install', {url, digest});
      else await window.Capacitor.Plugins.ArenaUpdate.install({url, digest});
      dialog.close();
    } catch {
      status.textContent = t('Could not download, verify or open the file. Try again.',
        'دریافت، بررسی یا باز کردن فایل انجام نشد. دوباره تلاش کنید.');
    } finally {
      open.disabled = later.disabled = false;
      dialog.oncancel = null;
    }
  };
  document.body.append(dialog);
  dialog.showModal();
}
