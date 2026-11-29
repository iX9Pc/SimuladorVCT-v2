import type { Region, RoleName } from "../../core/index.ts";
import type {
  LegendCountryOption,
  LegendDilemma,
  LegendInvestmentKey,
  LegendMatchFocusId,
  LegendPhaseId,
  LegendRecessActivityId,
  LegendStatKey,
  LegendTrainingId,
  OpenClubSeed,
  ScoutingOriginId,
  SubregionConfig,
  SubregionId
} from "./types.ts";

export const LEGEND_STAT_META: Array<{
  key: LegendStatKey;
  short: string;
  label: string;
  desc: string;
}> = [
  { key: "aim", short: "AIM", label: "Puntería", desc: "Precisión mecánica y duelos puros" },
  { key: "fd", short: "FD", label: "First Duel", desc: "Impacto en aperturas y primeras bajas" },
  { key: "clutch", short: "CLU", label: "Clutch", desc: "Temple en situaciones 1vX y cierre" },
  { key: "entry", short: "ENT", label: "Entrada", desc: "Agresividad al tomar espacio y sites" },
  { key: "util", short: "UTI", label: "Utilidad", desc: "Uso de habilidades, soporte y combos" },
  { key: "igl", short: "IGL", label: "Lectura / IGL", desc: "Macro, mid-rounding y liderazgo táctico" },
  { key: "conf", short: "CNF", label: "Confianza", desc: "Presencia en LAN, ego competitivo y temple" },
  { key: "cons", short: "CNS", label: "Consistencia", desc: "Regularidad mapa a mapa sin bajones" }
];

/**
 * Modificadores exactos por subregión (balance suma-cero: +4 / +2 y -3 / -3)
 */
export const SUBREGIONS: Record<SubregionId, SubregionConfig> = {
  na: {
    id: "na",
    label: "Norteamérica",
    territory: "AMERICAS",
    tagline: "Confianza en LAN y mecánica explosiva, con menor estructura de utilidad",
    modifiers: { conf: 4, aim: 2, cons: -3, util: -3 }
  },
  br: {
    id: "br",
    label: "Brasil",
    territory: "AMERICAS",
    tagline: "Entradas feroces y factor clutch bajo presión, estilo caótico",
    modifiers: { entry: 4, clutch: 2, igl: -3, util: -3 }
  },
  latam: {
    id: "latam",
    label: "LATAM",
    territory: "AMERICAS",
    tagline: "Duelos de apertura implacables y toma de espacio agresiva",
    modifiers: { fd: 4, entry: 2, igl: -3, cons: -3 }
  },
  eu_west: {
    id: "eu_west",
    label: "Europa Occidental / Nórdicos",
    territory: "EMEA",
    tagline: "Cerebro táctico, mid-rounding y utilidad estructurada",
    modifiers: { igl: 4, util: 2, entry: -3, aim: -3 }
  },
  tr: {
    id: "tr",
    label: "Turquía",
    territory: "EMEA",
    tagline: "Reyes del clutch y confianza sin miedo frente a cualquier rival",
    modifiers: { clutch: 4, conf: 2, util: -3, igl: -3 }
  },
  cis: {
    id: "cis",
    label: "CIS",
    territory: "EMEA",
    tagline: "Disciplina de utilidad milimétrica y consistencia de acero",
    modifiers: { util: 4, cons: 2, entry: -3, conf: -3 }
  },
  mena: {
    id: "mena",
    label: "MENA",
    territory: "EMEA",
    tagline: "Puntería pura y velocidad letal en primeros duelos",
    modifiers: { aim: 4, fd: 2, igl: -3, cons: -3 }
  },
  kr: {
    id: "kr",
    label: "Corea",
    territory: "PACIFIC",
    tagline: "Consistencia robótica y ejecución impecable de protocolos",
    modifiers: { cons: 4, util: 2, clutch: -3, fd: -3 }
  },
  jp: {
    id: "jp",
    label: "Japón",
    territory: "PACIFIC",
    tagline: "Juego colectivo basado en utilidad, combos y macro disciplinado",
    modifiers: { util: 4, igl: 2, fd: -3, conf: -3 }
  },
  sea: {
    id: "sea",
    label: "Sudeste Asiático",
    territory: "PACIFIC",
    tagline: "Ritmo vertiginoso W-Gaming con puntería y entradas imparables",
    modifiers: { aim: 4, entry: 2, cons: -3, igl: -3 }
  },
  oce: {
    id: "oce",
    label: "Oceanía",
    territory: "PACIFIC",
    tagline: "Liderazgo táctico adaptable respaldado por buen aim",
    modifiers: { igl: 4, aim: 2, clutch: -3, conf: -3 }
  },
  sa: {
    id: "sa",
    label: "India / Asia del Sur",
    territory: "PACIFIC",
    tagline: "Instinto de clutch y agresividad en duelos iniciales",
    modifiers: { clutch: 4, fd: 2, util: -3, cons: -3 }
  },
  cn: {
    id: "cn",
    label: "China",
    territory: "CHINA",
    tagline: "Confianza inquebrantable en escenario grande y regularidad sostenida",
    modifiers: { conf: 4, cons: 2, aim: -3, clutch: -3 }
  }
};

