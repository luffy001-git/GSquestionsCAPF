export type PaperTwoComponentId =
  | 'essay'
  | 'arguments'
  | 'report'
  | 'precis'
  | 'comprehension'
  | 'grammar';

export interface PaperTwoComponentMeta {
  id: PaperTwoComponentId;
  label: string;
  shortLabel: string;
  marksLabel: string;
  wordGuidance: string;
  examRule: string;
}

export interface PaperTwoPrompt {
  id: string;
  component: Exclude<PaperTwoComponentId, 'grammar'>;
  title: string;
  promptText: string;
  pyqReference: string;
  marks: number;
  targetWordsMin: number;
  targetWordsMax: number;
  passage?: string;
  subQuestions?: { id: string; question: string; modelPoints: string[] }[];
  modelOutline: { heading: string; points: string[] }[];
  rubric: string[];
}

export interface PaperTwoGrammarItem {
  id: string;
  category: string;
  instruction: string;
  prompt: string;
  acceptedAnswers: string[];
  modelAnswer: string;
  ruleNote: string;
  pyqReference: string;
}

export const PAPER_TWO_COMPONENTS: readonly PaperTwoComponentMeta[] = [
  {
    id: 'essay',
    label: 'Essay Writing',
    shortLabel: 'Essay',
    marksLabel: '20 Marks each',
    wordGuidance: '~300 words',
    examRule: 'In UPSC CAPF Paper II, write 4 essays out of 6 choices (80 marks total, ~300 words each) in English or Hindi.',
  },
  {
    id: 'arguments',
    label: 'Arguments (For & Against)',
    shortLabel: 'Arguments',
    marksLabel: '20 Marks each',
    wordGuidance: '~250–300 words',
    examRule: 'Write balanced, structured arguments BOTH FOR and AGAINST the statement (2 questions × 20 marks = 40 marks, English only).',
  },
  {
    id: 'report',
    label: 'Report Writing',
    shortLabel: 'Report',
    marksLabel: '10 Marks each',
    wordGuidance: '~200 words',
    examRule: 'Write factual, objective reports in third-person newspaper/official dispatch format (2 reports × 10 marks = 20 marks, English only).',
  },
  {
    id: 'precis',
    label: 'Precis Writing',
    shortLabel: 'Precis',
    marksLabel: '15 Marks',
    wordGuidance: 'One-third length',
    examRule: 'Condense the given passage strictly to one-third of its word count in your own prose without copying whole sentences (15 marks).',
  },
  {
    id: 'comprehension',
    label: 'Reading Comprehension',
    shortLabel: 'Comprehension',
    marksLabel: '20 Marks',
    wordGuidance: '5 concise answers',
    examRule: 'Answer all 5 descriptive questions strictly based on the passage in your own concise sentences (5 × 4 = 20 marks).',
  },
  {
    id: 'grammar',
    label: 'Grammar & Language Usage',
    shortLabel: 'Grammar',
    marksLabel: '25 Marks',
    wordGuidance: 'Short-answer drills',
    examRule: 'Transform sentences, rewrite direct/indirect speech, change voice, correct errors, and use phrasal verbs accurately (25 marks).',
  },
] as const;

