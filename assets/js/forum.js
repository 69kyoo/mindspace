// Forum lobby: only for signed-in users. Shows who you are and lets you sign out.
import { supabase, isConfigured, loginUrl } from './supabaseClient.js';

const canvas = document.getElementById('brain');

async function startBackground() {
  try {
    const { startBrain } = await import('./brain.js');
    if (!startBrain(canvas, { budget: 9000 })) document.body.classList.add('no-webgl');
  } catch {
    document.body.classList.add('no-webgl');
  }
}

async function showProfile(session) {
  const user = session.user;
  const { data } = await supabase.from('profiles').select('username, avatar_url').eq('id', user.id).maybeSingle();
  const name = data?.username ?? user.user_metadata?.username ?? user.email ?? 'ismeretlen';
  document.getElementById('username').textContent = name;
  const avatarUrl = data?.avatar_url ?? user.user_metadata?.avatar_url;
  if (avatarUrl) {
    const img = document.getElementById('avatar');
    img.src = avatarUrl;
    img.hidden = false;
  }
  document.body.classList.remove('checking');
}

function guard() {
  if (!isConfigured) {
    location.replace(loginUrl());
    return;
  }
  // INITIAL_SESSION fires after supabase-js has read any tokens a Discord redirect put in the URL.
  const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') {
      if (!session) location.replace(loginUrl());
      else showProfile(session);
    } else if (event === 'SIGNED_OUT') {
      location.replace(loginUrl());
    }
  });
  addEventListener('pagehide', () => sub.subscription.unsubscribe());
}

document.getElementById('signout-btn').addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  await supabase.auth.signOut();
  location.replace(loginUrl());
});

guard();
startBackground();