export const LEGEND_COUNTRIES: LegendCountryOption[] = [
  // Americas — Norteamérica
  { code: "US", name: "Estados Unidos", flag: "🇺🇸", territory: "AMERICAS", subregionId: "na" },
  { code: "CA", name: "Canadá", flag: "🇨🇦", territory: "AMERICAS", subregionId: "na" },
  // Americas — Brasil
  { code: "BR", name: "Brasil", flag: "🇧🇷", territory: "AMERICAS", subregionId: "br" },
  // Americas — LATAM
  { code: "PE", name: "Perú", flag: "🇵🇪", territory: "AMERICAS", subregionId: "latam" },
  { code: "CL", name: "Chile", flag: "🇨🇱", territory: "AMERICAS", subregionId: "latam" },
  { code: "AR", name: "Argentina", flag: "🇦🇷", territory: "AMERICAS", subregionId: "latam" },
  { code: "MX", name: "México", flag: "🇲🇽", territory: "AMERICAS", subregionId: "latam" },
  { code: "CO", name: "Colombia", flag: "🇨🇴", territory: "AMERICAS", subregionId: "latam" },
  { code: "UY", name: "Uruguay", flag: "🇺🇾", territory: "AMERICAS", subregionId: "latam" },
  { code: "EC", name: "Ecuador", flag: "🇪🇨", territory: "AMERICAS", subregionId: "latam" },

  // EMEA — Europa Occidental / Nórdicos
  { code: "ES", name: "España", flag: "🇪🇸", territory: "EMEA", subregionId: "eu_west" },
  { code: "FR", name: "Francia", flag: "🇫🇷", territory: "EMEA", subregionId: "eu_west" },
  { code: "GB", name: "Reino Unido", flag: "🇬🇧", territory: "EMEA", subregionId: "eu_west" },
  { code: "SE", name: "Suecia", flag: "🇸🇪", territory: "EMEA", subregionId: "eu_west" },
  { code: "FI", name: "Finlandia", flag: "🇫🇮", territory: "EMEA", subregionId: "eu_west" },
  { code: "DE", name: "Alemania", flag: "🇩🇪", territory: "EMEA", subregionId: "eu_west" },
  { code: "PL", name: "Polonia", flag: "🇵🇱", territory: "EMEA", subregionId: "eu_west" },
  { code: "NL", name: "Países Bajos", flag: "🇳🇱", territory: "EMEA", subregionId: "eu_west" },
  { code: "PT", name: "Portugal", flag: "🇵🇹", territory: "EMEA", subregionId: "eu_west" },
  // EMEA — Turquía
  { code: "TR", name: "Turquía", flag: "🇹🇷", territory: "EMEA", subregionId: "tr" },
  // EMEA — CIS
  { code: "RU", name: "Rusia", flag: "🇷🇺", territory: "EMEA", subregionId: "cis" },
  { code: "UA", name: "Ucrania", flag: "🇺🇦", territory: "EMEA", subregionId: "cis" },
  { code: "KZ", name: "Kazajistán", flag: "🇰🇿", territory: "EMEA", subregionId: "cis" },
  // EMEA — MENA
  { code: "MA", name: "Marruecos", flag: "🇲🇦", territory: "EMEA", subregionId: "mena" },
  { code: "SA", name: "Arabia Saudita", flag: "🇸🇦", territory: "EMEA", subregionId: "mena" },
  { code: "EG", name: "Egipto", flag: "🇪🇬", territory: "EMEA", subregionId: "mena" },
  { code: "AE", name: "Emiratos Árabes", flag: "🇦🇪", territory: "EMEA", subregionId: "mena" },
  { code: "TN", name: "Túnez", flag: "🇹🇳", territory: "EMEA", subregionId: "mena" },

  // Pacific — Corea
  { code: "KR", name: "Corea del Sur", flag: "🇰🇷", territory: "PACIFIC", subregionId: "kr" },
  // Pacific — Japón
  { code: "JP", name: "Japón", flag: "🇯🇵", territory: "PACIFIC", subregionId: "jp" },
  // Pacific — Sudeste Asiático
  { code: "ID", name: "Indonesia", flag: "🇮🇩", territory: "PACIFIC", subregionId: "sea" },
  { code: "SG", name: "Singapur", flag: "🇸🇬", territory: "PACIFIC", subregionId: "sea" },
  { code: "PH", name: "Filipinas", flag: "🇵🇭", territory: "PACIFIC", subregionId: "sea" },
  { code: "TH", name: "Tailandia", flag: "🇹🇭", territory: "PACIFIC", subregionId: "sea" },
  { code: "VN", name: "Vietnam", flag: "🇻🇳", territory: "PACIFIC", subregionId: "sea" },
  { code: "MY", name: "Malasia", flag: "🇲🇾", territory: "PACIFIC", subregionId: "sea" },
  // Pacific — Oceanía
  { code: "AU", name: "Australia", flag: "🇦🇺", territory: "PACIFIC", subregionId: "oce" },
  { code: "NZ", name: "Nueva Zelanda", flag: "🇳🇿", territory: "PACIFIC", subregionId: "oce" },
  // Pacific — India / Asia del Sur
  { code: "IN", name: "India", flag: "🇮🇳", territory: "PACIFIC", subregionId: "sa" },
  { code: "PK", name: "Pakistán", flag: "🇵🇰", territory: "PACIFIC", subregionId: "sa" },

  // China
  { code: "CN", name: "China", flag: "🇨🇳", territory: "CHINA", subregionId: "cn" },
  { code: "TW", name: "Taiwán", flag: "🇹🇼", territory: "CHINA", subregionId: "cn" },
  { code: "HK", name: "Hong Kong", flag: "🇭🇰", territory: "CHINA", subregionId: "cn" }
];

export const LEGEND_ROLES: Array<{
  role: RoleName;
  tagline: string;
  baseStats: Record<LegendStatKey, number>;
}> = [
  {
    role: "Duelista",
    tagline: "Punta de lanza y creación de espacio en aperturas",
    baseStats: { aim: 78, fd: 79, clutch: 72, entry: 80, util: 69, igl: 62, conf: 74, cons: 73 }
  },
  {
    role: "Iniciador",
    tagline: "Información, flashes de soporte y coordinación de execs",
    baseStats: { aim: 74, fd: 72, clutch: 74, entry: 72, util: 80, igl: 73, conf: 72, cons: 76 }
  },
  {
    role: "Controlador",
    tagline: "Control de humos, tiempos del mapa y visión macro",
    baseStats: { aim: 73, fd: 71, clutch: 76, entry: 70, util: 79, igl: 77, conf: 73, cons: 76 }
  },
  {
    role: "Centinela",
    tagline: "Ancla de sites, lurks letales y especialidad en clutch",
    baseStats: { aim: 75, fd: 72, clutch: 80, entry: 69, util: 76, igl: 70, conf: 74, cons: 77 }
  },
  {
    role: "Flex",
    tagline: "Comodín adaptable capaz de cubrir cualquier composición",
    baseStats: { aim: 75, fd: 74, clutch: 75, entry: 74, util: 76, igl: 71, conf: 73, cons: 75 }
  }
];

export const SCOUTING_ORIGINS: Array<{
  id: ScoutingOriginId;
  title: string;
  subtitle: string;
  bonusText: string;
}> = [
  {
    id: "viral_radiant",
    title: "Clip Viral en Top Radiante",
    subtitle: "Un ace 1v4 en stream frente a pros te puso en boca de toda la escena.",
    bonusText: "+12 Hype inicial · +$1,500 ahorros de stream"
  },
  {
    id: "t2_scrims",
    title: "Pruebas Privadas en Scrims",
    subtitle: "Destacaste en silencio como ringer contra equipos del circuito abierto.",
    bonusText: "+14 Confianza del Coach · +6 Moral inicial"
  },
  {
    id: "igl_vods",
    title: "Grind de VODs con Veterano",
    subtitle: "Estudiaste protocolos competitivos durante semanas antes de inscribirte.",
    bonusText: "+2 Puntos de Atributo (SP) iniciales"
  }
];

