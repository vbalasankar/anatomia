import type { Structure } from '../data/catalog';

/** Which tissue view belongs to a structure (null: none). */
export function tissueFor(s: Structure): string | null {
  const n = s.name.toLowerCase();
  if (s.attachment) return null;
  switch (s.system) {
    case 'muscular': return /tendon|aponeuros|fascia|retinaculum|sheath|bursa|ligament/.test(n) ? 'collagen' : 'muscle';
    case 'skeletal': return /cartilage|disc/.test(n) ? 'cartilage' : /tooth|incisor|canine|molar/.test(n) ? null : 'bone';
    case 'joints': return /cartilage|meniscus|disc|labrum/.test(n) ? 'cartilage' : 'collagen';
    case 'cardiovascular': return /ventric|atri|valve|leaflet|cusp|papillary|septum|myocard|heart|auricle/.test(n) && !/artery|vein|branch/.test(n) ? 'heart' : 'vessel';
    case 'nervous': return /nerve|plexus|trunk|cord of|ramus|root|ganglion|cauda/.test(n) ? 'nerve' : /eye|lens|retina|cornea|iris|sclera|lacrimal|cochlea|tympan|vitreous/.test(n) ? null : 'brain';
    case 'respiratory': return /lung|lobe|segment|bronch|pleura/.test(n) ? 'lung' : /cartilage/.test(n) ? 'cartilage' : 'lining';
    case 'urinary': return /kidney|renal|cortex|calyx|nephron|pyramid|papilla/.test(n) ? 'kidney' : 'lining';
    case 'digestive':
      if (/jejunum|ileum|duodenum|villi|intestine wall/.test(n)) return 'villi';
      if (/colon|caecum|rectum|appendix/.test(n)) return 'colon';
      if (/stomach|gastric/.test(n)) return 'stomach';
      if (/liver|hepatocyte|lobule|lobe|segment|central vein|portal vein|bile ductule/.test(n) && !/duct$/.test(n)) return 'liver';
      if (/pancreas|parotid|submandibular|sublingual/.test(n)) return 'pancreas';
      if (/tongue|sphincter/.test(n)) return 'muscle';
      return /tooth|incisor|canine|molar/.test(n) ? null : 'lining';
    case 'surface': return 'skin';
    case 'endocrine': return /thyroid|parathyroid/.test(n) ? 'thyroid' : 'pancreas';
    case 'lymphoid': return 'lymph';
    case 'reproductive': return /testis|seminif/.test(n) ? 'testis' : /ovary|ovarian/.test(n) ? 'ovary' : 'lining';
    default: return null;
  }
}