export const PAPER_TWO_PROMPTS: readonly PaperTwoPrompt[] = [
  // 1. ESSAY WRITING
  {
    id: 'p2-essay-1',
    component: 'essay',
    title: 'Emerging Threats to India’s Border Management',
    promptText: 'Write an essay in about 300 words on: "Emerging Technological and Hybrid Threats to India’s Border Management".',
    pyqReference: 'CAPF (AC) Paper II · High-Yield Security Theme',
    marks: 20,
    targetWordsMin: 270,
    targetWordsMax: 330,
    modelOutline: [
      {
        heading: 'Introduction (~45 words)',
        points: [
          'Define India’s unique 15,106 km land border and 7,516 km coastline spanning Himalayan glaciers, deserts, marshes, and porous plains.',
          'Frame the shift from traditional physical infiltration to technology-enabled hybrid threats.',
        ],
      },
      {
        heading: 'Core Emerging Threats (~110 words)',
        points: [
          'Low-cost commercial drones delivering narcotics, weapons, and surveillance feeds across western and eastern sectors.',
          'Subterranean cross-border tunnels, encrypted communication apps, and narco-terror financing networks.',
          'Cyber-enabled disinformation targeting border-district harmony alongside climate-induced glacial/river shifts altering patrolling terrain.',
        ],
      },
      {
        heading: 'Institutional & Technological Response (~95 words)',
        points: [
          'Comprehensive Integrated Border Management System (CIBMS): thermal imagers, ground radars, laser fences, and anti-drone jammers.',
          'Vibrant Villages Programme (VVP) turning frontier settlements into resilient first eyes and ears.',
          'Inter-agency coordination across CAPFs (BSF, ITBP, SSB, Assam Rifles), state police, and intelligence fusion cells.',
        ],
      },
      {
        heading: 'Conclusion (~50 words)',
        points: [
          'Effective border security fuses smart surveillance with community trust, transforming borders from defensive walls into secure corridors of lawful commerce.',
        ],
      },
    ],
    rubric: [
      'Word count stays within 270–330 words (~300-word UPSC CAPF discipline).',
      'Clear 4-part flow: Introduction, Threat Dimensions, Institutional Response, Way Forward.',
      'Mentions concrete mechanisms (CIBMS, anti-drone systems, Vibrant Villages, CAPF coordination).',
      'Balances security imperatives with border-community welfare (avoiding alarmist rhetoric).',
      'Crisp, error-free formal prose with smooth paragraph transitions.',
    ],
  },
  {
    id: 'p2-essay-2',
    component: 'essay',
    title: 'Climate Resilience and India’s Disaster Preparedness',
    promptText: 'Write an essay in about 300 words on: "From Relief to Resilience: Reorienting India’s Climate and Disaster Management Architecture".',
    pyqReference: 'CAPF (AC) Paper II · 2023 PYQ Theme',
    marks: 20,
    targetWordsMin: 270,
    targetWordsMax: 330,
    modelOutline: [
      {
        heading: 'Introduction (~45 words)',
        points: [
          'Rising frequency of Himalayan cloudbursts, GLOFs, urban flash floods, and severe heatwaves across India.',
          'Shift under the Disaster Management Act (2005) and Sendai Framework from reactive post-crisis relief to proactive resilience.',
        ],
      },
      {
        heading: 'Core Pillars of Preparedness (~120 words)',
        points: [
          'Early warning precision: IMD Doppler radars, INSAT cyclone tracks, and zero-casualty evacuation models (e.g., Odisha cyclone management).',
          'Nature-based buffers: restoring coastal mangroves, urban wetlands, and slope-sensitive Himalayan engineering.',
          'Capacity at the last mile: NDRF/SDRF readiness paired with trained village volunteers (Aapda Mitra) and heat action plans.',
        ],
      },
      {
        heading: 'Persistent Gaps & Way Forward (~85 words)',
        points: [
          'Municipal zoning enforcement on floodplains and cooling infrastructure for outdoor labourers.',
          'Dedicated pre-disaster mitigation funding alongside Coalition for Disaster Resilient Infrastructure (CDRI) standards.',
        ],
      },
      {
        heading: 'Conclusion (~50 words)',
        points: [
          'Resilience is not an emergency afterthought; it is everyday development designed to bend without breaking under climate extremes.',
        ],
      },
    ],
    rubric: [
      'Stays closely within 270–330 words without padding.',
      'Contrasts reactive relief with proactive mitigation and early-warning resilience.',
      'Integrates concrete Indian examples (IMD/Odisha model, NDRF, Sendai/CDRI, nature-based buffers).',
      'Addresses both rural/Himalayan hazards and urban heat/flood stress.',
      'Formal analytical tone with clear conclusion.',
    ],
  },
  {
    id: 'p2-essay-3',
    component: 'essay',
    title: 'Women in India’s Armed and Central Armed Police Forces',
    promptText: 'Write an essay in about 300 words on: "Expanding Combat and Leadership Roles for Women in India’s Security Forces".',
    pyqReference: 'CAPF (AC) Paper II · 2022–2024 Recurring Theme',
    marks: 20,
    targetWordsMin: 270,
    targetWordsMax: 330,
    modelOutline: [
      {
        heading: 'Introduction (~45 words)',
        points: [
          'Landmark milestones: women officers inducted into NDA, Permanent Commission rulings, CRPF Mahila battalions, and BSF/ITBP frontier postings.',
        ],
      },
      {
        heading: 'Operational & Constitutional Value (~115 words)',
        points: [
          'Constitutional mandate of equality of opportunity (Articles 14, 15, 16) anchored in merit-based gender-neutral operational standards.',
          'Force multiplier in counter-insurgency, border community outreach, crowd control, and UN Peacekeeping missions.',
          'Institutional inspiration widening talent pools for technical, intelligence, and command cadres.',
        ],
      },
      {
        heading: 'Practical Enablers Needed (~90 words)',
        points: [
          'Ergonomic field infrastructure at remote forward posts, structured mentorship, and fair appraisal benchmarks.',
          'Sensitization across all ranks so leadership is assessed purely on professional competence.',
        ],
      },
      {
        heading: 'Conclusion (~50 words)',
        points: [
          'Modern defence capability values intellect, composure, and leadership over outdated stereotypes—making gender inclusion a strategic strength.',
        ],
      },
    ],
    rubric: [
      'Adheres to ~300-word ceiling (270–330 words).',
      'Grounds argument in both constitutional equality and operational force-multiplier evidence.',
      'Acknowledges practical infrastructure/training realities constructively.',
      'Cites specific CAPF/Armed Forces milestones accurately.',
      'Balanced, authoritative voice suitable for an Assistant Commandant candidate.',
    ],
  },
  {
    id: 'p2-essay-4',
    component: 'essay',
    title: 'Digital Public Infrastructure and Inclusive Governance',
    promptText: 'Write an essay in about 300 words on: "Digital Public Infrastructure (DPI): Transforming Governance and Financial Inclusion in India".',
    pyqReference: 'CAPF (AC) Paper II · 2024 PYQ Theme',
    marks: 20,
    targetWordsMin: 270,
    targetWordsMax: 330,
    modelOutline: [
      {
        heading: 'Introduction (~45 words)',
        points: [
          'Define India Stack (Aadhaar, UPI, DigiLocker, Account Aggregator) as open, interoperable public rails rather than private monopolies.',
        ],
      },
      {
        heading: 'Transformative Gains (~115 words)',
        points: [
          'Direct Benefit Transfers (DBT) plugging fiscal leakages and reaching rural households directly.',
          'Zero-cost instant payments (UPI) bringing street vendors and MSMEs into formal credit trails.',
          'Global diplomatic goodwill as partner nations adopt open-source DPI architectures.',
        ],
      },
      {
        heading: 'Safeguards & Challenges (~90 words)',
        points: [
          'Bridging rural digital literacy and gender smartphone gaps; maintaining offline fallback options for vulnerable citizens.',
          'Robust cyber-hygiene, rapid fraud-redressal, and Digital Personal Data Protection compliance.',
        ],
      },
      {
        heading: 'Conclusion (~50 words)',
        points: [
          'Technology becomes genuinely transformative when built as an open civic utility pairing speed with privacy and human dignity.',
        ],
      },
    ],
    rubric: [
      'Keeps strictly to 270–330 words.',
      'Explains open/interoperable public-rail philosophy (not just naming apps).',
      'Balances inclusion achievements with cybersecurity, privacy, and offline-inclusion safeguards.',
      'Uses concise, data-literate editorial language.',
      'Concludes with a coherent forward-looking synthesis.',
    ],
  },

  // 2. ARGUMENTS (FOR & AGAINST)
  {
    id: 'p2-arg-1',
    component: 'arguments',
    title: 'Should Artificial Intelligence Be Deployed in Predictive Policing?',
    promptText: 'Write arguments FOR and AGAINST the statement: "Artificial Intelligence and Predictive Analytics Should Be Widely Deployed in Indian Policing."',
    pyqReference: 'CAPF (AC) Paper II · Technology & Governance',
    marks: 20,
    targetWordsMin: 240,
    targetWordsMax: 320,
    modelOutline: [
      {
        heading: 'Arguments FOR (4 sharp points)',
        points: [
          'Force multiplier for under-staffed police stations: rapid CCTV triage, missing-person tracing, and crime-hotspot patrol optimization.',
          'Speed in cyber-financial forensics: flagging mule-account rings and digital fraud patterns in real time.',
          'Resource efficiency: directing highway emergency response and festival crowd-safety deployments proactively.',
          'Objective baseline logs when paired with body-worn cameras and digital case diaries.',
        ],
      },
      {
        heading: 'Arguments AGAINST (4 sharp points)',
        points: [
          'Historical data bias: algorithms trained on uneven past arrests risk over-policing marginalized neighbourhoods.',
          'Privacy and constitutional guardrails: unchecked facial recognition risks breaching proportionality under Justice K.S. Puttaswamy (2017).',
          'Opacity ("black-box" risk) and automation bias: officers may defer uncritically to erroneous algorithmic risk scores.',
          'Cybersecurity vulnerability of centralized citizen databases if compromised.',
        ],
      },
      {
        heading: 'Balanced Closing Line (2–3 sentences)',
        points: [
          'AI should function strictly as an audited investigative aid under statutory oversight and human accountability—never an autonomous arbiter of liberty.',
        ],
      },
    ],
    rubric: [
      'Clearly demarcated "Arguments FOR" and "Arguments AGAINST" sections.',
      'At least 4 substantive, non-overlapping points on EACH side (equal weight, no one-sided bias).',
      'References constitutional privacy principles / human oversight cleanly.',
      'Avoids essay-style long narratives; uses crisp numbered/bulleted analytical points.',
      'Ends with a concise 2-line balanced synthesis.',
    ],
  },
  {
    id: 'p2-arg-2',
    component: 'arguments',
    title: 'Simultaneous Elections ("One Nation, One Election") in India',
    promptText: 'Write arguments FOR and AGAINST the statement: "Simultaneous Elections to the Lok Sabha and State Assemblies Will Strengthen Indian Democracy."',
    pyqReference: 'CAPF (AC) Paper II · Constitutional Polity PYQ',
    marks: 20,
    targetWordsMin: 240,
    targetWordsMax: 320,
    modelOutline: [
      {
        heading: 'Arguments FOR (4 points)',
        points: [
          'Governance continuity: curtails frequent Model Code of Conduct pauses that stall public infrastructure tenders.',
          'Fiscal & logistical efficiency: lowers repeated expenditure on polling deployment, CAPF movement, and school-teacher requisition.',
          'Reduced security fatigue: frees Central Armed Police Forces from perpetual year-round election transit back to core frontier/internal duties.',
          'Potential boost in voter turnout via a consolidated national civic calendar (as practised between 1951 and 1967).',
        ],
      },
      {
        heading: 'Arguments AGAINST (4 points)',
        points: [
          'Federalism & local accountability: national wave narratives may overshadow state-specific governance issues and regional parties.',
          'Constitutional complexity: mid-term assembly dissolutions or no-confidence votes complicate keeping terms synchronized without curtailing mandates.',
          'Voter accountability frequency: staggered polls act as periodic mid-term democratic feedback checks on ruling coalitions.',
          'Upfront capital outlay for doubled EVM/VVPAT inventories and massive single-window logistics.',
        ],
      },
      {
        heading: 'Balanced Closing Line',
        points: [
          'Any synchronization must preserve federal autonomy and parliamentary accountability through broad multi-party constitutional consensus.',
        ],
      },
    ],
    rubric: [
      'Maintains strict structural symmetry between FOR and AGAINST sections.',
      'Includes CAPF/security deployment angle alongside constitutional federalism.',
      'Cites historical precedent (1951–1967) or constitutional mechanics accurately.',
      'Remains strictly non-partisan and analytical throughout.',
      'Within 240–320 words with crisp readability.',
    ],
  },
  {
    id: 'p2-arg-3',
    component: 'arguments',
    title: 'Privatization of Public Sector Enterprises',
    promptText: 'Write arguments FOR and AGAINST the statement: "Strategic Disinvestment of Non-Core Public Sector Enterprises Benefits the Indian Economy."',
    pyqReference: 'CAPF (AC) Paper II · Economy PYQ Theme',
    marks: 20,
    targetWordsMin: 240,
    targetWordsMax: 320,
    modelOutline: [
      {
        heading: 'Arguments FOR',
        points: [
          'Frees scarce public capital from loss-making commercial entities to invest in health, primary education, and defence R&D.',
          'Improves operational efficiency, innovation speed, and professional accountability under competitive market discipline.',
          'Reduces chronic fiscal burden of taxpayer bailouts on the Union budget.',
          'Broadens capital markets and encourages consumer choice through competition.',
        ],
      },
      {
        heading: 'Arguments AGAINST',
        points: [
          'Risk of private monopolies or higher service tariffs in essential sectors if independent regulation is weak.',
          'Erosion of social-equity objectives: PSUs historically anchored backward-region industrialization and inclusive formal hiring.',
          'Undervaluation risk if asset sales occur during depressed market cycles.',
          'Strategic autonomy concerns in defence, energy grids, and critical minerals.',
        ],
      },
      {
        heading: 'Balanced Closing Line',
        points: [
          'Disinvestment works best when focused selectively on non-strategic commercial ventures backed by transparent valuation and strong regulators.',
        ],
      },
    ],
    rubric: [
      'Equal analytical depth on both FOR and AGAINST sides.',
      'Distinguishes strategic core sectors from commercial non-core sectors.',
      'Covers fiscal efficiency, regulatory oversight, and social-equity dimensions.',
      'Clear heading layout and crisp point-wise prose.',
      'Word count stays tightly within 240–320 words.',
    ],
  },

  // 3. REPORT WRITING
  {
    id: 'p2-report-1',
    component: 'report',
    title: 'Flash Floods and Landslide Rescue Operation in a Himalayan District',
    promptText: 'Write a factual report in about 200 words on: "Cloudburst-Induced Flash Floods and Joint Rescue Operations in Uttarkashi District". (Do not mention your real name; sign as Special Correspondent / ABC).',
    pyqReference: 'CAPF (AC) Paper II · 2024 Report Pattern',
    marks: 10,
    targetWordsMin: 175,
    targetWordsMax: 220,
    modelOutline: [
      {
        heading: 'Mandatory Official Header Format',
        points: [
          'Crisp Headline (e.g., "Cloudburst Triggers Flash Floods in Uttarkashi; Joint Teams Evacuate 420 Residents")',
          'Byline & Dateline: "By Special Correspondent | Uttarkashi, August 14, 2025:"',
        ],
      },
      {
        heading: 'Lead Paragraph — 5Ws & 1H (~55 words)',
        points: [
          'What happened (intense overnight cloudburst), where (upper catchment near Bhatwari block), when (early hours of August 14), immediate impact on highway bridges and riverside dwellings.',
        ],
      },
      {
        heading: 'Operational Response & Relief (~95 words)',
        points: [
          'Joint deployment of ITBP, NDRF, SDRF, and district civil administration; ropeway traverses and helicopter sorties rescuing stranded pilgrims and villagers.',
          'Establishment of relief camps with medical triage, potable water, and satellite communication links.',
          'BRO crews clearing landslide debris to restore highway connectivity.',
        ],
      },
      {
        heading: 'Official Advisory & Closing (~45 words)',
        points: [
          'Statement by District Disaster Management Officer on weather watch, damage survey, and compensation norms.',
        ],
      },
    ],
    rubric: [
      'Includes Headline, Placeholder Byline ("Special Correspondent" / "ABC" — never real name), Place, and Date.',
      'Written strictly in objective, third-person past tense (no "I think" or editorial preaching).',
      'Covers What, Where, When, Impact, Agency Response, and Official Follow-up.',
      'Strictly adheres to ~200 words (175–220 words).',
      'Clean factual tone matching UPSC CAPF Paper II standards.',
    ],
  },
  {
    id: 'p2-report-2',
    component: 'report',
    title: 'Rising Urban Heatwave Episodes Across Northern Indian Cities',
    promptText: 'Write a factual report in about 200 words on: "Severe Early-Summer Heatwave Disrupts Daily Life and Prompts City Heat Action Plans".',
    pyqReference: 'CAPF (AC) Paper II · Civic & Climate Report',
    marks: 10,
    targetWordsMin: 175,
    targetWordsMax: 220,
    modelOutline: [
      {
        heading: 'Mandatory Header',
        points: [
          'Headline: "Prolonged Heatwave Grips Northern Plains; Municipalities Activate Emergency Cooling Measures"',
          'Dateline: "By ABC, Staff Reporter | Jaipur, May 22, 2025:"',
        ],
      },
      {
        heading: 'Factual Situation (~65 words)',
        points: [
          'Daytime maxima crossing 46°C for six consecutive days; IMD orange-to-red alerts across Rajasthan, Delhi NCR, and Haryana.',
          'Spike in heat-exhaustion admissions among outdoor construction workers and street vendors; surge in peak afternoon power demand.',
        ],
      },
      {
        heading: 'Civic & Health Response (~90 words)',
        points: [
          'Municipal Heat Action Plans triggered: shaded drinking-water kiosks (pyaus), ORS distribution at transit hubs, staggered outdoor work timings (12 noon–4 pm advisory).',
          'Dedicated heatstroke wards opened in district hospitals; cool-roof reflective paint drives initiated on public shelters.',
        ],
      },
      {
        heading: 'Outlook (~40 words)',
        points: [
          'Meteorological office forecast of western disturbance relief later in the week and long-term urban canopy audit announced.',
        ],
      },
    ],
    rubric: [
      'Contains proper Headline, anonymous Byline, Place, and Date.',
      'Strictly third-person factual reporting without opinionated commentary.',
      'Includes quantified facts (temperatures, alerts, hospital/municipal actions).',
      'Word count stays tightly within 175–220 words.',
      'Clear journalistic flow from most critical facts to outlook.',
    ],
  },
  {
    id: 'p2-report-3',
    component: 'report',
    title: 'Coastal Cybersecurity & Maritime Safety Awareness Drive',
    promptText: 'Write a factual report in about 200 words on: "Joint Coastal Security and Fisherman Safety Exercise Conducted Along the Malabar Coast".',
    pyqReference: 'CAPF (AC) Paper II · Security & Outreach Report',
    marks: 10,
    targetWordsMin: 175,
    targetWordsMax: 220,
    modelOutline: [
      {
        heading: 'Mandatory Header',
        points: [
          'Headline: "Two-Day Joint Coastal Security Exercise Strengthens Surveillance Along Malabar Shoreline"',
          'Dateline: "By Special Correspondent | Kochi, November 18, 2024:"',
        ],
      },
      {
        heading: 'Scope & Participating Agencies (~65 words)',
        points: [
          'Coordinated drill involving Indian Coast Guard, Coastal Marine Police, CISF port units, customs, and local fishing cooperatives across 14 landing centres.',
        ],
      },
      {
        heading: 'Key Activities (~90 words)',
        points: [
          'Simulated interception of unidentified vessels, transponder verification, and rapid distress-beacon communication drills.',
          'Community outreach sessions briefing artisanal fishermen on biometric identity cards and toll-free maritime helpline protocols.',
        ],
      },
      {
        heading: 'Outcome (~40 words)',
        points: [
          'Joint debriefing highlighted improved interagency radio interoperability and stronger fisherfolk cooperation as "eyes and ears" at sea.',
        ],
      },
    ],
    rubric: [
      'Correct official report header with placeholder byline and dateline.',
      'Accurate naming of maritime agencies and concrete exercise components.',
      'Objective third-person journalistic prose throughout.',
      'Stays cleanly between 175 and 220 words.',
      'Zero personal opinions or first-person pronouns.',
    ],
  },

  // 4. PRECIS WRITING
  {
    id: 'p2-precis-1',
    component: 'precis',
    title: 'The Quiet Discipline of Institutional Trust',
    promptText: 'Write a précis of the passage below in about ONE-THIRD of its original length (target: 90–105 words) in your own words. Do NOT include a title unless asked, and avoid lifting verbatim sentences.',
    pyqReference: 'CAPF (AC) Paper II · 15-Mark Precis Drill (Original: 294 words)',
    marks: 15,
    targetWordsMin: 88,
    targetWordsMax: 108,
    passage:
      'Modern societies often imagine that public order rests primarily upon the visible machinery of enforcement—statutes, courtrooms, patrol vehicles, and electronic surveillance. Yet any experienced administrator knows that no state possesses enough inspectors or constables to police every transaction continuously. What actually holds complex civic life together is an invisible currency called institutional trust. When citizens believe that tax revenue builds usable clinics, that competitive examinations reward genuine merit, and that grievances receive impartial hearings regardless of social status, they comply voluntarily with shared rules. Voluntary compliance lowers the financial and social cost of governance dramatically.\n\nConversely, once ordinary people conclude that official processes favour wealth, influence, or arbitrary whim, cynicism spreads faster than any formal decree can repair. Citizens begin hoarding cash, avoiding formal courts, and treating public property with indifference. Rebuilding eroded trust is painstakingly slow because people judge institutions not by grand speeches on national holidays, but by small, everyday encounters—how politely a municipal clerk answers a widow’s pension query, how promptly a leaking water main is fixed, or how transparently a local tender is awarded.\n\nTherefore, strengthening governance requires far more than drafting stricter penalties or announcing digital portals. It demands consistent reliability at the cutting edge where the citizen meets the state. Predictable rules applied even-handedly, open audit trails, and courteous accountability turn distant bureaucratic offices into credible civic partners. Trust, once earned through steady daily competence, becomes a nation’s strongest and least expensive infrastructure.',
    modelOutline: [
      {
        heading: 'Model Précis (~96 words — exactly 1/3rd of 294 words)',
        points: [
          'Civic order relies less on constant policing than on institutional trust. When citizens observe fair examinations, impartial grievance redressal, and honest public spending, they follow laws voluntarily, reducing administrative costs. Conversely, perceived favouritism breeds cynicism, tax evasion, and neglect of public assets. Because citizens judge governance through routine local interactions—such as courteous clerks, timely repairs, and transparent tenders—eroded credibility recovers slowly. Effective reform must therefore look beyond stricter laws or digital portals toward consistent, transparent, and fair everyday service delivery. Earned through steady competence, public trust forms a nation’s most vital and economical foundation.',
        ],
      },
      {
        heading: 'Key Ideas That Must Appear',
        points: [
          'Institutional trust (not coercion alone) underpins civic order and voluntary compliance.',
          'Perceived bias spreads cynicism; trust is judged by everyday citizen-state encounters.',
          'Fair, consistent, transparent grassroots delivery makes trust a nation’s most economical foundation.',
        ],
      },
    ],
    rubric: [
      'Word count falls strictly within the 1/3rd band (88–108 words for a 294-word passage).',
      'Written as a single cohesive paragraph in your own words (no verbatim copying).',
      'Captures all 3 core movements: value of trust, danger of cynicism, and everyday reliability.',
      'Adds zero outside opinions, examples, or commentary not present in the original.',
      'Uses crisp third-person prose with exact economy of words.',
    ],
  },
  {
    id: 'p2-precis-2',
    component: 'precis',
    title: 'Why Scientific Curiosity Needs Patient Funding',
    promptText: 'Write a précis of the passage below in ONE-THIRD of its original length (target: 88–104 words) in your own words.',
    pyqReference: 'CAPF (AC) Paper II · 15-Mark Precis Drill (Original: 285 words)',
    marks: 15,
    targetWordsMin: 85,
    targetWordsMax: 105,
    passage:
      'Whenever national research budgets tighten, policymakers naturally feel tempted to channel almost every grant toward applied projects promising immediate commercial gadgets or rapid industrial patents. At first glance, favouring short-term deliverables looks fiscally prudent and easily defended before taxpayers. Yet the history of science tells a humbling counter-story: nearly every transformative technology of the modern age grew out of curiosity-driven basic research whose practical utility nobody could foresee at the time.\n\nWhen nineteenth-century physicists investigated abstract equations linking electricity and magnetism, they were not attempting to invent wireless telegraphy or satellite navigation; they simply wanted to understand nature’s underlying symmetries. Similarly, early molecular biologists probing obscure bacterial defence enzymes never predicted that their work would evolve decades later into precise gene-editing therapies. If funding agencies demand guaranteed commercial returns within three-year grant cycles, laboratories quietly abandon risky foundational questions in favour of safe, incremental tweaks to existing products.\n\nThis does not imply that applied engineering lacks value; bridging laboratory discoveries into affordable vaccines, solar cells, and clean-water sensors is vital for national welfare. Rather, applied innovation is the harvest, whereas basic research is the fertile topsoil. Starving foundational inquiry eventually exhausts the wellspring from which future breakthroughs emerge. A wise scientific ecosystem therefore protects steady, patient funding for open-ended university inquiry alongside mission-oriented technological development.',
    modelOutline: [
      {
        heading: 'Model Précis (~94 words — 1/3rd of 285 words)',
        points: [
          'During budget constraints, funding short-term commercial projects appears practical, yet scientific history proves major technologies originate from curiosity-driven basic research. Studies in electromagnetism and bacterial enzymes yielded wireless communications and gene-editing decades later without initial commercial aims. Demanding quick market returns pushes laboratories toward safe, minor tweaks rather than foundational inquiry. While applied engineering remains essential for delivering affordable medicines and clean technologies, it depends entirely on basic science as its source. Consequently, a sound research policy must sustain patient, open-ended foundational grants alongside mission-driven technological development.',
        ],
      },
      {
        heading: 'Essential Compression Checks',
        points: [
          'Drops extended rhetorical flourishes and compresses examples tightly into one concise sentence.',
          'Preserves the balanced conclusion: both basic research and applied engineering are needed.',
        ],
      },
    ],
    rubric: [
      'Length strictly within 85–105 words (~1/3rd of 285 words).',
      'Paraphrased cleanly in own prose without quoting the original’s metaphors verbatim.',
      'Retains the nuance that applied engineering is valuable, not dismissed.',
      'Single continuous paragraph with zero bullet points or outside facts.',
      'Grammatically tight, clear, and free of redundancy.',
    ],
  },

  // 5. READING COMPREHENSION
  {
    id: 'p2-rc-1',
    component: 'comprehension',
    title: 'River Floodplains and the Myth of Total Control',
    promptText: 'Read the passage carefully and answer all FIVE questions below in your own concise words (2–4 sentences each, 4 marks × 5 = 20 marks).',
    pyqReference: 'CAPF (AC) Paper II · 20-Mark Descriptive Comprehension',
    marks: 20,
    targetWordsMin: 180,
    targetWordsMax: 320,
    passage:
      'For much of the twentieth century, river engineering rested on an ambitious premise: that unpredictable monsoon rivers could be tamed permanently by boxing them inside high concrete embankments. In the short run, levees appeared triumphant—reclaiming lush alluvial strips for expanding suburbs, highways, and warehouses. Over several decades, however, hydrologists observed a sobering hydrological paradox. Deprived of natural floodplains where floodwaters once spread shallowly and deposited fine silt, confined rivers dropped their sediment load straight onto the riverbed between the walls. Gradually, the riverbed rose higher than the surrounding towns.\n\nOnce an exceptionally intense monsoon cloudburst struck, water trapped inside the narrow concrete chute surged with heightened velocity and destructive power. When an embankment inevitably breached, the ensuing inundation proved far deeper and deadlier than the gentle seasonal sheet-floods historic communities once lived with. Worse still, levees fostered a false sense of absolute safety—often called the "levee effect"—encouraging even denser residential construction right behind fragile earthen walls.\n\nContemporary watershed science therefore champions a humbler strategy known as "making room for the river." Rather than fighting water strictly with taller walls, planners restore upstream wetlands, preserve unbuilt riparian buffer parks that safely flood during peak rains, and elevate critical roads on stilts. Rivers are dynamic geological corridors, not static drainage pipes; learning to accommodate their seasonal pulse protects cities far more reliably than pretending to cage them.',
    subQuestions: [
      {
        id: 'q1',
        question: '1. What was the core assumption behind twentieth-century river embankment engineering, and what short-term appeal did it offer?',
        modelPoints: [
          'It assumed volatile monsoon rivers could be controlled permanently within tall concrete levees.',
          'In the short term, it freed fertile floodplain strips for urban housing, roads, and warehouses.',
        ],
      },
      {
        id: 'q2',
        question: '2. Explain the hydrological paradox caused by confining sediment-rich rivers between walls.',
        modelPoints: [
          'Unable to spread silt naturally across wide floodplains, the river deposits sediment directly on its own channel bed.',
          'Over decades, this raises the riverbed above neighbouring towns, making eventual breaches far more catastrophic.',
        ],
      },
      {
        id: 'q3',
        question: '3. What is the "levee effect" described by the author?',
        modelPoints: [
          'It is the false sense of total security created by embankments, which paradoxically attracts heavier urban settlement into high-risk flood zones behind those walls.',
        ],
      },
      {
        id: 'q4',
        question: '4. Outline the key practical elements of the "making room for the river" strategy.',
        modelPoints: [
          'Restoring upstream wetlands to slow peak flows.',
          'Keeping riparian buffer zones open as floodable parks rather than built concrete colonies.',
          'Elevating vital transport corridors on stilts instead of blocking water.',
        ],
      },
      {
        id: 'q5',
        question: '5. Why does the author describe rivers as "dynamic geological corridors, not static drainage pipes"?',
        modelPoints: [
          'Because rivers naturally expand, shift sediment, and pulse seasonally; cities stay safer by accommodating this living flow rather than attempting rigid containment.',
        ],
      },
    ],
    modelOutline: [
      {
        heading: 'Answering Strategy for CAPF Paper II Comprehension',
        points: [
          'Number your responses 1 to 5 clearly inside the scratchpad so each 4-mark sub-question gets a direct, self-contained 2–3 sentence answer.',
          'Paraphrase using your own sentence structure—UPSC examiners penalize verbatim lifting from the passage.',
          'Stick strictly to evidence inside the passage; never import outside river names or statistics not stated in the text.',
        ],
      },
    ],
    rubric: [
      'All 5 sub-questions answered explicitly and numbered clearly.',
      'Answers are paraphrased in own words rather than copied verbatim.',
      'Each answer directly addresses what is asked without unnecessary filler.',
      'Zero external opinions or facts outside the passage.',
      'Accurate grammar, punctuation, and concise sentence structure.',
    ],
  },
];