/**
 * Equipos formativos independientes, rosters de circuito abierto, Game Changers y Visitors CN
 * (En VCT 2027 las academias oficiales de clubes Partner están prohibidas en Open Qualifiers)
 */
export const OPEN_CIRCUIT_CLUBS: OpenClubSeed[] = [
  // AMERICAS
  {
    name: "M80 Open",
    code: "M80",
    color: "#22C55E",
    logo: "M80.png",
    territory: "AMERICAS",
    subregionId: "na",
    tier: "OPEN",
    trainingQuality: 8.6,
    baseOvr: 80,
    baseImports: 1,
    coachName: "Happy",
    desc: "Proyecto norteamericano ambicioso con estructura semi-pro y foco total en Kickoff."
  },
  {
    name: "Six Karma",
    code: "6K",
    color: "#10B981",
    logo: "SixKarma.png",
    logoCls: "logo-invert",
    territory: "AMERICAS",
    subregionId: "latam",
    tier: "OPEN",
    trainingQuality: 7.8,
    baseOvr: 78,
    baseImports: 0,
    coachName: "OnurJr",
    desc: "Referente del circuito LATAM Norte con gran cantera de duelos mecánicos."
  },
  {
    name: "2Game Esports",
    code: "2G",
    color: "#EAB308",
    logo: "2Game.png",
    territory: "AMERICAS",
    subregionId: "br",
    tier: "OPEN",
    trainingQuality: 8.2,
    baseOvr: 79,
    baseImports: 0,
    coachName: "Faithz0r",
    desc: "Potencia brasileña del circuito abierto buscando repetir la hazaña hacia LAN."
  },
  {
    name: "KRÜ Blaze",
    code: "KRB",
    color: "#EC4899",
    logo: "krublaze.png",
    territory: "AMERICAS",
    subregionId: "latam",
    tier: "GAME_CHANGERS",
    trainingQuality: 8.0,
    baseOvr: 78,
    baseImports: 0,
    coachName: "FR1X",
    desc: "Roster Game Changers autorizado por Riot 2027 para competir en Open Qualifiers generales."
  },
  {
    name: "Shopify Rebellion GC",
    code: "SR",
    color: "#38BDF8",
    logo: "ShopifyRebelionGC.png",
    logoFallback: "ShopifyRebellionGC.png",
    territory: "AMERICAS",
    subregionId: "na",
    tier: "GAME_CHANGERS",
    trainingQuality: 8.5,
    baseOvr: 79,
    baseImports: 1,
    coachName: "effys",
    desc: "Superpotencia Game Changers de NA con infraestructura de nivel Tier 1."
  },
  {
    name: "All Knights",
    code: "AK",
    color: "#F97316",
    logo: "AllKnights.png",
    territory: "AMERICAS",
    subregionId: "latam",
    tier: "OPEN",
    trainingQuality: 7.5,
    baseOvr: 77,
    baseImports: 0,
    coachName: "Leazo",
    desc: "Organización histórica de LATAM Sur con fuerte disciplina en LCQ regional."
  },

  // EMEA
  {
    name: "Apeks Open",
    code: "APK",
    color: "#F97316",
    logo: "Apeks.png",
    territory: "EMEA",
    subregionId: "eu_west",
    tier: "OPEN",
    trainingQuality: 8.5,
    baseOvr: 80,
    baseImports: 1,
    coachName: "DANNY",
    desc: "Escuadra europea estructurada, favorita constante en Qualifier Playoffs EMEA."
  },
  {
    name: "Joblife",
    code: "JL",
    color: "#06B6D4",
    logo: "Joblife.png",
    territory: "EMEA",
    subregionId: "eu_west",
    tier: "OPEN",
    trainingQuality: 7.9,
    baseOvr: 78,
    baseImports: 0,
    coachName: "Tomy",
    desc: "Club de creadores francés con enorme visibilidad mediática y fanbase apasionada."
  },
  {
    name: "Fire Flux Esports",
    code: "FF",
    color: "#EF4444",
    logo: "FireFluxEsports.png",
    territory: "EMEA",
    subregionId: "tr",
    tier: "OPEN",
    trainingQuality: 8.1,
    baseOvr: 79,
    baseImports: 0,
    coachName: "Mavera",
    desc: "Fábrica turca de aimers y clutchers letales en los Open Qualifiers de EMEA."
  },
  {
    name: "Team Falcons MENA",
    code: "FLC",
    color: "#22C55E",
    logo: "TeamFalcons.png",
    territory: "EMEA",
    subregionId: "mena",
    tier: "OPEN",
    trainingQuality: 8.4,
    baseOvr: 79,
    baseImports: 1,
    coachName: "Moh",
    desc: "Proyecto dominante de MENA con respaldo sólido y gran ritmo de scrims."
  },
  {
    name: "G2 Gozen",
    code: "GOZ",
    color: "#E11D48",
    logo: "G2Gozen.png",
    territory: "EMEA",
    subregionId: "eu_west",
    tier: "GAME_CHANGERS",
    trainingQuality: 8.4,
    baseOvr: 79,
    baseImports: 1,
    coachName: "DrewSpark",
    desc: "Roster Game Changers de élite EMEA habilitado para disputar los Open Qualifiers."
  },
  {
    name: "KPI Gaming",
    code: "KPI",
    color: "#A855F7",
    logo: "KPIGaming.png",
    territory: "EMEA",
    subregionId: "cis",
    tier: "OPEN",
    trainingQuality: 7.7,
    baseOvr: 78,
    baseImports: 1,
    coachName: "dimasick",
    desc: "Escuadra táctica hispano-CIS con enfoque metódico en mapas y utilidad."
  },

  // PACIFIC
  {
    name: "Dplus KIA",
    code: "DK",
    color: "#22D3EE",
    logo: "DplusKIA.png",
    territory: "PACIFIC",
    subregionId: "kr",
    tier: "OPEN",
    trainingQuality: 8.8,
    baseOvr: 80,
    baseImports: 0,
    coachName: "peri",
    desc: "Estructura coreana de élite en el circuito abierto, disciplina y VODs diarios."
  },
  {
    name: "RIDDLE ORDER",
    code: "RID",
    color: "#F43F5E",
    logo: "RiddleOrder.png",
    territory: "PACIFIC",
    subregionId: "jp",
    tier: "OPEN",
    trainingQuality: 8.0,
    baseOvr: 78,
    baseImports: 1,
    coachName: "Vorz",
    desc: "Club japonés en ascenso con gran cultura táctica y afición masiva."
  },
  {
    name: "BOOM Esports",
    code: "BME",
    color: "#EAB308",
    logo: "BoomEsports.png",
    territory: "PACIFIC",
    subregionId: "sea",
    tier: "OPEN",
    trainingQuality: 8.2,
    baseOvr: 79,
    baseImports: 0,
    coachName: "6fingers",
    desc: "Clásico del Sudeste Asiático conocido por su agresividad y talento joven."
  },
  {
    name: "Bonkers OCE",
    code: "BNK",
    color: "#38BDF8",
    logo: "BonkersOC.png",
    territory: "PACIFIC",
    subregionId: "oce",
    tier: "OPEN",
    trainingQuality: 7.3,
    baseOvr: 77,
    baseImports: 0,
    coachName: "RiotOCE",
    desc: "Estrella de Oceanía lista para dar la sorpresa en el Pacific LCQ."
  },
  {
    name: "Orangutan",
    code: "OGN",
    color: "#F97316",
    logo: "Orangutan.png",
    territory: "PACIFIC",
    subregionId: "sa",
    tier: "OPEN",
    trainingQuality: 7.4,
    baseOvr: 77,
    baseImports: 1,
    coachName: "Rishi",
    desc: "Escuadra puntera de India / Asia del Sur peleando el cupo subregional."
  },
  {
    name: "Xipto Esports GC",
    code: "XPT",
    color: "#C084FC",
    logo: "XiptoEsports.png",
    territory: "PACIFIC",
    subregionId: "sea",
    tier: "GAME_CHANGERS",
    trainingQuality: 8.0,
    baseOvr: 78,
    baseImports: 0,
    coachName: "XipCoach",
    desc: "Campeonas de Game Changers Pacific compitiendo de tú a tú en Open Qualifiers."
  },

  // CHINA (Híbrido: Visitors + Open)
  {
    name: "Rare Atom",
    code: "RA",
    color: "#A855F7",
    logo: "RareAtom.png",
    territory: "CHINA",
    subregionId: "cn",
    tier: "VISITOR_CN",
    trainingQuality: 8.5,
    baseOvr: 80,
    baseImports: 1,
    coachName: "ViciCN",
    desc: "Equipo Visitor oficial del formato híbrido VCT China (8 Partners + 2 Visitors + 2 Open)."
  },
  {
    name: "Dragon Ranger",
    code: "DRG",
    color: "#22C55E",
    logo: "DragonRangerGaming.png",
    territory: "CHINA",
    subregionId: "cn",
    tier: "VISITOR_CN",
    trainingQuality: 8.3,
    baseOvr: 79,
    baseImports: 1,
    coachName: "LT",
    desc: "Plaza Visitor de VCT China defendiendo su estatus en Kickoff y Cups."
  },
  {
    name: "KeepBest Gaming",
    code: "KBG",
    color: "#F59E0B",
    logo: "KeepBestGaming.png",
    territory: "CHINA",
    subregionId: "cn",
    tier: "OPEN",
    trainingQuality: 7.6,
    baseOvr: 77,
    baseImports: 0,
    coachName: "KBGCoach",
    desc: "Proyecto del circuito abierto chino buscando uno de los 2 cupos Open a Kickoff CN."
  }
];

