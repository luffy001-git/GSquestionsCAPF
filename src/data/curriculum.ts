import type { DayCurriculumBlueprint, ScienceSubject } from '../types/quiz';

interface RawDayPlan {
  day: number;
  title: string;
  focusSubjects: ScienceSubject[];
  plannedTopics: string[];
}

const RAW_50_DAY_SYLLABUS: RawDayPlan[] = [
  {
    day: 1,
    title: 'Foundations of Motion, Matter & Cell Biology',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology', 'Environment & Ecology'],
    plannedTopics: ['Newtonian Mechanics', 'Periodic Trends', 'Cell Organelles', 'Carbohydrates', 'Acid Rain'],
  },
  {
    day: 2,
    title: 'Optics, Acids–Bases & Human Organ Systems',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Biology', 'Everyday Science'],
    plannedTopics: ['Mirrors & Lenses', 'pH & Salts', 'Brain & Endocrine', 'Plant Tissues', 'Wave Optics'],
  },
  {
    day: 3,
    title: 'Electricity, Metals–Non-Metals & Immunity',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Electromagnetic Induction', 'Reactivity Series', 'Pathogens & Vaccines', 'Blood & Circulation', 'Semiconductors'],
  },
  {
    day: 4,
    title: 'Thermal Physics, Carbon Compounds & Photosynthesis',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Environment & Ecology', 'Everyday Science'],
    plannedTopics: ['Heat Transfer & Latent Heat', 'Allotropes & Functional Groups', 'Plant Physiology', 'Greenhouse Gases', 'Domestic Chemistry'],
  },
  {
    day: 5,
    title: 'Sound Waves, Atomic Structure & Genetics',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Acoustics & Ultrasound', 'Isotopes & Bonding', 'DNA, RNA & Heredity', 'Vitamins & Nutrition', 'Biotechnology'],
  },
  {
    day: 6,
    title: 'Gravitation, Metallurgy & Respiratory Physiology',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Biology', 'Environment & Ecology'],
    plannedTopics: ['Gravitation & Fluids', 'Alloys & Corrosion', 'Respiration & Enzymes', 'Kingdom Classification', 'Ozone & Photochemical Smog'],
  },
  {
    day: 7,
    title: 'Work–Energy, Solutions & Nervous Coordination',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Everyday Science', 'Applied Science & Tech'],
    plannedTopics: ['Work, Energy & Power', 'Colloids & Mixtures', 'Reflex & Sense Organs', 'Polymers & Fibres', 'Space & Satellite Orbits'],
  },
  {
    day: 8,
    title: 'Magnetism, Chemical Reactions & Excretory Systems',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Biology', 'Environment & Ecology'],
    plannedTopics: ['DC/AC & Magnetism', 'Redox & Electrolysis', 'Nephron & Osmoregulation', 'Plant Hormones', 'Biogeochemical Cycles'],
  },
  {
    day: 9,
    title: 'Optical Instruments, Organic Everyday Molecules & Microbes',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science', 'Applied Science & Tech'],
    plannedTopics: ['Human Eye & Scattering', 'Soaps, Detergents & Fuels', 'Useful & Pathogenic Microbes', 'Food Preservation', 'Nuclear Energy'],
  },
  {
    day: 10,
    title: 'Fluid Mechanics, Industrial Chemicals & Ecological Energetics',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology', 'Environment & Ecology'],
    plannedTopics: ['Surface Tension & Buoyancy', 'Industrial Salts & Fertilizers', 'Digestive Enzymes', 'Trophic Pyramids', 'Laser & Fibre Optics'],
  },
  {
    day: 11,
    title: 'Kinematics Graphs, Stoichiometry & Plant Reproduction',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science'],
    plannedTopics: ['Velocity-Time Graphs', 'Mole Concept', 'Pollination & Seed Dispersal', 'Household Electrical Safety'],
  },
  {
    day: 12,
    title: 'Electrostatics, Periodic Classification & Musculoskeletal System',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Coulomb Force & Capacitors', 'Ionization Energy & Valency', 'Joints & Muscle Contraction', 'Medical Imaging (MRI/CT)'],
  },
  {
    day: 13,
    title: 'Total Internal Reflection, Hardness of Water & Cell Division',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Environment & Ecology'],
    plannedTopics: ['Optical Fibres & Mirage', 'Temporary vs Permanent Hardness', 'Mitosis & Meiosis', 'Eutrophication & BOD'],
  },
  {
    day: 14,
    title: 'Simple Harmonic Motion, Halogens & Endocrine Regulation',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Everyday Science'],
    plannedTopics: ['Pendulum & Resonance', 'Chlorine & Fluorine Compounds', 'Pituitary & Thyroid Hormones', 'Antacids & Analgesics'],
  },
  {
    day: 15,
    title: 'Radioactivity, Noble Gases & Biodiversity Conservation Science',
    focusSubjects: ['Physics', 'Chemistry', 'Environment & Ecology', 'Applied Science & Tech'],
    plannedTopics: ['Alpha, Beta & Gamma Decay', 'Inert Gas Applications', 'In-situ vs Ex-situ Ecology', 'Remote Sensing Sensors'],
  },
  {
    day: 16,
    title: 'Rotational Dynamics, Hydrocarbons & Animal Tissues',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology'],
    plannedTopics: ['Torque & Angular Momentum', 'Alkanes, Alkenes & Alkynes', 'Epithelial & Connective Tissues', 'Blood Clotting Cascade'],
  },
  {
    day: 17,
    title: 'Semiconductors, Electrochemistry & Genetic Disorders',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Applied Science & Tech'],
    plannedTopics: ['p-n Junction & LEDs', 'Galvanic Cells & Batteries', 'Chromosomal & Mendelian Traits', 'CRISPR & Recombinant DNA'],
  },
  {
    day: 18,
    title: 'Thermodynamics Laws, Glass & Ceramics & Plant Nutrition',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science'],
    plannedTopics: ['Adiabatic & Isothermal Processes', 'Silicates & Annealed Glass', 'Mineral Deficiency in Plants', 'Refrigeration Cycle'],
  },
  {
    day: 19,
    title: 'Electromagnetic Spectrum, Propellants & Neurobiology',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['UV, IR & Microwave Applications', 'Rocket Propellants', 'Synaptic Transmission', 'Radar & Sonar Principles'],
  },
  {
    day: 20,
    title: 'Surface Phenomena, Cement & Paints & Vector-Borne Diseases',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science'],
    plannedTopics: ['Capillarity & Viscosity', 'Portland Cement Composition', 'Malaria, Dengue & Kala-Azar', 'Water Purifiers (RO/UV)'],
  },
  {
    day: 21,
    title: 'Circular Motion, Transition Metals & Plant Vascular Physiology',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Environment & Ecology'],
    plannedTopics: ['Centripetal Force & Banking', 'Catalytic Transition Metals', 'Transpiration Pull & Root Pressure', 'Carbon Sequestration'],
  },
  {
    day: 22,
    title: 'Dispersion & Polarization, Esters & Alcohols & Immunology',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Rainbow Formation & Polaroids', 'Ethanol & Ethanoic Acid', 'Humoral vs Cell-Mediated Immunity', 'mRNA & Subunit Vaccines'],
  },
  {
    day: 23,
    title: 'Transformers, Fertilizers & Soil Chemistry & Fungi',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Environment & Ecology'],
    plannedTopics: ['Step-Up/Step-Down Transformers', 'NPK & Urea Synthesis', 'Mycorrhizae & Lichens', 'Acid Soils & Liming'],
  },
  {
    day: 24,
    title: 'Doppler Effect, Colloidal Systems & Human Reproductive Biology',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Everyday Science'],
    plannedTopics: ['Acoustic & Optical Doppler Shift', 'Emulsions, Aerosols & Gels', 'Gametogenesis & Hormones', 'Pasteurization & Fermentation'],
  },
  {
    day: 25,
    title: 'Mid-Challenge Integrated Revision: Mechanics, Bonding & Cytology',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Conservation Laws', 'Hydrogen Bonding', 'Prokaryote vs Eukaryote', 'Cardiac Cycle', 'ISRO Launch Vehicles'],
  },
  {
    day: 26,
    title: 'Elasticity & Stress, Metallurgy of Iron & Aluminium & Bryophytes',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science'],
    plannedTopics: ['Young Modulus & Hooke Law', 'Blast Furnace & Hall-Heroult', 'Cryptogams vs Phanerogams', 'Pressure Cooker Physics'],
  },
  {
    day: 27,
    title: 'Photoelectric Effect, Nuclear Chemistry & Sensory Physiology',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Work Function & Photons', 'Fission vs Fusion Fuels', 'Cochlea & Vestibular Balance', 'Photovoltaic Solar Cells'],
  },
  {
    day: 28,
    title: 'Atmospheric Pressure & Fluids, Green Chemistry & Wetlands',
    focusSubjects: ['Physics', 'Chemistry', 'Environment & Ecology', 'Everyday Science'],
    plannedTopics: ['Barometer & Bernoulli Principle', 'Biodegradable Plastics', 'Mangrove & Wetland Ecology', 'Aerosol Propellants'],
  },
  {
    day: 29,
    title: 'Circuit Networks, Organic Polymers & Metabolic Pathways',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology'],
    plannedTopics: ['Kirchhoff Laws & Bridges', 'Nylon, Bakelite & Teflon', 'Glycolysis & Krebs Cycle', 'Liver Metabolic Functions'],
  },
  {
    day: 30,
    title: 'Wave Interference, Acid-Base Buffers & Antimicrobial Resistance',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Applied Science & Tech'],
    plannedTopics: ['Thin-Film Interference', 'Blood Bicarbonate Buffer', 'Antibiotics vs Antivirals', 'Biosensors & Diagnostics'],
  },
  {
    day: 31,
    title: 'Projectile Motion, Chemical Kinetics & Marine Ecosystems',
    focusSubjects: ['Physics', 'Chemistry', 'Environment & Ecology', 'Biology'],
    plannedTopics: ['Range & Trajectory', 'Catalysts & Activation Energy', 'Coral Bleaching Biology', 'Osmoregulation in Fish'],
  },
  {
    day: 32,
    title: 'Optical Aberrations, Coordination Compounds & Blood Groups',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Everyday Science'],
    plannedTopics: ['Chromatic & Spherical Aberration', 'Chlorophyll & Haemoglobin Complexes', 'ABO & Rh Compatibility', 'Sunscreens & UV Filters'],
  },
  {
    day: 33,
    title: 'Magnetic Materials, Fuels & Octane Number & Plant Tropisms',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science'],
    plannedTopics: ['Dia-, Para- & Ferromagnetism', 'CNG, LPG & Hydrogen Fuel', 'Phototropism & Geotropism', 'Catalytic Converters'],
  },
  {
    day: 34,
    title: 'Superconductivity, Alloys in Defence & Autoimmune Conditions',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Meissner Effect & Cryogenics', 'Titanium & Nickel Superalloys', 'Allergy & Autoimmunity', 'LiDAR & Thermal Imaging'],
  },
  {
    day: 35,
    title: 'Thermal Expansion, Soaps vs Syndets & Ecological Succession',
    focusSubjects: ['Physics', 'Chemistry', 'Environment & Ecology', 'Everyday Science'],
    plannedTopics: ['Anomalous Expansion of Water', 'Micelle Formation', 'Primary vs Secondary Succession', 'Thermos Flask Insulation'],
  },
  {
    day: 36,
    title: 'Escape Velocity & Satellites, Carbon Capture & Stem Cells',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Applied Science & Tech'],
    plannedTopics: ['Geostationary vs Polar Orbits', 'CO2 Absorption Chemistry', 'Totipotent & Pluripotent Cells', 'NavIC & GPS Principles'],
  },
  {
    day: 37,
    title: 'X-Rays & Lasers, Non-Metal Oxides & Endocrine Feedback Loops',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Stimulated Emission', 'Amphoteric & Acidic Oxides', 'Insulin-Glucagon Homeostasis', 'Optical Tweezers & Spectroscopy'],
  },
  {
    day: 38,
    title: 'Friction & Lubrication, Food Additives & Bio-Indicators',
    focusSubjects: ['Physics', 'Chemistry', 'Environment & Ecology', 'Everyday Science'],
    plannedTopics: ['Static vs Rolling Friction', 'Artificial Sweeteners & Antioxidants', 'Lichens & Benthic Indicators', 'Microwave Oven Heating'],
  },
  {
    day: 39,
    title: 'Nuclear Reactors, Heavy Water & DNA Fingerprinting',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Applied Science & Tech'],
    plannedTopics: ['Moderators & Control Rods', 'Deuterium Oxide Properties', 'VNTRs & PCR Amplification', 'Fast Breeder Technology'],
  },
  {
    day: 40,
    title: 'Acoustics & Musical Scales, Medicinal Chemistry & Zoonoses',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology'],
    plannedTopics: ['Harmonics & Pitch vs Loudness', 'Antiseptics vs Disinfectants', 'Zoonotic Spillover Biology', 'Lymphatic Circulation'],
  },
  {
    day: 41,
    title: 'Blackbody Radiation, Electroplating & Invasive Species Ecology',
    focusSubjects: ['Physics', 'Chemistry', 'Environment & Ecology', 'Everyday Science'],
    plannedTopics: ['Stefan-Boltzmann & Wien Law', 'Faraday Laws of Electrolysis', 'Trophic Cascades', 'LED vs CFL Efficiency'],
  },
  {
    day: 42,
    title: 'Microscopes & Telescopes, Surfactants & Neurotransmitters',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Resolving Power & Magnification', 'Emulsifiers & Foams', 'Acetylcholine & Dopamine', 'Electron Microscopy'],
  },
  {
    day: 43,
    title: 'Centre of Mass, Chemical Equilibrium & Plant Secondary Metabolites',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science'],
    plannedTopics: ['Stability & Equilibrium', 'Le Chatelier Principle', 'Alkaloids, Tannins & Latex', 'Dry Ice & Sublimation'],
  },
  {
    day: 44,
    title: 'Communication Waves, Battery Chemistry & Gut Microbiome',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Applied Science & Tech'],
    plannedTopics: ['Ionospheric Reflection & 5G Bands', 'Lithium-Ion & Fuel Cells', 'Symbiotic Gut Flora', 'Quantum Dots & Displays'],
  },
  {
    day: 45,
    title: 'Archimedes & Pascal Law, Atmospheric Aerosols & Nitrogen Fixation',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Environment & Ecology'],
    plannedTopics: ['Hydraulic Brakes & Hydrometers', 'PM2.5 vs PM10 Chemistry', 'Rhizobium & Leghemoglobin', 'Acidification of Oceans'],
  },
  {
    day: 46,
    title: 'High-Yield CAPF PYQ Drill I: Optics, Salts & Cell Physiology',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Human Physiology'],
    plannedTopics: ['Sign Conventions & Mirrors', 'Common Chemical Names', 'Mitochondria & Chloroplasts', 'Enzyme Specificity'],
  },
  {
    day: 47,
    title: 'High-Yield CAPF PYQ Drill II: Circuits, Metallurgy & Diseases',
    focusSubjects: ['Physics', 'Chemistry', 'Biology', 'Everyday Science'],
    plannedTopics: ['Domestic Power & Fuse Ratings', 'Ore-Metal Matching', 'Deficiency & Infectious Diseases', 'Polymer Monomers'],
  },
  {
    day: 48,
    title: 'High-Yield CAPF PYQ Drill III: Waves, Environmental Chemistry & Biotech',
    focusSubjects: ['Physics', 'Chemistry', 'Environment & Ecology', 'Applied Science & Tech'],
    plannedTopics: ['Ultrasound & SONAR', 'Stratospheric Ozone Reactions', 'GM Crops & Biofortification', 'Nanomaterials'],
  },
  {
    day: 49,
    title: 'High-Yield CAPF PYQ Drill IV: Mechanics, Biomolecules & Homeostasis',
    focusSubjects: ['Physics', 'Chemistry', 'Human Physiology', 'Biology'],
    plannedTopics: ['Momentum & Impulse', 'Carbohydrates, Lipids & Proteins', 'Renal & Hormonal Control', 'Plant Growth Regulators'],
  },
  {
    day: 50,
    title: 'Capstone CAPF General Science Synthesis (Full Paper-I Rigour)',
    focusSubjects: [
      'Physics',
      'Chemistry',
      'Biology',
      'Human Physiology',
      'Environment & Ecology',
      'Applied Science & Tech',
    ],
    plannedTopics: [
      'Cross-Disciplinary Statements',
      'Experimental Reasoning',
      'Applied Science Synthesis',
      'Final Readiness Check',
    ],
  },
];

export function buildFiftyDayBlueprints(
  verifiedCountByDay: Record<number, number>
): DayCurriculumBlueprint[] {
  return RAW_50_DAY_SYLLABUS.map((item) => {
    const verifiedCount = verifiedCountByDay[item.day] ?? 0;
    return {
      ...item,
      totalSlots: 20,
      verifiedCount,
      status: verifiedCount === 20 ? 'Ready' : 'Pending Audit',
    };
  });
}
