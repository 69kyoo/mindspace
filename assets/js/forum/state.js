// Shared app state (signals). Components read .value; only actions in app.js write.
import { signal, computed } from '@preact/signals';

export const me = signal(null);              // { id, username, avatar_url, role }
export const phase = signal('loading');      // loading | invite | chat | error
export const rooms = signal([]);
export const currentRoomId = signal(null);
export const messagesByRoom = signal({});    // roomId → Msg[] (top-level, sorted by id)
export const olderLeft = signal({});         // roomId → boolean (more history to load)
export const threadParentId = signal(null);
export const threadMessages = signal([]);
export const profiles = signal(new Map());
export const reactionsByMessage = signal(new Map()); // messageId → [{ message_id, user_id, emoji }]
export const replyCountByMessage = signal(new Map()); // messageId → number
export const unread = signal(new Map());
export const online = signal([]);            // [{ id, username }]
export const typingByRoom = signal({});      // roomId → [username]
export const drawerOpen = signal(false);
export const notice = signal('');            // short error/info line at the top

export const currentRoom = computed(() => rooms.value.find((r) => r.id === currentRoomId.value) ?? null);
export const isAdmin = computed(() => me.value?.role === 'admin');
export const usernames = computed(() => [...profiles.value.values()].map((p) => p.username));

export const dialog = signal(null); // null | 'profile' | 'invites' | 'admin'