export const MATCH_FOCUS_MODES: Array<{
  id: LegendMatchFocusId;
  label: string;
  short: string;
  desc: string;
  statNote: string;
  fatigueDelta: number;
}> = [
  {
    id: "standard",
    label: "Juego Estándar",
    short: "Estándar",
    desc: "Juega al ritmo del plan del coach sin sobrecargar energía.",
    statNote: "Sin penalización · Fatiga normal",
    fatigueDelta: 8
  },
  {
    id: "carry",
    label: "Modo Carry / Agresivo",
    short: "Carry",
    desc: "Busca duelos de apertura y protagonismo total para inflar tu ACS y Hype.",
    statNote: "+3 AIM/FD/ENT en partido · +6 fatiga extra · +Hype si ganas",
    fatigueDelta: 14
  },
  {
    id: "support",
    label: "Soporte & Utilidad",
    short: "Soporte",
    desc: "Prioriza tradear, flashes, humos y disciplina macro para el equipo.",
    statNote: "+3 UTI/IGL/CNS en partido · +Confianza del Coach",
    fatigueDelta: 7
  },
  {
    id: "clutch",
    label: "Clutch Frío",
    short: "Clutch",
    desc: "Juega por supervivencia tardía, post-plant y temple en rondas cerradas.",
    statNote: "+4 CLU/CNF en partido · Menos riesgo de tilt",
    fatigueDelta: 9
  }
];

export const LEGEND_TRAININGS: Array<{
  id: LegendTrainingId;
  label: string;
  desc: string;
  focusStats: LegendStatKey[];
  xpBonus: number;
  fatigueDelta: number;
  moraleDelta: number;
  coachTrustDelta: number;
}> = [
  {
    id: "ranked_aim",
    label: "Grind Ranked & AimLab",
    desc: "Sesiones intensas de mecánica pura y duelos en servidor Radiante.",
    focusStats: ["aim", "fd", "entry"],
    xpBonus: 26,
    fatigueDelta: 7,
    moraleDelta: 1,
    coachTrustDelta: 0
  },
  {
    id: "vod_macro",
    label: "VOD Review & Macro",
    desc: "Análisis de demos VCT, utilidad, rotaciones y lectura de tiempos.",
    focusStats: ["util", "igl", "cons"],
    xpBonus: 22,
    fatigueDelta: 3,
    moraleDelta: 0,
    coachTrustDelta: 3
  },
  {
    id: "team_scrims",
    label: "Scrims de Equipo",
    desc: "Bloques largos con tu quinteto; mejora confianza del coach y química.",
    focusStats: ["util", "cons", "conf"],
    xpBonus: 24,
    fatigueDelta: 6,
    moraleDelta: 2,
    coachTrustDelta: 5
  },
  {
    id: "clutch_lab",
    label: "Laboratorio de Clutch",
    desc: "Retakes 1vX, control emocional bajo presión y cierres de ronda.",
    focusStats: ["clutch", "conf", "cons"],
    xpBonus: 23,
    fatigueDelta: 4,
    moraleDelta: 2,
    coachTrustDelta: 1
  },
  {
    id: "mental_rest",
    label: "Descanso & Recuperación",
    desc: "Reduce fuertemente la fatiga acumulada y limpia el desgaste mental.",
    focusStats: ["cons", "conf"],
    xpBonus: 8,
    fatigueDelta: -22,
    moraleDelta: 8,
    coachTrustDelta: 0
  }
];

/**
 * Actividades jugables durante semanas sin torneo (cuando pierdes Play-Ins o quedas fuera de Cup/Masters)
 */
