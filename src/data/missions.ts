import type { MissionEnvironmentId } from '../types/astrohealth.ts';
import { MEDIA_ASSETS } from '../assets/media.ts';

export interface MissionEnvironmentInfo {
  id: MissionEnvironmentId;
  name: string;
  shortName: string;
  orbitOrLocation: string;
  gravity: string;
  cabinPressure: string;
  oxygenPercent: string;
  commsDelay: string;
  radiationContext: string;
  durationTypical: string;
  imageUrl: string;
  summary: string;
  physiologicalFocus: string[];
  dailyCountermeasures: string[];
}

export const MISSION_ENVIRONMENTS: Record<MissionEnvironmentId, MissionEnvironmentInfo> = {
  spacecraft: {
    id: 'spacecraft',
    name: 'Transit Spacecraft (Orion / Crew Dragon Class)',
    shortName: 'Spacecraft',
    orbitOrLocation: 'Cislunar / LEO Transit Corridor',
    gravity: '0 g (Microgravity)',
    cabinPressure: '101.3 kPa (14.7 psi)',
    oxygenPercent: '21.0% O2 / N2 mix',
    commsDelay: '1.3 – 4 sec round-trip',
    radiationContext: 'Van Allen belt transit & solar particle monitoring',
    durationTypical: '3 – 21 days',
    imageUrl: MEDIA_ASSETS.heroOrbitalStation,
    summary:
      'Compact crewed transit vehicle designed for launch, orbital rendezvous, and deep-space trajectory burns. High mission tempo increases sleep scheduling demands and acute vestibular adaptation.',
    physiologicalFocus: [
      'Acute cephalic fluid shift and Space Adaptation Syndrome during initial 72 hours.',
      'Tightly constrained cabin volume requiring targeted hydration and compact resistance bands.',
      'CO2 partial pressure monitoring during high-workload rendezvous phases.',
    ],
    dailyCountermeasures: [
      'Scheduled fluid and electrolyte intake every 4 hours.',
      'Compact flywheel or resistance strap loading.',
      'Strict pre-sleep light discipline before docking windows.',
    ],
  },
  iss: {
    id: 'iss',
    name: 'International Space Station (ISS)',
    shortName: 'ISS',
    orbitOrLocation: 'Low Earth Orbit (~408 km altitude)',
    gravity: '~0.000001 g (Sustained Microgravity)',
    cabinPressure: '101.3 kPa (14.7 psi)',
    oxygenPercent: '21.0% O2 / N2 mix',
    commsDelay: '< 1 sec via TDRS relay',
    radiationContext: 'Protected partly by Earth magnetosphere (~0.5 mSv/day)',
    durationTypical: '180 days (Expedition)',
    imageUrl: MEDIA_ASSETS.missionIssModule,
    summary:
      'Permanent orbital research laboratory completing 16 sunrises and sunsets every 24 hours. Long-duration expeditions rely on structured daily exercise and circadian protocols.',
    physiologicalFocus: [
      'Progressive bone mineral density and lower-limb muscle deconditioning without mechanical loading.',
      'Circadian drift caused by 90-minute orbital daylight/darkness cycles.',
      'Spaceflight-Associated Neuro-Ocular Syndrome (SANS) monitoring over multi-month stays.',
    ],
    dailyCountermeasures: [
      '90–120 minutes daily on ARED resistive hardware and T2 treadmill.',
      'Scheduled Blue-enriched morning lighting and dim evening sleep quarters.',
      'Weekly resting cardiovascular and wellbeing trend checks.',
    ],
  },
  moon: {
    id: 'moon',
    name: 'Lunar Surface & Gateway Mission',
    shortName: 'Moon Mission',
    orbitOrLocation: 'Lunar South Pole / NRHO',
    gravity: '0.165 g (1/6 Earth Gravity)',
    cabinPressure: '56.5 kPa (8.2 psi exploration atmosphere)',
    oxygenPercent: '34.0% O2 enriched mix',
    commsDelay: '~2.6 sec round-trip',
    radiationContext: 'Outside magnetosphere (~1.2–1.5 mSv/day + SPE shelter protocols)',
    durationTypical: '14 – 60 days',
    imageUrl: MEDIA_ASSETS.heroOrbitalStation,
    summary:
      'Partial-gravity surface operations combining EVA geology traverses with reduced-pressure suit pre-breathe protocols and lunar regolith dust mitigation.',
    physiologicalFocus: [
      'Partial gravity gait biomechanics and high metabolic exertion during suited EVAs.',
      'Reduced cabin pressure (56.5 kPa / 34% O2) supporting faster EVA suit transition.',
      'Lunar dust airway protection and elevated radiation awareness.',
    ],
    dailyCountermeasures: [
      'Pre- and post-EVA SpO2, heart rate, and hydration verification.',
      'Suit-cooling thermal regulation and core temperature checks.',
      'Post-traverse musculoskeletal recovery and foot/joint inspection.',
    ],
  },
  mars: {
    id: 'mars',
    name: 'Mars Surface & Deep-Space Transit',
    shortName: 'Mars Mission',
    orbitOrLocation: 'Jezero / Arcadia Habitat & Heliocentric Transfer',
    gravity: '0.38 g (Surface) / 0 g (Transit)',
    cabinPressure: '70.3 kPa (10.2 psi)',
    oxygenPercent: '26.5% O2 / N2 mix',
    commsDelay: '8 – 44 min round-trip',
    radiationContext: 'Deep-space galactic cosmic rays + surface regolith shielding',
    durationTypical: '500 – 900 days',
    imageUrl: MEDIA_ASSETS.missionMarsHabitat,
    summary:
      'Long-duration autonomous exploration mission where communication latency prevents real-time ground coaching, making onboard crew wellness tracking and decision support essential.',
    physiologicalFocus: [
      'Autonomous medical self-reliance due to up to 44-minute round-trip communication delay.',
      'Long-term psychological wellbeing, crew cohesion, and 24.6-hour Martian sol adaptation.',
      'Post-transit physical reconditioning from 0 g transfer to 0.38 g Martian surface gravity.',
    ],
    dailyCountermeasures: [
      'Autonomous daily vital logging with local alert thresholds.',
      'Structured team wellbeing check-ins and recreational routines.',
      'Graduated 0.38 g surface mobility and resistance maintenance.',
    ],
  },
};

