// The body as a map of the community: which regions each structure offers, and what each of them
// tells. Everything told is counted from what is really loaded; nothing is made up. Pure.
const BRAIN = ['frontal', 'parietal', 'temporal', 'occipital', 'limbic', 'cerebellum', 'stem'];
const HEART = ['ventricles', 'atria', 'aorta', 'pulmonary', 'cava', 'coronary'];

export const STRUCTURES = [
  { id: 'skeleton', hu: 'Csontváz', note: 'A fő chat teste' },
  { id: 'brain', hu: 'Agy', note: 'Emlékezet és keresés' },
  { id: 'heart', hu: 'Szív', note: 'Az emberek' },
  { id: 'nerves', hu: 'Idegrendszer', note: 'Ami éppen történik' },
];

// keys: regions of figure.json; story: what it tells; from: where it is best seen from
export const REGIONS = {
  skeleton: [
    { id: 'skull', keys: ['skull'], hu: 'Koponya', latin: 'Cranium', story: 'me', from: [0.6, 0.1, 1] },
    { id: 'brain', keys: BRAIN, hu: 'Agy', latin: 'Encephalon', story: 'memory', from: [1, 0.2, 0.4] },
    { id: 'jaw', keys: ['jaw'], hu: 'Állkapocs', latin: 'Mandibula', story: 'typing', from: [0.5, -0.1, 1] },
    { id: 'spine', keys: ['neck', 'spine'], hu: 'Gerinc', latin: 'Columna vertebralis', story: 'pins', from: [-0.75, 0.1, -1] },
    { id: 'ribs', keys: ['ribs'], hu: 'Bordakosár', latin: 'Cavea thoracis', story: 'today', from: [0.5, 0.05, 1] },
    { id: 'heart', keys: HEART, hu: 'Szív', latin: 'Cor', story: 'online', from: [0.35, 0.05, 1] },
    { id: 'shoulders', keys: ['shoulders'], hu: 'Vállöv', latin: 'Cingulum pectorale' },
    { id: 'arms', keys: ['arms'], hu: 'Karok', latin: 'Humerus, radius, ulna', story: 'replies' },
    { id: 'hands', keys: ['hands'], hu: 'Kezek', latin: 'Ossa manus', story: 'reactions' },
    { id: 'pelvis', keys: ['pelvis'], hu: 'Medence', latin: 'Pelvis', story: 'members' },
    { id: 'legs', keys: ['legs'], hu: 'Lábak', latin: 'Femur, tibia, fibula' },
    { id: 'feet', keys: ['feet'], hu: 'Lábfejek', latin: 'Ossa pedis', story: 'oldest', from: [0.6, 0.35, 1] },
  ],
  brain: [
    { id: 'frontal', keys: ['frontal'], hu: 'Homloklebeny', latin: 'Lobus frontalis', story: 'search', from: [0.7, 0.25, 1] },
    { id: 'parietal', keys: ['parietal'], hu: 'Fali lebeny', latin: 'Lobus parietalis', story: 'mentions', from: [0.8, 0.8, -0.35] },
    { id: 'temporal', keys: ['temporal'], hu: 'Halántéklebeny', latin: 'Lobus temporalis', story: 'latest', from: [1, -0.1, 0.2] },
    { id: 'occipital', keys: ['occipital'], hu: 'Nyakszirtlebeny', latin: 'Lobus occipitalis', story: 'images', from: [0.6, 0.1, -1] },
    { id: 'limbic', keys: ['limbic'], hu: 'Limbikus rendszer', latin: 'Systema limbicum', story: 'favourite', from: [1, 0.1, 0.1] },
    { id: 'cerebellum', keys: ['cerebellum'], hu: 'Kisagy', latin: 'Cerebellum', story: 'replies', from: [0.5, -0.25, -1] },
    { id: 'stem', keys: ['stem'], hu: 'Agytörzs', latin: 'Truncus encephali', story: 'online', from: [0.9, -0.3, 0.4] },
  ],
  heart: [
    { id: 'ventricles', keys: ['ventricles'], hu: 'Kamrák', latin: 'Ventriculi cordis', story: 'online', from: [0.2, 0, 1] },
    { id: 'atria', keys: ['atria'], hu: 'Pitvarok', latin: 'Atria cordis', story: 'members', from: [-0.6, 0.2, 0.8] },
    { id: 'aorta', keys: ['aorta'], hu: 'Aorta', latin: 'Aorta', story: 'today', from: [0.1, 0.3, 1] },
    { id: 'pulmonary', keys: ['pulmonary'], hu: 'Tüdőerek', latin: 'Vasa pulmonalia', story: 'replies', from: [0.5, 0.2, 1] },
    { id: 'coronary', keys: ['coronary'], hu: 'Koszorúerek', latin: 'Arteriae coronariae', story: 'reactions', from: [0.3, -0.1, 1] },
    { id: 'cava', keys: ['cava'], hu: 'Üres vénák', latin: 'Venae cavae', from: [-0.8, 0.1, 0.5] },
  ],
  nerves: [
    { id: 'cord', keys: ['cord'], hu: 'Gerincvelő', latin: 'Medulla spinalis', story: 'activity', from: [-0.6, 0.1, -1] },
    { id: 'brain', keys: BRAIN, hu: 'Agy', latin: 'Encephalon', story: 'memory', from: [1, 0.2, 0.4] },
    { id: 'arms', keys: ['armNerves'], hu: 'A kar idegei', latin: 'Plexus brachialis', story: 'reactions' },
    { id: 'trunk', keys: ['trunkNerves'], hu: 'Törzsidegek', latin: 'Nervi intercostales', story: 'today' },
    { id: 'heart', keys: HEART, hu: 'Szív', latin: 'Cor', story: 'online', from: [0.35, 0.05, 1] },
    { id: 'legs', keys: ['legNerves'], hu: 'A láb idegei', latin: 'Plexus lumbosacralis', story: 'oldest' },
  ],
};
export const SHORT = { // the word beside a region's name in the list
  me: 'te', memory: 'emlékezet', typing: 'most írnak', pins: 'kitűzve', today: 'ma', online: 'bent van', replies: 'válaszok', reactions: 'reakciók',
  members: 'tagok', oldest: 'a kezdet', search: 'keresés', mentions: 'említéseim', latest: 'utolsó szó', images: 'képek', favourite: 'kedvenc', activity: 'élőben',
};