export const RECESS_ACTIVITIES: Array<{
  id: LegendRecessActivityId;
  title: string;
  subtitle: string;
  effectsText: string;
}> = [
  {
    id: "bootcamp",
    title: "Bootcamp Acelerado",
    subtitle: "Aprovecha la pausa competitiva para entrenar a doble ritmo.",
    effectsText: "+2 SP extra · x2 avance en aprendizaje de agente/rol · +10 Fatiga"
  },
  {
    id: "ranked_stream",
    title: "Grind Top Radiante & Stream",
    subtitle: "Reconstruye tu imagen pública y genera ingresos extra mientras miras la LAN.",
    effectsText: "+9 Hype · +$3,200 ingresos de stream · +1 SP · +4 Fatiga"
  },
  {
    id: "transfer_showcase",
    title: "Escaparate de Traspasos / Tryouts",
    subtitle: "Envía VODs y juega scrims abiertos para activar ofertas de emergencia.",
    effectsText: "Genera ofertas urgentes de equipos activos · +4 Reputación"
  },
  {
    id: "mental_reset",
    title: "Reset Mental & Preparación Física",
    subtitle: "Recupera piernas, limpia el golpe de la eliminación y vuelve al 100%.",
    effectsText: "-28 Fatiga · +14 Moral · +4 Confianza del Coach"
  }
];

export interface InvestmentConfig {
  key: LegendInvestmentKey;
  category: "competitive" | "lifestyle" | "legacy";
  title: string;
  subtitle: string;
  costs: [number, number, number];
  levelLabels: [string, string, string];
  effectPerLevel: string;
  immediateBonusText?: string;
}

export const PERSONAL_INVESTMENTS: InvestmentConfig[] = [
  // Staff & Rendimiento Competitivo
  {
    key: "setup",
    category: "competitive",
    title: "Setup & Periféricos Pro",
    subtitle: "Monitor 540Hz, ratón custom y estación competitiva calibrada.",
    costs: [8500, 22000, 48000],
    levelLabels: ["Periféricos Pro", "Monitor 540Hz", "Estación LAN Privada"],
    effectPerLevel: "+12% XP mecánico y +1 consistencia efectiva en partido por nivel"
  },
  {
    key: "privateCoach",
    category: "competitive",
    title: "Coach Privado 1-a-1",
    subtitle: "Analista individual que revisa tus POVs y acelera tu pool de agentes.",
    costs: [12000, 28000, 60000],
    levelLabels: ["Analista VOD", "Coach Posicional", "Staff Personal Élite"],
    effectPerLevel: "+1 SP extra cada 2 series y -1 semana al aprender agentes (desde Nv.2)"
  },
  {
    key: "psychologist",
    category: "competitive",
    title: "Psicólogo Deportivo",
    subtitle: "Control emocional en LAN, temple bajo presión y manejo del estrés tras derrotas.",
    costs: [9000, 24000, 52000],
    levelLabels: ["Sesiones de Foco", "Psicólogo Deportivo", "Rendimiento Mental Élite"],
    effectPerLevel: "Amortigua caídas de moral tras derrotas y -15% desgaste mental por nivel",
    immediateBonusText: "+1 Confianza (CNF) al subir a Nv.3"
  },
  {
    key: "physiotherapist",
    category: "competitive",
    title: "Fisioterapeuta Deportivo",
    subtitle: "Cuidado de muñeca, postura, reflejos y recuperación física entre giras LAN.",
    costs: [10500, 25000, 54000],
    levelLabels: ["Masajista Deportivo", "Fisioterapeuta Pro", "Clínica de Recuperación"],
    effectPerLevel: "-18% fatiga en partidos/entrenamientos, -4 Fatiga pasiva/paso y +1 CNS en partido"
  },
  {
    key: "mediaAdvisor",
    category: "competitive",
    title: "Asesor de Media & Entrevistas",
    subtitle: "Preparación ante cámaras, discurso en entrevistas MVP y gestión de imagen VCT.",
    costs: [9500, 24000, 52000],
    levelLabels: ["Media Trainer", "Asesor PR & Escenario", "Director de Comunicaciones"],
    effectPerLevel: "Consejos en Entrevistas MVP, +35% impacto PR y respuesta Élite desde Nv.2"
  },
  {
    key: "brandAgent",
    category: "competitive",
    title: "Agente de Marca & Redes",
    subtitle: "Representación contractual, sponsors personales y crecimiento de audiencia.",
    costs: [10000, 26000, 55000],
    levelLabels: ["Editor & Clips", "Agente Contractual", "Agencia Global Esports"],
    effectPerLevel: "+$1,800/fase por sponsors, +Hype pasivo y +12% mejores salarios Partner"
  },
  // Patrimonio Personal & Estilo de Vida
  {
    key: "residence",
    category: "lifestyle",
    title: "Vivienda & Casa Propia",
    subtitle: "Estabilidad personal, privacidad para entrenar y respaldo fuera del servidor.",
    costs: [35000, 95000, 220000],
    levelLabels: ["Departamento Moderno", "Casa Propia", "Mansión / Villa Privada"],
    effectPerLevel: "+2 Confianza (CNF) permanente por nivel, +2 Moral/paso y estatus de estrella",
    immediateBonusText: "+2 Confianza (CNF) permanente +8 Moral al comprar cada nivel"
  },
  {
    key: "lifestyle",
    category: "lifestyle",
    title: "Estilo de Vida & Bienestar",
    subtitle: "Movilidad privada, chef nutricional y centro de entrenamiento propio.",
    costs: [18000, 46000, 110000],
    levelLabels: ["Auto Deportivo", "Chef Nutricional Privado", "Gimnasio & Spa Privado"],
    effectPerLevel: "+2 Hype y -2 Fatiga/paso, +1 CNF efectivo en partido y gran salto de imagen",
    immediateBonusText: "+6 Hype +5 Reputación +6 Moral al adquirir cada nivel"
  },
  // Inversiones de Legado & Imperio (Late-Game · $1.2M+)
  {
    key: "ownAcademy",
    category: "legacy",
    title: "Fundar tu Propia Academia VCT",
    subtitle: "Centro de alto rendimiento para formar futuras promesas de tu región con tu nombre.",
    costs: [350000, 750000, 1400000],
    levelLabels: ["Campus Juvenil Regional", "Academia Internacional VCT", "Cantera Élite Mundial"],
    effectPerLevel: "+$14,000/fase por traspasos de promesas, +2 Reputación y +2 Coach Trust por fase",
    immediateBonusText: "+10 Reputación por nivel · +1 IGL y +1 UTI permanentes al alcanzar Nv.3"
  },
  {
    key: "openClubStake",
    category: "legacy",
    title: "Invertir en un Equipo Open Circuit",
    subtitle: "Adquiere participación accionaria en un proyecto independiente del circuito abierto.",
    costs: [450000, 950000, 1800000],
    levelLabels: ["Socio Minoritario Open", "Copropietario del Club", "Dueño Mayoritario de Franquicia"],
    effectPerLevel: "+$22,000/fase en dividendos y reparto de premios, +3 Hype y +2 Moral por fase",
    immediateBonusText: "+12 Hype y +8 Reputación al expandir tu participación en cada nivel"
  },
  {
    key: "peripheralBrand",
    category: "legacy",
    title: "Marca Propia de Periféricos Pro",
    subtitle: "Lanza tu línea oficial de ratones ligeros, mousepads y teclados ópticos de esports.",
    costs: [300000, 700000, 1500000],
    levelLabels: ["Línea Signature Pro", "Estudio de Hardware Esports", "Imperio Global de Periféricos"],
    effectPerLevel: "+$18,000/fase en regalías y +22% ingresos y seguidores en Modo Streamer por nivel",
    immediateBonusText: "+10 Hype por nivel · +1 AIM y +1 CNF permanentes al alcanzar Nv.3"
  }
];

