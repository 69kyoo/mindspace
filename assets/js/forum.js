// The forum: real Supabase API, or an in-memory demo with ?demo (?demo&guest = not a member yet,
// ?demo&nopassword = an account that has no password yet).
// Opened on its own page (forum.html), or by the login page inside itself, so that the figure
// can turn from brain to body without a break.
import { render } from 'preact';
import { html } from 'htm/preact';
import { init } from './forum/actions.js';
import { App } from './forum/app.js';
import { connectFigure } from './forum/figureLink.js';
import { openStage } from './figure/stage.js';

const params = new URLSearchParams(location.search);
const loginUrl = new URL('index.html', location.href).href;

async function pickApi() {
  if (params.has('demo')) {
    const { createFakeApi } = await import('./forum/fakeApi.js');
    const demo = (window.mindspaceDemo = createFakeApi({ member: !params.has('guest'), password: !params.has('nopassword') }));
    // A little life in the demo: someone types, then a message mentions you.
    setTimeout(() => demo.simulateTyping('r-fo', 'u-bence'), 2500);
    setTimeout(() => demo.simulateIncoming('r-fo', 'u-anna', '@kyoo ezt hallgasd meg 🎧'), 5000);
    return demo;
  }
  const { isConfigured } = await import('./supabaseClient.js');
  if (!isConfigured) location.replace(loginUrl);
  return (await import('./forum/api.js')).api;
}

/** @param {{ figure?: object | null }} [opts] figure: one that is already on the page */
export async function openForum({ figure } = {}) {
  init(await pickApi(), { loginUrl });
  render(html`<${App} />`, document.getElementById('app'));
  // the chat is up; the body may take its time
  const body = figure === undefined ? await openStage(document.getElementById('brain'), { start: 'skeleton' }) : figure;
  connectFigure(body).catch((err) => console.warn('A 3D alak nem kapcsolódott:', err));
}

if (document.body.classList.contains('chat-page')) {
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  openForum();
}
