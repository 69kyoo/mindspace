// Which meshes of the BodyParts3D atlas make up the figure, what they are called, and which
// region of the body they belong to. `re` is matched against the English name without its side.
// density: how closely the stars sit (1 = normal, more = finer detail).

const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
const HU = ['Első', 'Második', 'Harmadik', 'Negyedik', 'Ötödik', 'Hatodik', 'Hetedik', 'Nyolcadik', 'Kilencedik', 'Tizedik', 'Tizenegyedik', 'Tizenkettedik'];

const bone = (re, region, hu, latin, skin, density = 1) => ({ re, region, hu, latin, skin, density, kind: 'bone' });
const HAND = 'finger|thumb', TOE = 'toe';

export const BONES_LIST = [
  bone(/^Frontal bone$/, 'skull', 'Homlokcsont', 'Os frontale', 'head', 1.5),
  bone(/^parietal bone$/i, 'skull', 'Falcsont', 'Os parietale', 'head', 1.3),
  bone(/^Occipital bone$/, 'skull', 'Nyakszirtcsont', 'Os occipitale', 'head', 1.3),
  bone(/^temporal bone$/i, 'skull', 'Halántékcsont', 'Os temporale', 'head', 1.5),
  bone(/^Sphenoid bone$/, 'skull', 'Ékcsont', 'Os sphenoidale', 'head', 1.4),
  bone(/^Ethmoid( bone)?$/, 'skull', 'Rostacsont', 'Os ethmoidale', 'head', 1.4),
  bone(/^zygomatic bone$/i, 'skull', 'Járomcsont', 'Os zygomaticum', 'head', 2),
  bone(/^maxilla$/i, 'skull', 'Felső állcsont', 'Maxilla', 'head', 2),
  bone(/^nasal bone$/i, 'skull', 'Orrcsont', 'Os nasale', 'head', 2),
  bone(/^(lacrimal bone|palatine bone|Vomer|inferior nasal concha)$/i, 'skull', 'Arckoponya', 'Viscerocranium', 'head', 1.6),
  bone(/^Mandible$/, 'jaw', 'Állkapocs', 'Mandibula', 'jaw', 2),
  bone(/upper .*tooth$/i, 'skull', 'Felső fogsor', 'Dentes superiores', 'head', 2.8),
  bone(/lower .*tooth$/i, 'jaw', 'Alsó fogsor', 'Dentes inferiores', 'jaw', 2.8),
  bone(/^Hyoid bone$/, 'neck', 'Nyelvcsont', 'Os hyoideum', 'neck', 1.8),
  bone(/^Atlas$/, 'neck', 'Fejgyám (I. nyakcsigolya)', 'Atlas', 'neck', 1.6),
  bone(/^Axis$/, 'neck', 'Forgó (II. nyakcsigolya)', 'Axis', 'neck', 1.6),
  ...[3, 4, 5, 6, 7].map((n) => bone(new RegExp(`^${ORD[n - 1]} cervical vertebra$`), 'neck', `${HU[n - 1]} nyakcsigolya`, `Vertebra cervicalis ${n}`, 'neck', 1.6)),
  ...ORD.map((o, i) => bone(new RegExp(`^${o} thoracic vertebra$`), 'spine', `${HU[i]} hátcsigolya`, `Vertebra thoracica ${i + 1}`, 'spine', 1.35)),
  ...ORD.slice(0, 5).map((o, i) => bone(new RegExp(`^${o} lumbar vertebra$`), 'spine', `${HU[i]} ágyékcsigolya`, `Vertebra lumbalis ${i + 1}`, 'spine', 1.35)),
  bone(/^Intervertebral disk of /, 'spine', 'Porckorong', 'Discus intervertebralis', 'spine', 0.8),
  bone(/^Sacrum$/, 'pelvis', 'Keresztcsont', 'Os sacrum', 'pelvis', 1.15),
  bone(/^Coccy|coccygeal vertebra$/i, 'pelvis', 'Farokcsont', 'Os coccygis', 'pelvis', 1.4),
  ...ORD.map((o, i) => bone(new RegExp(`^${o} rib$`, 'i'), 'ribs', `${HU[i]} borda`, `Costa ${i + 1}`, 'torso', 1.15)),
  bone(/costal cartilage$/i, 'ribs', 'Bordaporc', 'Cartilago costalis', 'torso', 0.8),
  bone(/^(Body of sternum|Manubrium|Xiphoid process)$/, 'ribs', 'Szegycsont', 'Sternum', 'torso', 1.2),
  bone(/^clavicle$/i, 'shoulders', 'Kulcscsont', 'Clavicula', 'torso', 1.3),
  bone(/^scapula$/i, 'shoulders', 'Lapocka', 'Scapula', 'torso', 1),
  bone(/^humerus$/i, 'arms', 'Felkarcsont', 'Humerus', 'upperArm', 1),
  bone(/^radius$/i, 'arms', 'Orsócsont', 'Radius', 'foreArm', 1.2),
  bone(/^ulna$/i, 'arms', 'Singcsont', 'Ulna', 'foreArm', 1.2),
  bone(/^scaphoid$/i, 'hands', 'Sajkacsont (kéztő)', 'Os scaphoideum', 'foreArm', 2.2),
  bone(/^lunate$/i, 'hands', 'Holdascsont', 'Os lunatum', 'foreArm', 2.2),
  bone(/^triquetral$/i, 'hands', 'Háromszögletű csont', 'Os triquetrum', 'foreArm', 2.2),
  bone(/^pisiform$/i, 'hands', 'Borsócsont', 'Os pisiforme', 'foreArm', 2.2),
  bone(/^trapezium$/i, 'hands', 'Trapézcsont', 'Os trapezium', 'foreArm', 2.2),
  bone(/^trapezoid$/i, 'hands', 'Trapezoid csont', 'Os trapezoideum', 'foreArm', 2.2),
  bone(/^capitate$/i, 'hands', 'Fejescsont', 'Os capitatum', 'foreArm', 2.2),
  bone(/^hamate$/i, 'hands', 'Horgascsont', 'Os hamatum', 'foreArm', 2.2),
  bone(/metacarpal bone$/i, 'hands', 'Kézközépcsont', 'Os metacarpi', 'foreArm', 2),
  bone(new RegExp(`phalanx of (left |right )?.*(${HAND})$`, 'i'), 'hands', 'Ujjperc (kéz)', 'Phalanx manus', 'foreArm', 2.2),
  bone(/^hip bone$/i, 'pelvis', 'Medencecsont', 'Os coxae', 'pelvis', 1.1),
  bone(/^femur$/i, 'legs', 'Combcsont', 'Femur', 'thigh', 0.95),
  bone(/^patella$/i, 'legs', 'Térdkalács', 'Patella', 'shin', 1.4),
  bone(/^tibia$/i, 'legs', 'Sípcsont', 'Tibia', 'shin', 1),
  bone(/^fibula$/i, 'legs', 'Szárkapocscsont', 'Fibula', 'shin', 1.2),
  bone(/^talus$/i, 'feet', 'Ugrócsont', 'Talus', 'shin', 1.7),
  bone(/^calcaneus$/i, 'feet', 'Sarokcsont', 'Calcaneus', 'shin', 1.6),
  bone(/^navicular/i, 'feet', 'Sajkacsont (lábtő)', 'Os naviculare', 'shin', 1.8),
  bone(/^cuboid bone$/i, 'feet', 'Köbcsont', 'Os cuboideum', 'shin', 1.8),
  bone(/cuneiform bone$/i, 'feet', 'Ékcsont (lábtő)', 'Os cuneiforme', 'shin', 1.8),
  bone(/metatarsal bone$/i, 'feet', 'Lábközépcsont', 'Os metatarsi', 'shin', 1.8),
  bone(new RegExp(`phalanx of (left |right )?.*${TOE}$`, 'i'), 'feet', 'Ujjperc (láb)', 'Phalanx pedis', 'shin', 2),
];

