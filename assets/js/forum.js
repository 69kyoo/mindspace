// Forum entry: real Supabase API, or an in-memory demo with ?demo (?demo&guest = not a member yet).
import { render } from 'preact';
import { html } from 'htm/preact';
import { init } from './forum/actions.js';
import { App } from './forum/app.js';

const params = new URLSearchParams(location.search);
const loginUrl = new URL('index.html', location.href).href;

async function pickApi() {
  if (params.has('demo')) {
    const { createFakeApi } = await import('./forum/fakeApi.js');
    const demo = (window.mindspaceDemo = createFakeApi({ member: !params.has('guest') }));
    // A little life in the demo: someone types, a message lands in another room.
    setTimeout(() => demo.simulateTyping('r-altalanos', 'u-bence'), 2500);
    setTimeout(() => demo.simulateIncoming('r-zene', 'u-anna', 'ezt hallgassátok meg 🎧'), 5000);
    return demo;
  }
  const { isConfigured } = await import('./supabaseClient.js');
  if (!isConfigured) location.replace(loginUrl);
  return (await import('./forum/api.js')).api;
}

async function startBackground() {
  try {
    const [{ startBrain }, { pointBudget }] = await Promise.all([import('./brain.js'), import('./lib/pointBudget.js')]);
    const budget = pointBudget({ width: innerWidth, deviceMemory: navigator.deviceMemory, reducedMotion: false });
    if (!startBrain(document.getElementById('brain'), {
      budget: Math.round(budget * 1.5), skeleton: true, layout: 'right',
    })) document.body.classList.add('no-webgl');
  } catch {
    document.body.classList.add('no-webgl');
  }
}

addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
init(await pickApi(), { loginUrl });
render(html`<${App} />`, document.getElementById('app'));
startBackground();