export interface LegendInjuryBlueprint {
  id: string;
  name: string;
  severity: "LEVE" | "MODERADA" | "GRAVE";
  minWeeks: number;
  maxWeeks: number;
  blocksRankedStream: boolean;
  desc: string;
}

export const LEGEND_INJURIES_CATALOG: LegendInjuryBlueprint[] = [
  {
    id: "wrist_tendinitis",
    name: "Tendinitis de Muñeca",
    severity: "MODERADA",
    minWeeks: 2,
    maxWeeks: 3,
    blocksRankedStream: true,
    desc: "Inflamación en el tendón por exceso de flicks y bloques interminables. El fisio prohíbe jugar Ranked en directo, pero puedes hacer Watchparties y Q&A."
  },
  {
    id: "cervical_burnout",
    name: "Sobrecarga Cervical & Burnout",
    severity: "LEVE",
    minWeeks: 1,
    maxWeeks: 2,
    blocksRankedStream: false,
    desc: "Tensión cervical severa por giras LAN sin pausa. Baja competitiva obligatoria; puedes emitir desde casa con carga ligera."
  },
  {
    id: "carpal_tunnel",
    name: "Síndrome del Túnel Carpiano Leve",
    severity: "GRAVE",
    minWeeks: 3,
    maxWeeks: 4,
    blocksRankedStream: true,
    desc: "Hormigueo persistente en la mano del ratón tras reventar tu límite físico. Reposo competitivo total; canal abierto para Watchparties y comunidad."
  },
  {
    id: "finger_strain",
    name: "Distensión Tendinosa de Dedos",
    severity: "LEVE",
    minWeeks: 1,
    maxWeeks: 2,
    blocksRankedStream: true,
    desc: "Sobrecarga aguda en los dedos de disparo tras sesiones extremas. Recuperación rápida lejos de partidos oficiales."
  },
  {
    id: "ocular_migraine",
    name: "Fatiga Visual & Migraña LAN",
    severity: "MODERADA",
    minWeeks: 2,
    maxWeeks: 3,
    blocksRankedStream: false,
    desc: "Desgaste neurológico y ocular por sesiones interminables a 540Hz. Baja competitiva con agenda liviana de directos mientras descansas."
  }
];

export const VCT_2027_PHASES: Array<{
  id: LegendPhaseId;
  short: string;
  label: string;
  tierLabel: string;
  desc: string;
}> = [
  {
    id: "OQ1",
    short: "OQ #1",
    label: "Open Qualifier #1",
    tierLabel: "Circuito Abierto",
    desc: "Primer clasificatorio abierto subregional (pre-temporada)."
  },
  {
    id: "OQ2",
    short: "OQ #2",
    label: "Open Qualifier #2",
    tierLabel: "Circuito Abierto",
    desc: "Segunda oportunidad pre-temporada hacia Qualifier Playoffs."
  },
  {
    id: "QUAL_PLAYOFFS",
    short: "Q-Playoffs",
    label: "Qualifier Playoffs / LCQ",
    tierLabel: "Ascenso a LAN",
    desc: "Llaves finales subregionales por los boletos a Kickoff LAN y pago fijo de $100,000."
  },
  {
    id: "KICKOFF",
    short: "Kickoff",
    label: "VCT Kickoff LAN",
    tierLabel: "Tier 1 Regional",
    desc: "12 equipos en el estudio oficial de la liga. Top 3 a Masters 1 global; el resto cae a Play-Ins."
  },
  {
    id: "MASTERS_1",
    short: "Masters 1",
    label: "VCT Masters 1",
    tierLabel: "Tier 1 Global",
    desc: "Primer gran LAN internacional con sede rotativa anual ($200,000 garantizados para equipos Open)."
  },
  {
    id: "PLAYINS_C1",
    short: "Play-Ins C1",
    label: "Play-Ins · Cup 1",
    tierLabel: "Supervivencia",
    desc: "Partners sin Masters pelean su plaza LAN contra los ganadores del circuito abierto."
  },
  {
    id: "CUP_1",
    short: "Cup 1",
    label: "VCT Cup 1 LAN",
    tierLabel: "Tier 1 Regional",
    desc: "Torneo LAN regional de mitad de año en estudio oficial. Top 3 clasifica a Masters 2."
  },
  {
    id: "MASTERS_2",
    short: "Masters 2",
    label: "VCT Masters 2",
    tierLabel: "Tier 1 Global",
    desc: "Segundo Masters internacional con sede rotativa y puntos decisivos hacia Champions."
  },
  {
    id: "PLAYINS_C2",
    short: "Play-Ins C2",
    label: "Play-Ins · Cup 2",
    tierLabel: "Supervivencia",
    desc: "Última batalla de Play-Ins entre Partners rezagados y retadores Open."
  },
  {
    id: "CUP_2",
    short: "Cup 2",
    label: "VCT Cup 2 LAN",
    tierLabel: "Tier 1 Regional",
    desc: "Torneo final regional: Top 2 + líderes de Championship Points clasifican a Champions."
  },
  {
    id: "CHAMPIONS",
    short: "Champions",
    label: "VALORANT Champions",
    tierLabel: "Mundial VCT",
    desc: "Campeonato Mundial de temporada con sede global rotativa ($400,000 garantizados para equipos Open)."
  },
  {
    id: "OFFSEASON",
    short: "Off-Season",
    label: "Off-Season & Roster Mania",
    tierLabel: "Mercado Global",
    desc: "Balance anual, renovaciones, ofertas de franquicias Partner y rotación de Map Pool."
  }
];