const brain = (re, region, hu, latin, density = 1) => ({ re, region, hu, latin, density, kind: 'brain', skin: 'head' });
export const BRAIN_LIST = [
  brain(/^superior frontal gyrus$/i, 'frontal', 'Felső homloktekervény', 'Gyrus frontalis superior'),
  brain(/^middle frontal gyrus$/i, 'frontal', 'Középső homloktekervény', 'Gyrus frontalis medius'),
  brain(/^inferior frontal gyrus$/i, 'frontal', 'Alsó homloktekervény', 'Gyrus frontalis inferior'),
  brain(/^orbital gyrus$/i, 'frontal', 'Szemgödri tekervény', 'Gyri orbitales'),
  brain(/^precentral gyrus$/i, 'frontal', 'Mozgatókéreg', 'Gyrus praecentralis'),
  brain(/^postcentral gyrus$/i, 'parietal', 'Érzőkéreg', 'Gyrus postcentralis'),
  brain(/^superior parietal lobule$/i, 'parietal', 'Felső fali lebenyke', 'Lobulus parietalis superior'),
  brain(/^supramarginal gyrus$/i, 'parietal', 'Szegély feletti tekervény', 'Gyrus supramarginalis'),
  brain(/^angular gyrus$/i, 'parietal', 'Szögleti tekervény', 'Gyrus angularis'),
  brain(/part of (left |right )?superior temporal gyrus$/i, 'temporal', 'Felső halántéktekervény', 'Gyrus temporalis superior'),
  brain(/^middle temporal gyrus$/i, 'temporal', 'Középső halántéktekervény', 'Gyrus temporalis medius'),
  brain(/^inferior temporal gyrus$/i, 'temporal', 'Alsó halántéktekervény', 'Gyrus temporalis inferior'),
  brain(/^fusiform gyrus$/i, 'temporal', 'Orsótekervény', 'Gyrus fusiformis'),
  brain(/^occipital lobe$/i, 'occipital', 'Nyakszirtlebeny', 'Lobus occipitalis'),
  brain(/^cingulate gyrus$/i, 'limbic', 'Övtekervény', 'Gyrus cinguli'),
  brain(/^parahippocampal gyrus$/i, 'limbic', 'Hippokampusz melletti tekervény', 'Gyrus parahippocampalis'),
  brain(/^insula$/i, 'limbic', 'Sziget', 'Insula'),
  brain(/^Cerebellum$/, 'cerebellum', 'Kisagy', 'Cerebellum', 1.1),
  brain(/^(Pons|Midbrain|Peduncle of midbrain)$/, 'stem', 'Híd és középagy', 'Pons et mesencephalon'),
  brain(/^Medulla oblongata$/, 'stem', 'Nyúltvelő', 'Medulla oblongata'),
];

