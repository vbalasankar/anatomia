# Short summaries for female structures the bundled snapshot does not cover.
# Written for this app from the StatPearls pages linked in each entry; not expert-reviewed.
import json
N = {
 "uterus": ("Uterus", "https://www.ncbi.nlm.nih.gov/books/NBK557575/", """The uterus lies in the pelvis, behind the urinary bladder and in front of the rectum. It is the organ in which a fertilised ovum implants and a pregnancy develops.
== Parts ==
From above downwards: the fundus (the dome above the openings of the uterine tubes), the body (the largest part), the isthmus, and the cervix, which opens into the vagina. The internal os is the opening between the cervix and the cavity of the uterus.
== Wall ==
The wall has three layers. The inner lining, the endometrium, has specialised blood vessels that nourish an implanted embryo; the thick middle layer is muscle (myometrium).
== Support ==
The pelvic floor gives the main physical support. The broad, round, cardinal, uterosacral and ovarian ligaments add to it. A forward-tipped (anteverted) position is common; a backward tilt (retroversion) is a normal variant.
== Blood supply ==
The uterine artery, from the anterior division of the internal iliac artery, supplies most of the uterus, with a contribution from the ovarian artery, which arises from the abdominal aorta. Venous blood passes through the uterine venous plexus to the internal iliac veins.
== Nerve supply ==
Parasympathetic fibres come from the pelvic splanchnic nerves (S2 to S4)."""),
 "ovary": ("Ovary", "https://www.statpearls.com/point-of-care/26459", """The ovary is the female gonad. It usually sits close to the uterine tube in the ovarian fossa of the lateral pelvic wall, near the division of the common iliac artery. It produces ova and hormones.
== Attachments ==
The suspensory (infundibulopelvic) ligament joins the ovary to the pelvic side wall and carries the ovarian vessels. The ovarian ligament joins it to the uterus. A fold of the broad ligament, the mesovarium, holds it in position.
== Blood supply ==
The ovarian artery arises directly from the abdominal aorta. The right ovarian vein drains into the inferior vena cava; the left drains into the left renal vein."""),
 "tube": ("Uterine (fallopian) tube", "https://www.statpearls.com/point-of-care/21596", """The uterine tubes are a pair of channels between the ovaries and the uterus. Each is about 10 to 12 cm long. They carry the ovum towards the uterus and are where fertilisation normally happens.
== Parts ==
From the ovary towards the uterus: the infundibulum, a funnel edged with finger-like fimbriae that opens into the peritoneal cavity (one fimbria, the fimbria ovarica, reaches the ovary); the ampulla, the usual site of fertilisation; the isthmus; and the intramural (uterine) part within the uterine wall.
== Movement of the ovum ==
Muscle contractions, beating cilia and tubal secretions move the ovum and gametes along the tube.
== Blood supply ==
Tubal branches of the ovarian artery supply the outer part and ascending branches of the uterine artery the inner part, and the two join. Venous drainage follows the same pattern.
== Clinical note ==
The ampulla is the most common site of ectopic pregnancy."""),
 "ligaments": ("Ligaments of the uterus and ovaries", "https://www.ncbi.nlm.nih.gov/books/NBK499943/", """Several folds of peritoneum and fibrous bands hold the uterus, tubes and ovaries in the pelvis.
== Broad ligament ==
A double layer of peritoneum that acts as a mesentery. It encloses the uterine tubes, round and ovarian ligaments and vessels and nerves. Its parts are named after what they hold, such as the mesosalpinx (tube) and mesovarium (ovary).
== Round ligament ==
A fibromuscular remnant of the gubernaculum running from the uterus to the labium majus. It helps keep the uterus tipped forward.
== Cardinal and uterosacral ligaments ==
The cardinal (transverse cervical) ligaments tie the cervix to the lateral pelvic wall. The uterosacral ligaments run from the cervix back to the sacrum. Both are major supports.
== Ligaments of the ovary ==
The suspensory ligament of the ovary carries the ovarian vessels from the pelvic side wall. The ovarian ligament joins the ovary to the uterus and carries no significant vessels."""),
 "breast": ("Breast (mammary gland)", "https://www.ncbi.nlm.nih.gov/books/NBK547666/", """The breasts lie on the front of the chest wall, roughly from the second to the sixth rib, over the pectoralis major.
== Structure ==
Each has about 15 to 20 lobes of glandular tissue arranged radially around the nipple, surrounded by fibrous and fatty stroma. Lactiferous ducts drain the lobes, widen into lactiferous sinuses and open on the nipple. The areola is the pigmented skin around it.
== Support ==
The suspensory ligaments (of Cooper) separate the lobes and anchor the gland to the skin and the pectoral fascia.
== Blood supply ==
Mainly perforating branches of the internal thoracic artery, plus the lateral thoracic and thoracoacromial branches of the axillary artery and intercostal branches.
== Lymphatic drainage ==
Most lymph (about three quarters) drains to the axillary nodes; much of the remainder goes to parasternal nodes.
== Nerve supply ==
Sensation comes from intercostal nerves (about T3 to T5); the nipple is supplied mainly by T4."""),
}
json.dump({"female:" + k: {"title": t, "src": s, "text": x} for k, (t, s, x) in N.items()}, open("tools/female_notes.json", "w"), indent=1)