export const LEGEND_DILEMMAS: LegendDilemma[] = [
  {
    id: "stream_delay_oq",
    tag: "STREAMING",
    title: "Stream de Open Qualifier y Regla de Delay",
    body: "Tus seguidores quieren que transmitas tus partidas oficiales en vivo. El reglamento VCT exige mínimo 2 minutos de retraso y concentración total.",
    options: [
      {
        id: "stream_safe",
        label: "Transmitir con delay reglamentario (2+ min)",
        effectHint: "+8 Hype · +$2,200 donaciones · +5 Fatiga",
        hype: 8,
        balance: 2200,
        fatigue: 5
      },
      {
        id: "focus_offline",
        label: "Apagar stream y enfocarte solo en comms",
        effectHint: "+7 Confianza Coach · +4 Moral",
        coachTrust: 7,
        morale: 4
      },
      {
        id: "watchparty_after",
        label: "Prometer VOD review en vivo después de la serie",
        effectHint: "+5 Hype · +3 Reputación · +3 Confianza Coach",
        hype: 5,
        reputation: 3,
        coachTrust: 3
      }
    ]
  },
  {
    id: "sponsor_energy_drink",
    tag: "MARCA PERSONAL",
    title: "Oferta de Patrocinio Personal",
    body: "Una marca de periféricos quiere grabar un comercial corto antes de tu próxima serie oficial. Te quitaría una tarde entera de scrims.",
    options: [
      {
        id: "take_deal",
        label: "Firmar el anuncio y cobrar ahora",
        effectHint: "+$5,500 Patrimonio · +6 Hype · -5 Confianza Coach",
        balance: 5500,
        hype: 6,
        coachTrust: -5,
        fatigue: 4
      },
      {
        id: "decline_deal",
        label: "Rechazar para priorizar entrenamiento",
        effectHint: "+6 Confianza Coach · +1 SP",
        coachTrust: 6,
        sp: 1
      },
      {
        id: "negotiate_weekend",
        label: "Negociar grabación en tu día libre",
        effectHint: "+$3,400 Patrimonio · +3 Reputación · +7 Fatiga",
        balance: 3400,
        reputation: 3,
        fatigue: 7
      }
    ]
  },
  {
    id: "ranked_drama",
    tag: "REDES",
    title: "Polémica por Clip en Ranked",
    body: "Un streamer rival publicó un clip criticando tu estilo de juego en Radiante y tu nombre es tendencia en redes.",
    options: [
      {
        id: "trash_talk",
        label: "Responder con picante y aceptar el reto en LAN",
        effectHint: "+11 Hype · +4 Moral · -3 Confianza Coach",
        hype: 11,
        morale: 4,
        coachTrust: -3
      },
      {
        id: "stay_pro",
        label: "Ignorar el ruido y responder dentro del servidor",
        effectHint: "+6 Confianza Coach · +4 Reputación",
        coachTrust: 6,
        reputation: 4
      },
      {
        id: "funny_meme",
        label: "Bajar la tensión con humor elegante en redes",
        effectHint: "+7 Hype · +5 Reputación · +2 Moral",
        hype: 7,
        reputation: 5,
        morale: 2
      }
    ]
  },
  {
    id: "late_night_vod",
    tag: "DISCIPLINA",
    title: "Maratón de VODs de Madrugada",
    body: "El analista detectó un patrón débil del rival en defensa. Quedarte hasta tarde puliendo setups puede darte ventaja, pero descansarías poco.",
    options: [
      {
        id: "study_hard",
        label: "Estudiar los VODs toda la noche",
        effectHint: "+2 SP · +5 Confianza Coach · +12 Fatiga",
        sp: 2,
        coachTrust: 5,
        fatigue: 12
      },
      {
        id: "sleep_well",
        label: "Dormir 8 horas y llegar fresco de reflejos",
        effectHint: "-12 Fatiga · +5 Moral",
        fatigue: -12,
        morale: 5
      },
      {
        id: "focused_hour",
        label: "Resumen puntual de 45 min y a descansar",
        effectHint: "+1 SP · +3 Confianza Coach · -4 Fatiga",
        sp: 1,
        coachTrust: 3,
        fatigue: -4
      }
    ]
  },
  {
    id: "coach_flex_ask",
    tag: "VESTUARIO",
    title: "El Coach Pide Flexibilidad Táctica",
    body: "El cuerpo técnico quiere probar un cambio de rol en ciertos mapas para potenciar a un compañero. ¿Cómo reaccionas?",
    options: [
      {
        id: "team_first",
        label: "Aceptar por el bien del equipo",
        effectHint: "+10 Confianza Coach · +5 Reputación · -3 Hype",
        coachTrust: 10,
        reputation: 5,
        hype: -3
      },
      {
        id: "demand_carry",
        label: "Defender tu rol estrella en el quinteto",
        effectHint: "+6 Hype · +4 Moral · -6 Confianza Coach",
        hype: 6,
        morale: 4,
        coachTrust: -6
      },
      {
        id: "hybrid_plan",
        label: "Proponer flex solo en mapas defensivos",
        effectHint: "+5 Confianza Coach · +1 SP · +3 Moral",
        coachTrust: 5,
        sp: 1,
        morale: 3
      }
    ]
  },
  {
    id: "charity_showmatch",
    tag: "COMUNIDAD",
    title: "Invitación a Showmatch Benéfico",
    body: "Varios creadores grandes te invitan a un torneo benéfico retransmitido ante 80,000 espectadores la noche previa al cierre de semana.",
    options: [
      {
        id: "play_charity",
        label: "Participar y lucirte para la comunidad",
        effectHint: "+10 Hype · +7 Reputación · +7 Fatiga",
        hype: 10,
        reputation: 7,
        fatigue: 7
      },
      {
        id: "donate_focus",
        label: "Donar $2,500 a la causa y seguir entrenando",
        effectHint: "-$2,500 · +9 Reputación · +5 Confianza Coach · +1 SP",
        balance: -2500,
        reputation: 9,
        coachTrust: 5,
        sp: 1
      },
      {
        id: "decline_quiet",
        label: "Declinar cortésmente por calendario",
        effectHint: "-8 Fatiga · +4 Confianza Coach",
        fatigue: -8,
        coachTrust: 4
      }
    ]
  },
  {
    id: "scrim_leak_incident",
    tag: "PRENSA",
    title: "Filtración de Scrim en Redes",
    body: "Se filtró una captura de un scrim donde tu equipo probaba un setup experimental y perdió 4-13. La prensa pide tu reacción.",
    options: [
      {
        id: "own_it",
        label: "Aceptarlo con calma: 'Los scrims son para probar cosas'",
        effectHint: "+6 Reputación · +5 Confianza Coach · +3 Moral",
        reputation: 6,
        coachTrust: 5,
        morale: 3
      },
      {
        id: "fire_back",
        label: "Criticar públicamente al rival que filtró la captura",
        effectHint: "+10 Hype · -4 Reputación · +2 Moral",
        hype: 10,
        reputation: -4,
        morale: 2
      },
      {
        id: "double_scrim",
        label: "No comentar nada y pedir un bloque extra de práctica",
        effectHint: "+2 SP · +6 Confianza Coach · +9 Fatiga",
        sp: 2,
        coachTrust: 6,
        fatigue: 9
      }
    ]
  },
  {
    id: "teammate_slump",
    tag: "QUÍMICA",
    title: "Compañero en Mala Racha",
    body: "Uno de tus titulares atraviesa un bajón de confianza tras dos mapas duros y duda si ceder espacio en las ejecuciones.",
    options: [
      {
        id: "duo_ranked",
        label: "Hacer dúo de Ranked y repasar combos juntos",
        effectHint: "+8 Moral · +7 Confianza Coach · +6 Fatiga",
        morale: 8,
        coachTrust: 7,
        fatigue: 6
      },
      {
        id: "carry_burden",
        label: "Asumir más duelos de apertura para quitarle presión",
        effectHint: "+6 Hype · +1 SP · +5 Fatiga",
        hype: 6,
        sp: 1,
        fatigue: 5
      },
      {
        id: "coach_handle",
        label: "Dejar que el cuerpo técnico gestione el vestuario",
        effectHint: "-6 Fatiga · +2 Reputación",
        fatigue: -6,
        reputation: 2
      }
    ]
  },
  {
    id: "podcast_invite",
    tag: "MEDIOS",
    title: "Podcast Táctico de Analistas VCT",
    body: "El podcast más escuchado de la escena te invita a hablar 1 hora sobre el meta actual y los favoritos al título.",
    options: [
      {
        id: "bold_takes",
        label: "Ir y soltar predicciones picantes sobre tus rivales",
        effectHint: "+12 Hype · +$2,000 aparición · +3 Fatiga",
        hype: 12,
        balance: 2000,
        fatigue: 3
      },
      {
        id: "deep_analysis",
        label: "Dar una clase táctica elegante sobre el meta",
        effectHint: "+8 Reputación · +5 Confianza Coach · +1 SP",
        reputation: 8,
        coachTrust: 5,
        sp: 1
      },
      {
        id: "skip_podcast",
        label: "Agradecer y usar la tarde para descansar",
        effectHint: "-10 Fatiga · +4 Moral",
        fatigue: -10,
        morale: 4
      }
    ]
  },
  {
    id: "aim_bootcamp_invite",
    tag: "ENTRENAMIENTO",
    title: "Sesión Privada con Leyenda Retirada",
    body: "Un ex campeón internacional ofrece entrenarte 1-a-1 en micro-posicionamiento y lecturas de clutch durante el fin de semana.",
    options: [
      {
        id: "pay_session",
        label: "Pagar la sesión privada ($3,000) y absorber todo",
        effectHint: "-$3,000 · +3 SP · +4 Reputación · +8 Fatiga",
        balance: -3000,
        sp: 3,
        reputation: 4,
        fatigue: 8
      },
      {
        id: "short_talk",
        label: "Pedir solo una charla gratuita de consejos LAN",
        effectHint: "+1 SP · +5 Moral",
        sp: 1,
        morale: 5
      },
      {
        id: "trust_routine",
        label: "Mantener tu rutina actual sin cambios bruscos",
        effectHint: "-6 Fatiga · +4 Confianza Coach",
        fatigue: -6,
        coachTrust: 4
      }
    ]
  }
];

