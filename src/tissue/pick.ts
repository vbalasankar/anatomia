import type { Structure } from '../data/catalog';

const EYE_EAR = ['nervous'];
/** Organs with a tissue of their own, matched before the general rule for their system. First match wins. */
const SPECIAL: [string[], RegExp, string][] = [
  [['nervous'], /nucle|caudate|choroid plexus|lobule/, 'brain'],
  [EYE_EAR, /lacrimal gland/, 'salivary'],
  [EYE_EAR, /lacrimal|tympanic/, 'lining'],
  [EYE_EAR, /retina|fovea|macula|optic disc|optic choroid|^choroid|vitreous|posterior segment of eye/, 'retina'],
  [EYE_EAR, /cornea|corneo|sclera|conjunctiva|trabecular|schlemm|anterior (segment|chamber)|aqueous/, 'cornea'],
  [EYE_EAR, /lens|iris|pupil|ciliary (body|muscle|process)|ligament of eyeball/, 'lens'],
  [EYE_EAR, /^cochlea$/, 'ear'],
  [['nervous'], /spinal(?! (nerve|ganglion))|medulla spinalis/, 'spinalcord'],
  [['skeletal', 'digestive'], /tooth|teeth|incisor|canine|molar/, 'tooth'],
  [['digestive', 'muscular'], /tongue|fungiform|circumvallate/, 'tongue'],
  [['digestive'], /parotid|submandibular|sublingual/, 'salivary'],
  [['digestive'], /^gut wall/, 'villi'],
  [['digestive', 'lymphoid'], /tonsil/, 'lymph'],
  [['lymphoid'], /\bspleen\b/, 'spleen'],
  [['lymphoid'], /thymus/, 'thymus'],
  [['endocrine'], /suprarenal|adrenal/, 'adrenal'],
  [['endocrine'], /hypophysis|pituitary/, 'pituitary'],
  [['endocrine'], /pineal/, 'brain'],
  [['reproductive'], /ligament|mesovarium|mesosalpinx/, 'collagen'],
  [['reproductive'], /^(?!.*(tube|artery|vein|pouch)).*(uterus|uterine segment|cervix|cornua|cervical os)/, 'uterus'],
  [['surface', 'reproductive'], /mammary|lactiferous|areol|nipple/, 'breast'],
  [['respiratory'], /^alveoli/, 'lung'],
  [['respiratory'], /^(?!.*cartilage).*(trachea|nasal|carina|epiglott)/, 'airway'],
];

/** Which tissue view belongs to a structure (null: none). */
export function tissueFor(s: Structure): string | null {
  const n = s.name.toLowerCase();
  if (s.attachment) return null;
  const special = SPECIAL.find(([systems, re]) => systems.includes(s.system) && re.test(n));
  if (special) return special[2];
  switch (s.system) {
    case 'muscular': return /tendon|aponeuros|fascia|retinaculum|sheath|bursa|ligament/.test(n) ? 'collagen' : 'muscle';
    case 'skeletal': return /cartilage|disc/.test(n) ? 'cartilage' : 'bone';
    case 'joints': return /cartilage|meniscus|disc|labrum/.test(n) ? 'cartilage' : 'collagen';
    case 'cardiovascular': return /ventric|atri|valve|leaflet|cusp|papillary|septum|myocard|heart|auricle/.test(n) && !/artery|vein|branch/.test(n) ? 'heart' : 'vessel';
    case 'nervous': return /nerve|plexus|trunk|cord of|ramus|root|ganglion|cauda equina|chorda/.test(n) ? 'nerve' : 'brain';
    case 'respiratory': return /lung|lobe|segment|bronch|pleura/.test(n) ? 'lung' : /cartilage/.test(n) ? 'cartilage' : 'lining';
    case 'urinary': return /kidney|renal|cortex|calyx|nephron|pyramid|papilla/.test(n) ? 'kidney' : 'lining';
    case 'digestive':
      if (/jejunum|ileum|duodenum|villi|intestine wall/.test(n)) return 'villi';
      if (/colon|caecum|rectum|appendix/.test(n)) return 'colon';
      if (/stomach|gastric/.test(n)) return 'stomach';
      if (/liver|hepatocyte|lobule|lobe|segment|central vein|portal vein|bile ductule/.test(n) && !/duct$/.test(n)) return 'liver';
      if (/pancrea/.test(n)) return 'pancreas';
      if (/sphincter/.test(n)) return 'muscle';
      return 'lining';
    case 'surface': return 'skin';
    case 'endocrine': return /thyroid|parathyroid/.test(n) ? 'thyroid' : 'pancreas';
    case 'lymphoid': return 'lymph';
    case 'reproductive': return /testis|seminif/.test(n) ? 'testis' : /ovary|ovarian/.test(n) ? 'ovary' : 'lining';
    default: return null;
  }
}

/** Systems holding the organs that lie under skin, muscle and bone. Loaded when the camera comes near. */
export const ORGAN_SYSTEMS = ['nervous', 'cardiovascular', 'respiratory', 'digestive', 'urinary', 'endocrine', 'reproductive', 'lymphoid'] as const;

export interface Spot { tissue: string; label: string }

const ORGANS = ['brain', 'heart', 'lung', 'villi', 'colon', 'stomach', 'liver', 'kidney', 'pancreas', 'thyroid', 'testis', 'ovary', 'retina', 'lens', 'spinalcord', 'spleen', 'adrenal', 'pituitary', 'uterus'];
const isOrgan = (s: Structure, tissue: string) => ORGANS.includes(tissue) || /bladder(?! ?duct)|^trachea|o?esophagus/i.test(s.name);
const REACH = 0.25; // metres behind the first surface that still counts as "this spot"

/**
 * Everything under the pointer, nearest first, to one entry per tissue and a default:
 * the first organ if there is one (so zooming into the head reaches the brain, not the skull),
 * otherwise the surface the user can see.
 */
export function spotsAt(hits: { s: Structure; distance: number; seen: boolean }[]): { spots: Spot[]; first: string | null } {
  const spots: Spot[] = [];
  let organ: string | null = null, surface: string | null = null;
  for (const { s, distance, seen } of hits) {
    if (distance - hits[0].distance > REACH) break;
    const tissue = tissueFor(s);
    if (!tissue) continue;
    if (!organ && isOrgan(s, tissue)) organ = tissue;
    if (!surface && seen) surface = tissue;
    if (!spots.some((x) => x.tissue === tissue)) spots.push({ tissue, label: s.name });
  }
  return { spots, first: organ ?? surface ?? spots[0]?.tissue ?? null };
}