export type BodyZoneId =
  | 'heart'
  | 'lungs'
  | 'brain'
  | 'muscles_bones'
  | 'eyes_vestibular'
  | 'metabolic_core';

export interface BodyZoneEducation {
  id: BodyZoneId;
  title: string;
  systemName: string;
  summary: string;
  spaceEffects: string[];
  wellnessGuidance: string[];
  whenToContactMedical: string;
  relatedMetrics: ('heart_rate' | 'blood_pressure' | 'spo2' | 'sleep' | 'mood' | 'activity' | 'temperature' | 'glucose')[];
}

export const BODY_ZONE_INFO: Record<BodyZoneId, BodyZoneEducation> = {
  heart: {
    id: 'heart',
    title: 'Heart & Cardiovascular System',
    systemName: 'Cardiovascular Telemetry',
    summary:
      'Tracks resting heart rate and arterial blood pressure as fluid redistributes toward the upper torso in reduced gravity.',
    spaceEffects: [
      'Without downward gravity, roughly 1.5–2 liters of fluid shift toward the chest and head.',
      'Cardiovascular baroreceptors recalibrate, and resting heart rate or blood pressure patterns may shift slightly over multi-week missions.',
      'Orthostatic intolerance risk rises upon returning to lunar, Martian, or Earth gravity.',
    ],
    wellnessGuidance: [
      'Measure resting heart rate and blood pressure at a consistent time before intense activity.',
      'Combine daily aerobic intervals with hydration to support plasma volume.',
    ],
    whenToContactMedical:
      'Contact the mission medical team promptly for persistent readings crossing configured review limits, unexplained palpitations, chest discomfort, or dizziness.',
    relatedMetrics: ['heart_rate', 'blood_pressure'],
  },
  lungs: {
    id: 'lungs',
    title: 'Lungs & Respiratory Exchange',
    systemName: 'Pulmonary & Cabin Gas Exchange',
    summary:
      'Monitors peripheral blood oxygen saturation (SpO2) alongside pressurized cabin atmosphere conditions.',
    spaceEffects: [
      'In microgravity, ventilation and blood perfusion distribute more evenly from lung apex to base.',
      'Cabin air relies on active ventilation fans; stagnant CO2 pockets can cause headaches or fatigue if airflow is blocked.',
      'Lunar and Mars habitats may use lower cabin pressures with enriched oxygen percentages.',
    ],
    wellnessGuidance: [
      'Verify pulse oximeter finger warmth and sensor placement before recording an SpO2 alert.',
      'Ensure sleep station ventilation ducts remain unobstructed.',
    ],
    whenToContactMedical:
      'Consult the Flight Surgeon immediately if SpO2 remains below configured limits on repeat measurement or if accompanied by shortness of breath or unusual headache.',
    relatedMetrics: ['spo2'],
  },
  brain: {
    id: 'brain',
    title: 'Brain, Sleep & Behavioral Wellbeing',
    systemName: 'Neuro-Circadian & Behavioral Health',
    summary:
      'Combines daily sleep duration and mood/wellbeing check-ins to safeguard cognitive performance during isolated missions.',
    spaceEffects: [
      'Sixteen orbital sunrises every 24 hours on the ISS disrupt natural melatonin signaling.',
      'Long-duration confinement and communication delays (especially on Mars missions) challenge mood and sleep continuity.',
      'Cumulative sleep loss (< 6 hours/night) degrades reaction time and situational awareness.',
    ],
    wellnessGuidance: [
      'Protect a consistent 7–8.5 hour sleep window with dimmed cabin lighting 45 minutes prior.',
      'Complete daily subjective mood check-ins honestly to spot early fatigue trends.',
    ],
    whenToContactMedical:
      'Speak with behavioral health or the Flight Surgeon if sleep remains below 5.5 hours for several consecutive days or mood/stress scores trend downward.',
    relatedMetrics: ['sleep', 'mood'],
  },
  muscles_bones: {
    id: 'muscles_bones',
    title: 'Muscles & Skeletal System',
    systemName: 'Musculoskeletal Countermeasures',
    summary:
      'Tracks daily countermeasure exercise minutes designed to preserve bone mineral density and postural muscle strength.',
    spaceEffects: [
      'Weightless environments remove mechanical loading from the spine, hips, and calf muscles.',
      'Without resistive countermeasures, astronauts can lose 1–1.5% bone mineral density per month in weight-bearing regions.',
      'Back stiffness and mild spinal elongation are common during initial orbital adaptation.',
    ],
    wellnessGuidance: [
      'Target 60–120 minutes of combined resistive (ARED-style) and aerobic training daily.',
      'Log activity minutes and note any joint soreness or recovery fatigue.',
    ],
    whenToContactMedical:
      'Alert mission medical support if acute musculoskeletal pain, joint swelling, or numbness interferes with routine tasks or exercise.',
    relatedMetrics: ['activity'],
  },
  eyes_vestibular: {
    id: 'eyes_vestibular',
    title: 'Eyes, Inner Ear & Balance',
    systemName: 'Neuro-Ocular & Vestibular Adaptation',
    summary:
      'Educational reference for Spaceflight-Associated Neuro-Ocular Syndrome (SANS) and spatial orientation adaptation.',
    spaceEffects: [
      'Fluid shifts toward the head can mildly elevate intracranial and optic nerve sheath pressure over long flights.',
      'The inner ear otoliths receive altered gravity cues, causing temporary motion sensitivity during mission transitions.',
    ],
    wellnessGuidance: [
      'Complete scheduled visual acuity checks and report any blurriness or visual field changes early.',
      'Use deliberate head movements during the first 48 hours of gravity transitions.',
    ],
    whenToContactMedical:
      'Contact the medical officer promptly for any new visual blurriness, persistent headache, or prolonged balance disorientation.',
    relatedMetrics: ['blood_pressure', 'mood'],
  },
  metabolic_core: {
    id: 'metabolic_core',
    title: 'Core Temperature, Glucose & Hydration',
    systemName: 'Metabolic & Thermoregulation',
    summary:
      'Monitors core body temperature and optional blood glucose alongside daily hydration adherence.',
    spaceEffects: [
      'Without natural air convection in microgravity, body heat dissipation relies heavily on cabin airflow and perspiration.',
      'Altered appetite and fluid shifts can subtly affect blood glucose stability and hydration status.',
    ],
    wellnessGuidance: [
      'Maintain steady fluid intake across each mission shift rather than drinking large volumes at once.',
      'Record body temperature before and after intense EVA or exercise blocks if feeling overheated.',
    ],
    whenToContactMedical:
      'Consult mission medical staff if core temperature rises above configured review limits, chills occur, or blood glucose readings fall outside expected bands.',
    relatedMetrics: ['temperature', 'glucose'],
  },
};
