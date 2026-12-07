import type { OptionKey, SourceClassification } from '../../types/quiz';

export interface CdsClozeQuestionItem {
  topic: string;
  passageId: string;
  passageTitle: string;
  passageText: string;
  blankNumber: number;
  prompt: string;
  options: [string, string, string, string];
  correct: OptionKey;
  explanation: string;
  examCycle?: string | null;
  sourceClassification?: SourceClassification;
}

interface ClozePassageSpec {
  id: string;
  topic: string;
  title: string;
  examCycle?: string;
  text: string; // contains [1], [2], [3], [4], [5]
  blanks: readonly [
    [[string, string, string, string], string],
    [[string, string, string, string], string],
    [[string, string, string, string], string],
    [[string, string, string, string], string],
    [[string, string, string, string], string]
  ];
}

const CLOZE_PASSAGES: readonly ClozePassageSpec[] = [
  {
    id: 'CLOZE-01',
    topic: 'Governance & Civic Institutions',
    title: 'Coastal Resilience and Mangrove Buffers',
    examCycle: 'CDS I 2024',
    text: 'Along India’s eastern seaboard, dense mangrove belts have historically acted as a living [1] against cyclonic storm surges. Whenever tidal walls sweep inland, tangled mangrove roots [2] wave velocity and trap fertile coastal silt. Unfortunately, unchecked shrimp-pond clearing and urban reclamation have severely [3] these vital green shields over the last three decades. Recent joint forestry initiatives, however, demonstrate that community-led replanting can [4] degraded mudflats within ten years. Safeguarding coastal ecosystems is therefore not a sentimental luxury, but an [5] pillar of disaster risk reduction.',
    blanks: [
      [['bulwark', 'spectacle', 'surplus', 'paradox'], '"Bulwark" means a strong defensive wall or safeguard against threat—exact collocation with "against cyclonic storm surges".'],
      [['dissipate', 'accelerate', 'fabricate', 'instigate'], '"Dissipate" means to disperse or weaken physical energy/velocity.'],
      [['depleted', 'fortified', 'validated', 'illuminated'], '"Depleted" means reduced drastically in quantity or vitality, matching "unchecked clearing".'],
      [['rejuvenate', 'alienate', 'confiscate', 'exaggerate'], '"Rejuvenate" means to restore vigour or life to degraded ecosystems.'],
      [['indispensable', 'arbitrary', 'ephemeral', 'superfluous'], '"Indispensable" means absolutely necessary, contrasting with "sentimental luxury".'],
    ],
  },
  {
    id: 'CLOZE-02',
    topic: 'Governance & Civic Institutions',
    title: 'Public Libraries as Democratic Commons',
    text: 'In an era dominated by subscription paywalls and short-lived digital feeds, municipal public libraries quietly [1] equal access to verified knowledge. Inside their calm reading rooms, students, retired clerks, and job aspirants alike [2] reference archives without financial barriers. Yet chronic budget neglect has left many district libraries with [3] collections and leaking roofs. Revitalizing these spaces requires pairing print heritage with reliable digital terminals and [4] local librarians. A vibrant republic inevitably depends upon informed citizens who possess spaces for unhurried [5].',
    blanks: [
      [['sustain', 'obstruct', 'monopolize', 'discard'], '"Sustain" means to uphold or maintain over time ("sustain equal access").'],
      [['consult', 'evade', 'impose', 'concede'], 'Readers "consult" reference archives and dictionaries.'],
      [['antiquated', 'contemporary', 'abundant', 'luminous'], '"Antiquated" means outdated or old-fashioned, matching "chronic budget neglect".'],
      [['dedicated', 'apathetic', 'capricious', 'reluctant'], '"Dedicated" describes committed professionals needed to revitalize libraries.'],
      [['reflection', 'agitation', 'coercion', 'speculation'], '"Unhurried reflection" fits calm reading rooms and informed citizenship.'],
    ],
  },
  {
    id: 'CLOZE-03',
    topic: 'Governance & Civic Institutions',
    title: 'Transparency in Municipal Budgeting',
    examCycle: 'CDS II 2023',
    text: 'When city corporations publish clear ward-level expenditure ledgers, citizens can [1] how property taxes translate into drains, streetlights, and clinics. Opaque accounting, by contrast, frequently [2] cynicism and discourages voluntary tax compliance. Participatory budgeting experiments across several Indian municipalities have shown that residents prioritize practical [3] over ornamental monuments. Once local engineers know their work is audited openly by neighbourhood committees, construction delays and cost overruns [4] sharply. Institutional trust grows strongest when civic governance remains both [5] and accountable.',
    blanks: [
      [['scrutinize', 'conceal', 'forfeit', 'distort'], '"Scrutinize" means to examine closely and critically.'],
      [['breeds', 'soothes', 'remedies', 'abolishes'], '"Breeds cynicism" is the exact formal English collocation ("engenders/causes").'],
      [['amenities', 'ornaments', 'fallacies', 'rivalries'], '"Practical amenities" refers to useful civic facilities like drains, clinics, and lights.'],
      [['decline', 'proliferate', 'escalate', 'stagnate'], 'Open local auditing causes delays and overruns to "decline sharply".'],
      [['accessible', 'clandestine', 'arbitrary', 'cryptic'], '"Accessible and accountable" forms the parallel positive pair for civic governance.'],
    ],
  },
  {
    id: 'CLOZE-04',
    topic: 'Governance & Civic Institutions',
    title: 'Disaster Drills and Community Readiness',
    text: 'Natural hazards become catastrophic disasters chiefly when vulnerable settlements remain [1] before impact. Regular mock evacuations allow schoolteachers, boatmen, and local volunteers to [2] their exact duties under calm skies. When real cyclone warnings flash across coastal radios, rehearsed routines help families move briskly without [3] into dangerous panic. Equally vital is maintaining clear, multilingual bulletins so rumours cannot [4] official evacuation advisories. Investing modestly in community readiness ultimately [5] countless lives and livelihoods.',
    blanks: [
      [['unprepared', 'fortified', 'vigilant', 'resilient'], 'Hazards turn into catastrophes when communities are "unprepared".'],
      [['rehearse', 'abandon', 'neglect', 'postpone'], 'Mock drills allow responders to "rehearse" their duties in advance.'],
      [['descending', 'ascending', 'thriving', 'prevailing'], '"Descending into panic" is the standard idiomatic collocation.'],
      [['undermine', 'corroborate', 'endorse', 'clarify'], 'Rumours "undermine" (weaken trust in) official advisories.'],
      [['safeguards', 'jeopardizes', 'erodes', 'depletes'], 'Readiness "safeguards" (protects) lives and livelihoods.'],
    ],
  },
  {
    id: 'CLOZE-05',
    topic: 'Science & Public Health',
    title: 'The Quiet Crisis of Urban Heat Islands',
    examCycle: 'CDS I 2025',
    text: 'Dense asphalt avenues and dark concrete rooftops absorb solar radiation throughout the afternoon and [1] trapped heat well past midnight. Consequently, metropolitan cores frequently record night-time temperatures several degrees higher than [2] rural farmlands. Prolonged thermal stress disproportionately [3] outdoor labourers, elderly residents, and infants in poorly ventilated dwellings. Urban planners can counter this warming by planting native shade trees, adopting reflective roof paints, and [4] porous pavements. Designing climate-wise cities demands viewing natural cooling as [5] public infrastructure.',
    blanks: [
      [['radiate', 'freeze', 'conceal', 'extinguish'], 'Heat-absorbing surfaces "radiate" trapped thermal energy at night.'],
      [['surrounding', 'distant', 'submerged', 'isolated'], '"Surrounding rural farmlands" establishes the direct urban-vs-rural contrast.'],
      [['afflicts', 'rewards', 'insulates', 'delights'], '"Afflicts" means causes pain, suffering, or harm to vulnerable groups.'],
      [['installing', 'demolishing', 'forbidding', 'ignoring'], 'Parallel gerund list: "planting..., adopting..., and installing porous pavements".'],
      [['essential', 'trivial', 'optional', 'obsolete'], 'Natural cooling must be treated as "essential" infrastructure.'],
    ],
  },
  {
    id: 'CLOZE-06',
    topic: 'Science & Public Health',
    title: 'Preventive Care and Rural Telemedicine',
    text: 'Across remote mountain valleys and island archipelagos, steep geography has long [1] timely access to specialist doctors. Low-bandwidth telemedicine kiosks now enable village health workers to [2] high-resolution diagnostic scans to district hospitals within minutes. Early screening for hypertension, anaemia, and gestational diabetes can thus begin before minor conditions [3] into life-threatening emergencies. Technology alone, however, cannot succeed unless rural clinics maintain reliable electricity and [4] stocks of essential medicines. Seamless digital links work best when anchored in [5] human primary care.',
    blanks: [
      [['impeded', 'expedited', 'guaranteed', 'simplified'], '"Impeded" means hindered or obstructed access across tough terrain.'],
      [['transmit', 'withhold', 'erase', 'confiscate'], 'Kiosks "transmit" (send electronically) diagnostic scans to hospitals.'],
      [['escalate', 'subside', 'vanish', 'recede'], 'Untreated minor conditions "escalate into" emergencies.'],
      [['consistent', 'sporadic', 'meagre', 'scarce'], 'Clinics require "consistent" (steady, uninterrupted) stocks of medicines.'],
      [['compassionate', 'indifferent', 'rigid', 'hostile'], 'Digital tools complement "compassionate" human primary care.'],
    ],
  },
  {
    id: 'CLOZE-07',
    topic: 'Science & Public Health',
    title: 'Orbital Debris and Space Sustainability',
    text: 'More than six decades of rocket launches have left thousands of spent booster stages and metallic fragments [1] Earth at tremendous velocities. Even a paint fleck travelling at seven kilometres per second can [2] a functioning weather satellite’s solar array. If uncontrolled collisions multiply, a cascading debris cloud could eventually [3] vital orbital lanes used for navigation and climate monitoring. Spacefaring agencies are therefore establishing strict de-orbit guidelines that require retiring spacecraft to [4] safely in the upper atmosphere. Preserving near-Earth space calls for the same multilateral [5] that governs international oceans.',
    blanks: [
      [['orbiting', 'drifting', 'sinking', 'resting'], 'Spent rocket stages keep "orbiting" Earth at orbital velocity.'],
      [['cripple', 'repair', 'polish', 'stabilize'], 'A hypervelocity impact can "cripple" (severely damage) a satellite.'],
      [['imperil', 'shield', 'clear', 'enrich'], '"Imperil" means put at severe risk or endanger orbital lanes.'],
      [['disintegrate', 'accumulate', 'solidify', 'expand'], 'De-orbiting satellites burn up and "disintegrate" safely upon atmospheric re-entry.'],
      [['stewardship', 'negligence', 'rivalry', 'apathy'], '"Multilateral stewardship" refers to responsible shared management of a global commons.'],
    ],
  },
  {
    id: 'CLOZE-08',
    topic: 'Science & Public Health',
    title: 'Wetlands as Nature’s Kidneys',
    examCycle: 'CDS II 2024',
    text: 'Shallow freshwater marshes and oxbow lakes perform silent biochemical filtration that rivals expensive industrial treatment plants. As muddy runoff slows across reed beds, suspended sediments [1] gently to the bottom while aquatic plants absorb excess nitrogen and phosphorus. Simultaneously, wetlands act as vast sponges that [2] peak monsoon floodwaters and release them gradually during dry winters. Yet cities have routinely treated marshes as barren wastelands fit only for garbage dumping or concrete [3]. Restoring degraded urban lakes swiftly revives migratory bird habitats while [4] neighbourhood groundwater tables. Treating wetlands as living utilities represents both ecological wisdom and fiscal [5].',
    blanks: [
      [['settle', 'evaporate', 'ignite', 'ascend'], 'Suspended sediments "settle" to the bottom when water velocity drops.'],
      [['absorb', 'repel', 'amplify', 'reject'], 'Like sponges, wetlands "absorb" floodwaters.'],
      [['encroachment', 'preservation', 'cultivation', 'navigation'], '"Concrete encroachment" denotes unlawful or reckless urban construction into wetland basins.'],
      [['replenishing', 'draining', 'polluting', 'blocking'], 'Wetlands help by "replenishing" (refilling) shallow aquifers.'],
      [['prudence', 'extravagance', 'folly', 'recklessness'], '"Fiscal prudence" means sensible financial judgement (avoiding costly flood pumps).'],
    ],
  },
  {
    id: 'CLOZE-09',
    topic: 'History & Economic Transitions',
    title: 'Indian Ocean Monsoon Trade Networks',
    text: 'Centuries before steamships conquered ocean currents, mariners across the Indian Ocean mastered the predictable [1] of seasonal monsoon winds. Between April and September, southwest gusts propelled dhows swiftly from East Africa and Arabia toward India’s Malabar ports; during winter, northeast winds [2] their return voyage. This reliable atmospheric clockwork fostered cosmopolitan coastal hubs where Tamil, Gujarati, Arab, and Chinese merchants [3] spices, cotton muslins, and ceramics. Remarkably, commercial agreements rested largely on shared guild norms and mutual [4] rather than imperial naval coercion. The monsoon economy reminds historians that maritime Asia was deeply [5] long before modern globalization.',
    blanks: [
      [['rhythm', 'chaos', 'absence', 'stagnation'], 'Seasonal monsoons followed a predictable annual "rhythm".'],
      [['facilitated', 'thwarted', 'halted', 'forbade'], 'Northeast winds "facilitated" (made easy/possible) the westward return voyage.'],
      [['exchanged', 'hoarded', 'discarded', 'confiscated'], 'Merchants "exchanged" goods across cosmopolitan ports.'],
      [['credibility', 'hostility', 'suspicion', 'anonymity'], 'Long-distance guild commerce depended on mutual "credibility" and trust.'],
      [['interconnected', 'isolated', 'fragmented', 'unexplored'], 'Shared ports and wind-borne trade prove maritime Asia was deeply "interconnected".'],
    ],
  },
  {
    id: 'CLOZE-10',
    topic: 'History & Economic Transitions',
    title: 'Craft Clusters and Geographical Indications',
    text: 'From Pochampally ikat looms to Kangra miniature ateliers, India’s regional craft traditions embody generations of localized skill. Cheap factory imitations, however, frequently [1] genuine handloom weavers by flooding markets with power-loom knockoffs at half the price. Legal Geographical Indication tags help consumers [2] authentic artisanal goods rooted in specific districts and techniques. Yet legal certification alone yields modest returns unless artisan collectives gain direct [3] to design mentorship and transparent digital marketplaces. When fair earnings return to village workshops, younger generations view heritage crafts as [4] careers rather than fading relics. Preserving intangible culture thus depends directly upon economic [5].',
    blanks: [
      [['undercut', 'subsidize', 'endorse', 'elevate'], '"Undercut" means to sell similar goods at a lower price to weaken competitors.'],
      [['authenticate', 'ignore', 'counterfeit', 'blur'], 'GI tags allow buyers to "authenticate" (verify as genuine) regional crafts.'],
      [['access', 'barriers', 'aversion', 'indifference'], '"Direct access to mentorship and marketplaces" is the exact idiom.'],
      [['viable', 'futile', 'obsolete', 'hazardous'], '"Viable careers" means workable, financially sustainable professions.'],
      [['dignity', 'stagnation', 'scarcity', 'neglect'], 'Heritage survives when artisans enjoy fair earnings and economic "dignity".'],
    ],
  },
  {
    id: 'CLOZE-11',
    topic: 'History & Economic Transitions',
    title: 'The Evolution of Indian Railways',
    examCycle: 'CDS I 2024',
    text: 'Stretching across desert dunes, coastal viaducts, and Himalayan foothills, the railway network remains the logistical [1] of India’s internal economy. Initially laid in the mid-nineteenth century to haul raw cotton and coal toward colonial ports, the tracks unintentionally [2] unprecedented social mobility across regions. Over recent decades, widespread track electrification and dedicated freight corridors have sharply [3] transit times and carbon intensity per tonne-kilometre. Modern signalling upgrades further strengthen operational safety across busy trunk junctions that handle hundreds of daily [4]. As India urbanizes rapidly, fast intercity rail stands poised to offer a cleaner [5] to congested highways.',
    blanks: [
      [['artery', 'relic', 'obstacle', 'footnote'], '"Logistical artery" is the classic metaphor for a vital transport lifeline.'],
      [['sparked', 'suppressed', 'prevented', 'erased'], 'Rail travel unintentionally "sparked" (triggered) social mobility across regions.'],
      [['reduced', 'inflated', 'prolonged', 'complicated'], 'Electrification and dedicated corridors "reduced" transit times and emissions.'],
      [['consists', 'departures', 'collisions', 'boycotts'], 'Busy trunk junctions handle hundreds of daily "departures" (train movements).'],
      [['alternative', 'impediment', 'substitute', 'monopoly'], '"Cleaner alternative to congested highways" is exact idiomatic usage (note: "substitute" takes "for", whereas "alternative" takes "to").'],
    ],
  },
  {
    id: 'CLOZE-12',
    topic: 'History & Economic Transitions',
    title: 'Preserving Manuscript Heritage',
    text: 'Tucked inside temple libraries, monastery chests, and ancestral homes lie millions of fragile birch-bark and palm-leaf manuscripts. Tropical humidity, silverfish, and brittle aging steadily [1] these irreplaceable records of astronomy, medicine, grammar, and folk theatre. High-resolution multispectral imaging now allows archivists to [2] faded ink strokes without subjecting delicate leaves to harsh chemical handling. Equally important is training a fresh cohort of paleographers capable of [3] archaic scripts such as Sharada, Modi, and Grantha. Digitized scans hold limited scholarly value if nobody remains [4] enough to translate their content accurately. True conservation therefore bridges modern optical technology with [5] linguistic scholarship.',
    blanks: [
      [['imperil', 'preserve', 'strengthen', 'rejuvenate'], 'Humidity and pests "imperil" (endanger) fragile manuscripts.'],
      [['recover', 'obliterate', 'conceal', 'smudge'], 'Multispectral imaging helps archivists "recover" (bring back to legibility) faded ink.'],
      [['deciphering', 'forgetting', 'inventing', 'censoring'], 'Paleographers specialize in "deciphering" ancient scripts.'],
      [['proficient', 'unfamiliar', 'reluctant', 'indifferent'], '"Proficient enough to translate" means sufficiently skilled.'],
      [['patient', 'hasty', 'superficial', 'casual'], 'Classical philology and script study require "patient" scholarship.'],
    ],
  },
  {
    id: 'CLOZE-13',
    topic: 'Governance & Civic Institutions',
    title: 'Strengthening District Forensic Capacity',
    text: 'Timely justice depends as heavily upon credible scientific evidence as upon impartial courtroom adjudication. When overloaded state forensic laboratories take months to return routine chemical or digital reports, criminal trials [1] painfully for victims and accused alike. Decentralizing accredited testing wings to regional hubs and equipping field teams with tamper-evident collection kits can [2] evidentiary contamination. Clear chain-of-custody logs ensure that every sample presented before a magistrate remains legally [3]. Investing in skilled toxicologists and cyber-forensic analysts also shifts investigative culture away from pressured confessions toward [4] verification. Modern policing achieves its highest legitimacy when scientific rigour [5] every stage of inquiry.',
    blanks: [
      [['languish', 'conclude', 'accelerate', 'flourish'], '"Languish" means to stall or drag on weakly without progress.'],
      [['curb', 'provoke', 'multiply', 'ignore'], 'Tamper-evident kits "curb" (check/prevent) contamination.'],
      [['admissible', 'dubious', 'void', 'speculative'], 'Proper chain-of-custody keeps evidence "admissible" in court.'],
      [['objective', 'arbitrary', 'coercive', 'partisan'], 'Forensics promotes "objective" (evidence-based, unbiased) verification.'],
      [['underpins', 'contradicts', 'bypasses', 'delays'], '"Underpins" means forms the solid foundation supporting every stage.'],
    ],
  },
  {
    id: 'CLOZE-14',
    topic: 'Science & Public Health',
    title: 'Agrivoltaics: Dual Harvests of Sun and Grain',
    text: 'Utility-scale solar parks traditionally competed with agriculture for flat, sunlit tracts of rural land. An emerging approach called agrivoltaics [1] this apparent trade-off by elevating photovoltaic panels several metres above cultivated crop rows. Partial afternoon shade beneath the panels slows soil evaporation and [2] delicate leafy greens from scorching May heatwaves. Meanwhile, moisture transpired by growing plants cools the underside of the solar modules, gently [3] their electrical conversion efficiency. Farmers leasing overhead space gain steady energy dividends that [4] household earnings during erratic monsoon seasons. Thoughtful land-use design proves that clean energy and food production can be mutually [5].',
    blanks: [
      [['resolves', 'aggravates', 'ignores', 'postpones'], 'Agrivoltaics "resolves" the competition between solar and farming.'],
      [['shields', 'exposes', 'deprives', 'withers'], 'Partial shade "shields" (protects) crops from scorching heat.'],
      [['boosting', 'halving', 'blocking', 'eroding'], 'Cooler module temperatures operate more efficiently, "boosting" conversion output.'],
      [['stabilize', 'deplete', 'disrupt', 'penalize'], 'Steady solar lease dividends "stabilize" farm income in bad monsoons.'],
      [['reinforcing', 'antagonistic', 'exclusive', 'incompatible'], '"Mutually reinforcing" means both systems benefit each other simultaneously.'],
    ],
  },
  {
    id: 'CLOZE-15',
    topic: 'History & Economic Transitions',
    title: 'Vocational Apprenticeship and Industrial Skill',
    text: 'Countless engineering and arts graduates enter the labour market equipped with theoretical degrees yet [1] in hands-on workshop fluency. Countries with resilient precision-manufacturing sectors have long [2] structured apprenticeships linking classrooms directly to factory floors. Spending two days each week calibrating lathes, testing electrical circuits, or auditing supply software builds [3] competence that textbooks alone cannot impart. For employers, mentoring trainees early trims onboarding costs and creates a dependable [4] of safety-conscious technicians. Elevating vocational dignity alongside university degrees is essential if demographic youthfulness is to translate into broad-based [5].',
    blanks: [
      [['deficient', 'abundant', 'fluent', 'adept'], '"Deficient in hands-on fluency" contrasts cleanly with "theoretical degrees".'],
      [['championed', 'abolished', 'neglected', 'ridiculed'], '"Championed" means actively supported and promoted structured apprenticeships.'],
      [['tactile', 'abstract', 'hypothetical', 'illusory'], '"Tactile competence" (hands-on practical skill) contrasts with textbook-only study.'],
      [['pipeline', 'shortage', 'deficit', 'bottleneck'], '"Dependable pipeline of technicians" is the standard formal collocation.'],
      [['prosperity', 'austerity', 'stagnation', 'scarcity'], 'Skill-backed demographic dividend translates into broad-based "prosperity".'],
    ],
  },
  {
    id: 'CLOZE-16',
    topic: 'Governance & Civic Institutions',
    title: 'Maritime Domain Awareness in the Indian Ocean',
    examCycle: 'CDS I 2025',
    text: 'Every day, thousands of tankers, bulk carriers, and fishing trawlers criss-cross the vast expanse of the Indian Ocean. Detecting illegal fishing, smuggling, or vessels in distress across millions of square kilometres demands seamless [1] among littoral nations. Modern maritime fusion centres combine coastal radar feeds, satellite transponders, and patrol-aircraft logs into a [2] operational picture. When a trawler switches off its automatic identification beacon near protected coral banks, anomaly algorithms swiftly [3] coastal watchrooms. Sharing unclassified safety alerts freely across regional neighbours [4] mutual suspicion and speeds up humanitarian search-and-rescue launches. Collective vigilance remains the surest guarantee of peaceful, [5] seas.',
    blanks: [
      [['coordination', 'isolation', 'friction', 'secrecy'], 'Monitoring vast oceans requires seamless "coordination" among coastal nations.'],
      [['coherent', 'fragmented', 'blurred', 'contradictory'], 'Combining multiple feeds builds a "coherent" (unified, clear) picture.'],
      [['alert', 'silence', 'mislead', 'bypass'], 'Anomaly algorithms "alert" watchrooms to suspicious dark vessels.'],
      [['dispels', 'inflames', 'provokes', 'hardens'], '"Dispels mutual suspicion" means drives away distrust.'],
      [['navigable', 'hostile', 'blockaded', 'perilous'], '"Peaceful, navigable seas" completes the positive maritime-security thesis.'],
    ],
  },
  {
    id: 'CLOZE-17',
    topic: 'Science & Public Health',
    title: 'Restoring Dark Night Skies',
    text: 'Artificial illumination transformed night-time safety and urban productivity, yet careless upward glare has quietly [1] the starry sky from four-fifths of humanity. Unshielded floodlights waste vast amounts of electricity illuminating empty clouds while [2] nocturnal birds, sea-turtle hatchlings, and pollinators. Astronomical observatories perched on distant ridges increasingly struggle against suburban skyglow spreading fifty kilometres outward. Fortunately, light pollution is among the easiest environmental problems to [3] immediately once awareness takes hold. Simply fitting downward-facing hoods, motion timers, and warm-spectrum bulbs cuts wasted radiance without [4] pedestrian safety. Reclaiming clear constellations reconnects urban children to a shared cosmic [5].',
    blanks: [
      [['erased', 'revealed', 'magnified', 'restored'], 'Upward glare has "erased" the view of the starry sky for most city dwellers.'],
      [['disorienting', 'guiding', 'nurturing', 'sheltering'], 'Bright skyglow harms wildlife by "disorienting" nocturnal migrants and hatchlings.'],
      [['reverse', 'perpetuate', 'complicate', 'aggravate'], 'Unlike persistent chemical toxins, light pollution is quick to "reverse" once fixtures are shielded.'],
      [['compromising', 'enhancing', 'ensuring', 'improving'], 'Downward hoods reduce glare without "compromising" (weakening) street safety.'],
      [['heritage', 'hazard', 'liability', 'burden'], '"Cosmic heritage" expresses the natural night sky as a shared inheritance.'],
    ],
  },
  {
    id: 'CLOZE-18',
    topic: 'History & Economic Transitions',
    title: 'Quiet Craft of Diplomatic Translation',
    text: 'Behind every landmark bilateral treaty stands an unseen guild of interpreters who weigh each nuance with surgical [1]. A single poorly rendered modal verb—turning "should" into "shall"—can accidentally [2] a non-binding aspiration into a contentious legal obligation. Skilled diplomatic translators must grasp not only grammar and vocabulary, but also historical [3] and unspoken cultural sensitivities. During tense late-night summits, a calm interpreter’s measured voice often helps negotiators [4] rhetorical heat and focus on substantive clauses. Accurate translation rarely seeks applause, yet without it international dialogue would swiftly [5] into costly misunderstanding.',
    blanks: [
      [['precision', 'haste', 'apathy', 'flamboyance'], '"Surgical precision" is the exact idiom for exacting care with nuance.'],
      [['convert', 'dissolve', 'shield', 'exempt'], '"Convert X into Y" describes changing an aspiration into an obligation.'],
      [['precedents', 'accidents', 'rumours', 'fictions'], 'Diplomats rely on historical "precedents" and past treaty wording.'],
      [['defuse', 'ignite', 'amplify', 'prolong'], 'A measured tone helps "defuse" (calm down) rhetorical heat.'],
      [['degenerate', 'flourish', 'ascend', 'mature'], '"Degenerate into misunderstanding" denotes deterioration into confusion.'],
    ],
  },
];

export const CDS_CLOZE_PASSAGES: readonly CdsClozeQuestionItem[] = CLOZE_PASSAGES.flatMap((p) =>
  p.blanks.map(([options, explanation], idx): CdsClozeQuestionItem => {
    const blankNumber = idx + 1;
    return {
      topic: p.topic,
      passageId: p.id,
      passageTitle: p.title,
      passageText: p.text,
      blankNumber,
      prompt: `Select the most appropriate word to fill blank [${blankNumber}] in the passage "${p.title}":`,
      options,
      correct: 'A',
      explanation,
      examCycle: p.examCycle ?? null,
      sourceClassification: p.examCycle ? 'PYQ-based variation' : 'Frequently tested concept',
    };
  })
);