const heart = (re, region, hu, latin, kind, density = 1) => ({ re, region, hu, latin, density, kind, skin: 'torso' });
export const HEART_LIST = [
  heart(/^Wall of ventricle$/, 'ventricles', 'Szívkamrák', 'Ventriculi cordis', 'muscle'),
  heart(/^Wall of left atrium$/, 'atria', 'Bal pitvar', 'Atrium sinistrum', 'muscle'),
  heart(/^Wall of right atrium$/, 'atria', 'Jobb pitvar', 'Atrium dextrum', 'muscle'),
  heart(/^(Ascending aorta|Arch of aorta|Descending thoracic aorta|brachiocephalic artery|common carotid artery)$/i, 'aorta', 'Főverőér', 'Aorta', 'artery', 1.1),
  heart(/^(Pulmonary trunk|pulmonary artery)$/i, 'pulmonary', 'Tüdőverőér', 'Truncus pulmonalis', 'vein', 1.1),
  heart(/(inferior|superior) pulmonary vein$/i, 'pulmonary', 'Tüdővisszér', 'Vena pulmonalis', 'artery', 1.1),
  heart(/^Superior vena cava$/, 'cava', 'Felső üres visszér', 'Vena cava superior', 'vein', 1.1),
  heart(/^Inferior vena cava$/, 'cava', 'Alsó üres visszér', 'Vena cava inferior', 'vein', 1.1),
  heart(/right coronary artery$|right posterior interventricular artery$/i, 'coronary', 'Jobb koszorúér', 'Arteria coronaria dextra', 'artery', 2.4),
  heart(/left coronary artery$|Septal branch of anterior interventricular artery$/i, 'coronary', 'Bal koszorúér', 'Arteria coronaria sinistra', 'artery', 2.4),
  heart(/cardiac vein$|Anterior interventricular vein$|Coronary sinus$|Posterior vein of left ventricle$|^marginal vein$/i, 'coronary', 'Szívvisszér', 'Vena cordis', 'vein', 2),
];

// every region: its key is an index into the shader's light table; `of` says where it can be chosen
export const REGIONS = [
  ['skull', 'Koponya', 'Cranium'], ['jaw', 'Állkapocs', 'Mandibula'], ['neck', 'Nyak', 'Collum'], ['spine', 'Gerinc', 'Columna vertebralis'],
  ['ribs', 'Bordakosár', 'Cavea thoracis'], ['shoulders', 'Vállöv', 'Cingulum pectorale'], ['arms', 'Karok', 'Brachia'], ['hands', 'Kezek', 'Manus'],
  ['pelvis', 'Medence', 'Pelvis'], ['legs', 'Lábszárak', 'Crura'], ['feet', 'Lábfejek', 'Pedes'],
  ['frontal', 'Homloklebeny', 'Lobus frontalis'], ['parietal', 'Falcsonti lebeny', 'Lobus parietalis'], ['temporal', 'Halántéklebeny', 'Lobus temporalis'],
  ['occipital', 'Nyakszirtlebeny', 'Lobus occipitalis'], ['limbic', 'Limbikus kéreg', 'Lobus limbicus'], ['cerebellum', 'Kisagy', 'Cerebellum'], ['stem', 'Agytörzs', 'Truncus cerebri'],
  ['ventricles', 'Szívkamrák', 'Ventriculi cordis'], ['atria', 'Pitvarok', 'Atria cordis'], ['aorta', 'Főverőér', 'Aorta'],
  ['pulmonary', 'Tüdőerek', 'Vasa pulmonalia'], ['cava', 'Üres visszerek', 'Venae cavae'], ['coronary', 'Koszorúerek', 'Vasa coronaria'],
  ['cord', 'Gerincvelő', 'Medulla spinalis'], ['armNerves', 'A kar idegei', 'Plexus brachialis'], ['trunkNerves', 'Bordaközi idegek', 'Nervi intercostales'], ['legNerves', 'A láb idegei', 'Plexus lumbosacralis'],
  ['space', '', ''],
].map(([key, hu, latin], id) => ({ id, key, hu, latin }));