// Parts there is only one of, so "left" or "right" would be wrong.
const SINGLE_REGIONS = new Set(['jaw', 'neck', 'spine', 'stem', 'cerebellum', 'cord', ...HEART]);
const SINGLE = /^(Os (frontale|occipitale|sphenoidale|ethmoidale|sacrum|coccygis)|Viscerocranium|Dentes|Sternum)/;
/** "Bal combcsont", but "Homlokcsont". @param {{ name, latin, region, side: 'Bal' | 'Jobb' | null }} star */
export const fullName = ({ name, latin, region, side }) => (!side || SINGLE_REGIONS.has(region) || SINGLE.test(latin) ? name : `${side} ${name.charAt(0).toLowerCase()}${name.slice(1)}`);

export const regionOf = (structure, key) => REGIONS[structure]?.find((r) => r.keys.includes(key)) ?? null;

const snippet = (m) => (m.body?.trim() ? (m.body.length > 90 ? `${m.body.slice(0, 89).trimEnd()}…` : m.body) : m.image_path ? 'Kép' : '');
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * What a region tells right now.
 * @param {string} story
 * @param {{ me, messages: object[], reactions: Map<number, object[]>, pins: object[], online: object[], profiles: Map<string, object>,
 *   typing: string[], isAdmin: boolean, log: object[], now: Date }} s
 * @returns {{ text: string, items?: { text: string, by?: string, act?: object }[], act?: { label: string, do: object } } | null}
 *   act: { type: 'goTo', id } | { type: 'card', id } | { type: 'dialog', name } | { type: 'search', query } | { type: 'structure', id }
 */