export const PAPER_TWO_GRAMMAR_ITEMS: readonly PaperTwoGrammarItem[] = [
  {
    id: 'p2-g-01',
    category: 'Voice Transformation',
    instruction: 'Rewrite in the Passive Voice:',
    prompt: 'The selection board will announce the final merit list tomorrow.',
    acceptedAnswers: ['The final merit list will be announced by the selection board tomorrow.', 'The final merit list will be announced tomorrow by the selection board.'],
    modelAnswer: 'The final merit list will be announced by the selection board tomorrow.',
    ruleNote: 'Future simple passive uses "will be + past participle (announced)".',
    pyqReference: 'CAPF Paper II Grammar Pattern',
  },
  {
    id: 'p2-g-02',
    category: 'Direct to Indirect Speech',
    instruction: 'Change into Indirect Speech:',
    prompt: 'The officer said to the cadets, "Do not leave your posts until relieved."',
    acceptedAnswers: [
      'The officer ordered the cadets not to leave their posts until relieved.',
      'The officer instructed the cadets not to leave their posts until relieved.',
      'The officer commanded the cadets not to leave their posts until relieved.',
      'The officer forbade the cadets to leave their posts until relieved.',
    ],
    modelAnswer: 'The officer ordered the cadets not to leave their posts until relieved.',
    ruleNote: 'Negative imperatives transform into "ordered/instructed + object + not to + verb" (or "forbade + object + to + verb").',
    pyqReference: 'CAPF 2023 Pattern',
  },
  {
    id: 'p2-g-03',
    category: 'Sentence Transformation',
    instruction: 'Rewrite using "No sooner ... than":',
    prompt: 'As soon as the siren sounded, the coastal volunteers rushed to the jetty.',
    acceptedAnswers: [
      'No sooner did the siren sound than the coastal volunteers rushed to the jetty.',
      'No sooner had the siren sounded than the coastal volunteers rushed to the jetty.',
    ],
    modelAnswer: 'No sooner did the siren sound than the coastal volunteers rushed to the jetty.',
    ruleNote: '"No sooner" triggers subject-auxiliary inversion ("did the siren sound" / "had the siren sounded") and pairs strictly with "than".',
    pyqReference: 'CAPF 2024 Pattern',
  },
  {
    id: 'p2-g-04',
    category: 'Remove "Too"',
    instruction: 'Rewrite removing "too" without changing the meaning:',
    prompt: 'The Himalayan trail was too steep for the overloaded mules to climb.',
    acceptedAnswers: [
      'The Himalayan trail was so steep that the overloaded mules could not climb it.',
    ],
    modelAnswer: 'The Himalayan trail was so steep that the overloaded mules could not climb it.',
    ruleNote: '"Too + adj + for X + to + verb" transforms into "so + adj + that + X + could not + verb + it" (match past tense!).',
    pyqReference: 'CAPF 2022 Pattern',
  },
  {
    id: 'p2-g-05',
    category: 'Error Correction',
    instruction: 'Correct the grammatical error in the sentence:',
    prompt: 'Scarcely had the convoy crossed the bridge then the landslide blocked the road.',
    acceptedAnswers: [
      'Scarcely had the convoy crossed the bridge when the landslide blocked the road.',
    ],
    modelAnswer: 'Scarcely had the convoy crossed the bridge when the landslide blocked the road.',
    ruleNote: '"Scarcely" and "Hardly" always take "when" (never "than" or "then").',
    pyqReference: 'CAPF 2023 Pattern',
  },
  {
    id: 'p2-g-06',
    category: 'Question Tag',
    instruction: 'Add the correct question tag to complete the sentence:',
    prompt: 'Few candidates understood the subtle clause in the directive, ______?',
    acceptedAnswers: ['did they', 'did they?', 'Few candidates understood the subtle clause in the directive, did they?'],
    modelAnswer: 'did they?',
    ruleNote: '"Few" (without "a") carries a negative sense, so it takes a POSITIVE question tag ("did they?").',
    pyqReference: 'CAPF 2024 Pattern',
  },
  {
    id: 'p2-g-07',
    category: 'Degree of Comparison',
    instruction: 'Rewrite in the Positive Degree without changing the meaning:',
    prompt: 'No other port on the western coast is busier than Mumbai.',
    acceptedAnswers: [
      'No other port on the western coast is as busy as Mumbai.',
      'No other port on the western coast is so busy as Mumbai.',
    ],
    modelAnswer: 'No other port on the western coast is as busy as Mumbai.',
    ruleNote: 'Comparative "No other X is -er than Y" converts to Positive "No other X is as/so [positive] as Y".',
    pyqReference: 'CAPF Paper II Grammar Pattern',
  },
  {
    id: 'p2-g-08',
    category: 'Preposition Precision',
    instruction: 'Fill in the blank with the exact preposition:',
    prompt: 'The retired magistrate was acquitted ______ all charges of procedural misconduct.',
    acceptedAnswers: ['of', 'The retired magistrate was acquitted of all charges of procedural misconduct.'],
    modelAnswer: 'of',
    ruleNote: '"Acquit" always takes the fixed preposition "of" (never "from").',
    pyqReference: 'CAPF 2023 Pattern',
  },
  {
    id: 'p2-g-09',
    category: 'Conditional Inversion',
    instruction: 'Rewrite omitting "If" without altering the meaning:',
    prompt: 'If the radar crew had spotted the squall earlier, the trawlers would have returned safely.',
    acceptedAnswers: [
      'Had the radar crew spotted the squall earlier, the trawlers would have returned safely.',
    ],
    modelAnswer: 'Had the radar crew spotted the squall earlier, the trawlers would have returned safely.',
    ruleNote: 'In third conditionals, omitting "if" inverts "Had + subject + past participle".',
    pyqReference: 'CAPF 2024 Pattern',
  },
  {
    id: 'p2-g-10',
    category: 'Simple to Complex Sentence',
    instruction: 'Convert into a Complex Sentence using "Although":',
    prompt: 'In spite of facing severe frostbite, the patrol completed the reconnaissance mission.',
    acceptedAnswers: [
      'Although the patrol faced severe frostbite, it completed the reconnaissance mission.',
      'Although they faced severe frostbite, the patrol completed the reconnaissance mission.',
    ],
    modelAnswer: 'Although the patrol faced severe frostbite, it completed the reconnaissance mission.',
    ruleNote: 'Replace the prepositional phrase "In spite of + gerund" with a finite subordinate clause ("Although + subject + verb"); never add "but" after "Although".',
    pyqReference: 'CAPF 2022 Pattern',
  },
  {
    id: 'p2-g-11',
    category: 'Error Correction',
    instruction: 'Correct the error in the sentence:',
    prompt: 'He is senior than all other engineers in the coastal telemetry division.',
    acceptedAnswers: [
      'He is senior to all other engineers in the coastal telemetry division.',
    ],
    modelAnswer: 'He is senior to all other engineers in the coastal telemetry division.',
    ruleNote: 'Latin comparatives ("senior, junior, superior, inferior, prior, prefer") take "to", never "than".',
    pyqReference: 'CAPF Paper II Grammar Pattern',
  },
  {
    id: 'p2-g-12',
    category: 'Affirmative to Negative',
    instruction: 'Change into a Negative Sentence without changing the meaning:',
    prompt: 'Every citizen respects an impartial judge.',
    acceptedAnswers: [
      'There is no citizen who does not respect an impartial judge.',
      'No citizen fails to respect an impartial judge.',
    ],
    modelAnswer: 'There is no citizen who does not respect an impartial judge.',
    ruleNote: 'Affirmative "Every X + verb" converts cleanly via double-negation ("There is no X who does not + verb" or "No X fails to...").',
    pyqReference: 'CAPF 2023 Pattern',
  },
  {
    id: 'p2-g-13',
    category: 'Preposition Precision',
    instruction: 'Fill in the blank with the correct preposition:',
    prompt: 'The revised maritime treaty comprises ______ twelve binding environmental annexes.',
    acceptedAnswers: [
      'no preposition',
      'none',
      'The revised maritime treaty comprises twelve binding environmental annexes.',
    ],
    modelAnswer: 'No preposition required ("comprises twelve binding environmental annexes")',
    ruleNote: 'Classic UPSC trap: active "comprise" means "consist of" and takes NO "of" directly after it (use either "comprises twelve" or "is comprised of twelve").',
    pyqReference: 'CAPF 2024 Pattern',
  },
  {
    id: 'p2-g-14',
    category: 'Direct to Indirect Speech',
    instruction: 'Rewrite in Indirect Speech:',
    prompt: 'She asked the archivist, "Have the copperplate grants been catalogued yet?"',
    acceptedAnswers: [
      'She asked the archivist whether the copperplate grants had been catalogued yet.',
      'She asked the archivist if the copperplate grants had been catalogued yet.',
    ],
    modelAnswer: 'She asked the archivist whether the copperplate grants had been catalogued yet.',
    ruleNote: 'Yes/no interrogatives use "whether/if", shift present perfect ("have been") to past perfect ("had been"), and use statement word order without a question mark.',
    pyqReference: 'CAPF Paper II Grammar Pattern',
  },
  {
    id: 'p2-g-15',
    category: 'Voice Transformation',
    instruction: 'Change from Passive to Active Voice:',
    prompt: 'The washed-out gorge bridge was rebuilt by army sappers within forty hours.',
    acceptedAnswers: [
      'Army sappers rebuilt the washed-out gorge bridge within forty hours.',
    ],
    modelAnswer: 'Army sappers rebuilt the washed-out gorge bridge within forty hours.',
    ruleNote: 'Past simple passive ("was rebuilt by X") becomes active past simple ("X rebuilt...").',
    pyqReference: 'CAPF 2022 Pattern',
  },
  {
    id: 'p2-g-16',
    category: 'Error Correction',
    instruction: 'Correct the tense/verb error in the sentence:',
    prompt: 'It is high time the municipal council revises its outdated flood drainage map.',
    acceptedAnswers: [
      'It is high time the municipal council revised its outdated flood drainage map.',
    ],
    modelAnswer: 'It is high time the municipal council revised its outdated flood drainage map.',
    ruleNote: '"It is high time + subject" takes the past subjunctive ("revised"), not present tense.',
    pyqReference: 'CAPF 2024 Pattern',
  },
];
