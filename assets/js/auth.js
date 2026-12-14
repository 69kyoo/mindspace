// Wires the login / registration panel to Supabase Auth.
import { supabase, isConfigured, lobbyUrl } from './supabaseClient.js';
import { validateUsername, validateEmail, validatePassword } from './lib/validation.js';
import { authErrorMessage } from './lib/authErrors.js';

const NOT_CONFIGURED = 'A szerver még nincs beállítva. Próbáld később.';

export function initAuth({ brainReady }) {
  const form = document.getElementById('auth-form');
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const usernameField = form.querySelector('.field-username');
  const passwordInput = form.elements.password;
  const submit = document.getElementById('submit-btn');
  const discord = document.getElementById('discord-btn');
  const message = document.getElementById('auth-message');
  let mode = 'login';
  let busy = false;

  // Already signed in (or just back from Discord): go straight to the lobby.
  if (isConfigured) {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) location.replace(lobbyUrl());
    });
  }

  function say(text, ok = false) {
    message.textContent = text ?? '';
    message.classList.toggle('ok', ok);
  }

  function setMode(next) {
    mode = next;
    tabLogin.setAttribute('aria-selected', String(next === 'login'));
    tabRegister.setAttribute('aria-selected', String(next === 'register'));
    usernameField.hidden = next !== 'register';
    passwordInput.autocomplete = next === 'register' ? 'new-password' : 'current-password';
    submit.textContent = next === 'register' ? 'Fiók létrehozása' : 'Belépés';
    for (const input of form.elements) input.removeAttribute?.('aria-invalid');
    say('');
  }

  function setBusy(on) {
    busy = on;
    submit.disabled = on;
    discord.disabled = on;
  }

  function invalid(input, text) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    say(text);
  }

  async function enterLobby() {
    say('Sikerült. Belépés a térbe…', true);
    document.body.classList.add('leaving');
    const brain = await brainReady;
    if (brain) await brain.flyThrough();
    location.assign(lobbyUrl());
  }

  tabLogin.addEventListener('click', () => setMode('login'));
  tabRegister.addEventListener('click', () => setMode('register'));
  for (const tab of [tabLogin, tabRegister]) {
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const other = tab === tabLogin ? tabRegister : tabLogin;
        other.focus();
        other.click();
      }
    });
  }

  discord.addEventListener('click', async () => {
    if (busy) return;
    if (!isConfigured) return say(NOT_CONFIGURED);
    setBusy(true);
    say('Átirányítás a Discordra…', true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo: lobbyUrl() },
    });
    if (error) {
      setBusy(false);
      say(authErrorMessage(error));
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    for (const input of form.elements) input.removeAttribute?.('aria-invalid');

    const email = form.elements.email.value.trim();
    const password = passwordInput.value;
    const username = form.elements.username.value.trim();

    if (mode === 'register') {
      const u = validateUsername(username);
      if (u) return invalid(form.elements.username, u);
    }
    const em = validateEmail(email);
    if (em) return invalid(form.elements.email, em);
    const pw = validatePassword(password);
    if (pw) return invalid(passwordInput, pw);
    if (!isConfigured) return say(NOT_CONFIGURED);

    setBusy(true);
    say('');
    try {
      if (mode === 'register') {
        const { data: free, error: rpcError } = await supabase.rpc('username_available', { name: username });
        if (rpcError) throw rpcError;
        if (!free) {
          setBusy(false);
          return invalid(form.elements.username, authErrorMessage({ code: 'username_taken' }));
        }
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { data: { username } },
        });
        if (error) throw error;
        // With email confirmation on, Supabase returns no session and an empty identities list
        // for an address that already exists.
        if (!data.session) {
          if (data.user && data.user.identities?.length === 0) throw { code: 'user_already_exists' };
          setBusy(false);
          return say('Fiók létrehozva. Most lépj be az e-mail-címeddel.', true);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await enterLobby();
    } catch (err) {
      setBusy(false);
      say(authErrorMessage(err));
    }
  });

  setMode('login');
}