export function tell(story, s) {
  const live = s.messages.filter((m) => !m.deleted);
  const name = (id) => s.profiles.get(id)?.username ?? 'valaki';
  const item = (m) => ({ by: name(m.user_id), text: snippet(m), act: { type: 'goTo', id: m.id } });
  const jump = (m, label) => (m ? { label, do: { type: 'goTo', id: m.id } } : undefined);
  const loved = () => {
    let best = null, most = 0;
    for (const m of live) { const n = s.reactions.get(m.id)?.length ?? 0; if (n > most) { most = n; best = m; } }
    return best && { m: best, n: most };
  };
  switch (story) {
    case 'me': return { text: `${s.me.username}, ez a te helyed a testben.`, act: { label: 'Profilkártyám', do: { type: 'card', id: s.me.id } } };
    case 'memory': return { text: `${live.length} üzenet van most betöltve. Mindegyik egy csillag a testben.`, act: { label: 'Belépek az agyba', do: { type: 'structure', id: 'brain' } } };
    case 'typing': return { text: s.typing.length ? `${s.typing.join(', ')} éppen ír.` : 'Most senki nem ír.' };
    case 'pins': return s.pins.length
      ? { text: 'Ami megtartja a beszélgetést.', items: s.pins.slice(0, 6).map(item) }
      : { text: 'Még nincs kitűzött üzenet.' };
    case 'today': {
      const n = live.filter((m) => sameDay(m.created_at, s.now)).length, last = live.at(-1);
      return { text: n ? `Ma ${n} üzenet érkezett.` : 'Ma még senki nem írt.', act: jump(last, 'Az utolsó üzenethez') };
    }
    case 'online': return { text: s.online.length === 1 ? 'Most csak egyvalaki van bent.' : `${s.online.length} ember van bent. A szív az ő ütemükre ver.`, items: s.online.slice(0, 12).map((u) => ({ text: name(u.id) === 'valaki' ? u.username : name(u.id), act: { type: 'card', id: u.id } })) };
    case 'replies': {
      const list = live.filter((m) => m.reply_to);
      return list.length ? { text: `${list.length} válasz köti össze a betöltött üzeneteket.`, items: list.slice(-4).reverse().map(item) } : { text: 'A betöltött üzenetek között nincs válasz.' };
    }
    case 'reactions': {
      const count = new Map();
      for (const m of live) for (const r of s.reactions.get(m.id) ?? []) count.set(r.emoji, (count.get(r.emoji) ?? 0) + 1);
      const total = [...count.values()].reduce((a, b) => a + b, 0), top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 4);
      return { text: total ? `${total} reakció a betöltött üzeneteken: ${top.map(([e, n]) => `${e} ${n}`).join('  ')}` : 'A betöltött üzeneteken még nincs reakció.', act: jump(loved()?.m, 'A legkedveltebbhez') };
    }
    case 'members': return { text: `${s.profiles.size} tag tartozik ide.`, act: { label: 'Tagok', do: { type: 'dialog', name: 'members' } } };
    case 'oldest': return live.length ? { text: 'A legrégebbi üzenet, ami be van töltve.', items: [item(live[0])] } : { text: 'Még nincs üzenet.' };
    case 'search': return { text: 'Keress rá bármire, amit itt valaha leírtak.', act: { label: 'Keresés', do: { type: 'search', query: '' } } };
    case 'mentions': {
      const tag = `@${s.me.username}`.toLowerCase(), list = live.filter((m) => m.user_id !== s.me.id && m.body?.toLowerCase().includes(tag));
      return { text: list.length ? `${list.length} betöltött üzenet szólt neked.` : 'A betöltött üzenetek közül egyik sem szólt neked.', items: list.slice(-4).reverse().map(item), act: { label: 'Összes említésem', do: { type: 'search', query: `@${s.me.username}` } } };
    }
    case 'latest': return live.length ? { text: 'Az utolsó, ami elhangzott.', items: [item(live.at(-1))] } : { text: 'Még nincs üzenet.' };
    case 'images': {
      const list = live.filter((m) => m.image_path);
      return list.length ? { text: `${list.length} kép a betöltött üzenetekben.`, items: list.slice(-4).reverse().map(item) } : { text: 'A betöltött üzenetekben nincs kép.' };
    }
    case 'favourite': { const b = loved(); return b ? { text: `A legtöbb reakciót (${b.n}) ez kapta.`, items: [item(b.m)] } : { text: 'Még egyik üzenet sem kapott reakciót.' }; }
    case 'activity': return s.log.length ? { text: 'Ami azóta történt, hogy beléptél.', items: s.log.slice(0, 8) } : { text: 'Csend van. Amint valami történik, az idegek jelzik.' };
    default: return null;
  }
}