export const LEGEND_ACHIEVEMENTS_CATALOG: Array<{
  id: string;
  title: string;
  desc: string;
}> = [
  {
    id: "first_oq_win",
    title: "Bautismo Abierto",
    desc: "Gana tu primera serie oficial en un Open Qualifier."
  },
  {
    id: "hundred_k_club",
    title: "Club de los $100K",
    desc: "Clasifica con un equipo Open a Kickoff o Cup LAN y cobra el pago fijo."
  },
  {
    id: "partner_contract",
    title: "Contrato Protegido VCT",
    desc: "Firma por una organización Partner oficial de Tier 1."
  },
  {
    id: "playin_survivor",
    title: "Superviviente de Play-Ins",
    desc: "Sobrevive a una serie de Play-Ins y asegura tu plaza en la LAN Cup."
  },
  {
    id: "masters_debut",
    title: "Escenario Global",
    desc: "Debuta en un torneo internacional VCT Masters."
  },
  {
    id: "masters_champ",
    title: "Campeón de Masters",
    desc: "Levanta un trofeo oficial de VCT Masters."
  },
  {
    id: "world_champ",
    title: "Leyenda Mundial",
    desc: "Conquista VALORANT Champions."
  },
  {
    id: "mvp_collector",
    title: "Factor Diferencial",
    desc: "Consigue 5 premios MVP de serie en tu carrera."
  },
  {
    id: "ovr_90_club",
    title: "Élite 90+",
    desc: "Alcanza 90 o más de valoración global (OVR)."
  },
  {
    id: "hush_master",
    title: "Especialista Hush",
    desc: "Domina a Hush al 100% en tu pool personal."
  },
  {
    id: "real_estate_owner",
    title: "Patrimonio Consolidado",
    desc: "Compra tu propia Vivienda / Casa Propia con las ganancias de tu carrera."
  },
  {
    id: "media_darling",
    title: "Voz del Escenario",
    desc: "Completa 3 entrevistas post-partido como MVP de la serie."
  },
  {
    id: "season_mvp_award",
    title: "Jugador del Año VCT",
    desc: "Gana un premio individual en la Gala de Fin de Temporada VCT."
  },
  {
    id: "creator_tier1",
    title: "Estrella de Twitch & LAN",
    desc: "Supera 250k seguidores y firma un contrato paralelo de Creador Tier 1."
  },
  {
    id: "empire_builder",
    title: "Magnate de los Esports",
    desc: "Realiza una inversión de legado (Academia VCT, Club Open o Marca de Periféricos)."
  }
];

export const REGION_OPEN_PAYOUTS = {
  KICKOFF_OR_CUP: 100000,
  MASTERS: 200000,
  CHAMPIONS: 400000
} as const;

export const PARTNER_MIN_SALARY = 50000;

export const TERRITORY_LABELS: Record<Region, string> = {
  AMERICAS: "Americas",
  EMEA: "EMEA",
  PACIFIC: "Pacific",
  CHINA: "China"
};
