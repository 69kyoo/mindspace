// Shared app state (signals). Components read .value; only actions in app.js write.
import { signal, computed } from '@preact/signals';

export const me = signal(null);              // { id, username, avatar_url, role }
export const phase = signal('loading');      // loading | invite | chat | error
export const rooms = signal([]);
export const currentRoomId = signal(null);
export const messagesByRoom = signal({});    // roomId → Msg[] (top-level, sorted by id)
export const olderLeft = signal({});         // roomId → boolean (more history to load)
export const replyTo = signal(null);        // the message the composer is answering
export const quoted = signal(new Map());     // id → message fetched for a reply quote (not in the loaded page)
export const stats = signal(new Map());      // userId → member stats (badges are computed from these)
export const cardUserId = signal(null);      // whose profile card is open
export const profiles = signal(new Map());
export const reactionsByMessage = signal(new Map()); // messageId → [{ message_id, user_id, emoji }]
export const unread = signal(new Map());
export const online = signal([]);            // [{ id, username }]
export const typingByRoom = signal({});      // roomId → [username]
export const drawerOpen = signal(false);
export const notice = signal('');            // short error/info line at the top

export const currentRoom = computed(() => rooms.value.find((r) => r.id === currentRoomId.value) ?? null);
export const isAdmin = computed(() => me.value?.role === 'admin');
export const account = signal({ email: '', needsPassword: false }); // how I sign in
export const usernames = computed(() => [...profiles.value.values()].map((p) => p.username));

export const pins = signal([]);              // pinned messages of the main chat, newest pin first
export const search = signal({ open: false, query: '', results: null, busy: false });

export const dialog = signal(null); // null | 'profile' | 'invites' | 'members' | 'card'
