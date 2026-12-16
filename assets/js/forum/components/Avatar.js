import { html } from 'htm/preact';
import { useEffect, useState } from 'preact/hooks';
import { getApi } from '../actions.js';
import { colorFor } from '../../lib/colors.js';

// Profile picture from our storage (or the Discord address an older account still has), or a coloured initial.
export function Avatar({ profile, size = 32 }) {
  const [src, setSrc] = useState(null);
  const path = profile?.avatar_url;
  useEffect(() => {
    let live = true;
    setSrc(null);
    if (path?.startsWith('blob:')) setSrc(path);
    else if (path) getApi().imageUrl(path, 'avatars').then((u) => live && setSrc(u)).catch(() => {});
    return () => { live = false; };
  }, [path]);
  const name = profile?.username ?? '?';
  const style = `--c:${colorFor(profile?.id ?? name)};width:${size}px;height:${size}px;font-size:${Math.max(11, Math.round(size * 0.4))}px`;
  return src
    ? html`<img class="avatar-img" src=${src} alt="" style=${style} loading="lazy" referrerpolicy="no-referrer" />`
    : html`<span class="avatar-initial" style=${style} aria-hidden="true">${name.slice(0, 1).toUpperCase()}</span>`;
}
