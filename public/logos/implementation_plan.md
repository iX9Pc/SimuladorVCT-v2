# Modo Leyenda — Carrera de Jugador VCT 2027

Incorporación de un modo de carrera individual independiente (`/leyenda`) donde creas a tu propio jugador profesional con perfil e identidad estadística según su país/subregión, superas tu salto desde **Ranked (Ascendente 1+ / Radiante)** al circuito abierto y escalas por el ecosistema real del **VCT 2027** hasta conquistar **VCT Cups, Masters y VALORANT Champions**.

---

## Decisiones Confirmadas y Ajustes Integrados

> [!IMPORTANT]
> Este plan integra todas las respuestas previas más los 3 ajustes solicitados: (1) paso narrativo de Ranked y mini-evento de scouting inicial antes de firmar por tu primer equipo, (2) bucle real de caída a **Play-Ins** para equipos Partner que fallen en clasificar a Masters, y (3) economía personal jugable con inversiones reales de carrera para diferenciar la vida en un equipo Open frente a un contrato Partner protegido.

- **Ecosistema Competitivo VCT 2027 y Caída Real de Partners (Confirmado + Pulido)**:
  - **Pre-temporada**: **2 Open Qualifiers (`OQ #1` y `OQ #2`)** → Qualifier Playoffs / LCQ regional → **Kickoff LAN** (8 Partners invitados + 4 Open; formato híbrido 8+2+2 con Visitors en China).
  - **Bucle de Tensión Partner vs. Open**: Los Partners **solo** tienen pase asegurado al Kickoff. Si tu equipo Partner **no clasifica al Top 3 hacia Masters 1 (Seúl)**, **cae directamente a los Play-Ins de Cup 1** contra los ganadores del circuito abierto para pelear su boleto a la Cup 1 LAN; si pierdes esos Play-Ins, **quedas fuera de la Cup LAN** (golpe a moral, confianza del coach, hype y Championship Points). La misma regla aplica entre **Cup 1 → Masters 2 (Valencia) → Play-Ins de Cup 2 → Cup 2 LAN → Champions (Austin)**.
- **Cierre del Camino Desde Ranked + Equipo Inicial (Confirmado + Pulido)**:
  - Al crear tu jugador (mín. **17 años**), se verifica simbólicamente tu elegibilidad oficial (`Ascendente 1+` → rango asignado según perfil, ej. `Radiante #142 · Vanguard Check OK · Elegible OQ`) y vives un breve **Mini-Evento de Scouting en Ranked** (3 enfoques de cómo te hiciste notar en el ladder) antes de elegir tu primer proyecto entre rosters **Open Qualifier / Game Changers** de las 4 regiones (destacando primero los de tu región/subregión y cumpliendo la regla 3/5).
- **Economía Personal Con Impacto Real (Nuevo)**:
  - **Equipos Open / GC**: Sin salario fijo garantizado; vives del reparto equitativo de los pagos fijos por clasificar a LAN (`$100k / 5 = $20k` por Kickoff/Cup, `$200k / 5 = $40k` por Masters, `$400k / 5 = $80k` por Champions + premios de torneo).
  - **Equipos Partner VCT**: Salario mínimo protegido de **$50,000 USD/año** (escalando según OVR/Hype) + bonos por rendimiento + reparto de cápsula digital del club.
  - **Uso real del Patrimonio**: Inviertes tus ganancias en **4 mejoras personales de carrera** (Setup & Periféricos Pro, Coach Privado 1-a-1, Psicólogo Deportivo y Agencia de Marca/Streaming) que impactan directamente en XP, SP, velocidad de aprendizaje de agentes, resistencia a la fatiga, moral y valor de contrato.
- **Control en Partidos y Progresión Híbrida (Confirmado)**:
  - Preparación pre-partido (agente + enfoque táctico) + **Broadcast & Radar 2D** en vivo + **Decisiones Clave del Jugador** en rondas bisagra.
  - Progresión híbrida: **entrenamiento semanal** + **puntos de atributo manuales (SP)** + **aprendizaje de agentes / rol secundario** (incluyendo Hush e IGL).
- **Ruta Dedicada y Aislamiento Total (Confirmado)**:
  - Página independiente `/leyenda` (igual que `/manager`), con persistencia y JSON propios, sin escribir jamás en la Base de Datos principal ni en los pools globales de agentes.

---

## 1. Visión General y Concepto Principal

- **Qué hace**: Simula la trayectoria completa de un jugador profesional de VALORANT en el ecosistema abierto VCT 2027: desde destacar en Ranked y entrar a los 2 Open Qualifiers pre-temporada con un proyecto independiente, hasta sobrevivir a los Play-Ins contra Partners, fichar por una franquicia o hacer historia llegando a Masters y Champions.
- **Perfil de usuario**: Jugadores del simulador que buscan protagonizar su propia carrera individual ("Be a Pro") con estadísticas reales por mapa (Rating 2.0, ACS, K/D, MVPs), toma de decisiones dentro y fuera del servidor, gestión de economía personal y legado histórico.
- **Valor clave**: Captura fielmente el dramatismo del VCT 2027 —donde ningún equipo Partner tiene asegurado su lugar tras el Kickoff y un buen Open Qualifier puede cambiar tu vida económica y deportiva— utilizando el motor de veto, composición y Broadcast 2D existente.

---

## 2. Experiencia de Usuario y Diseño Visual

### Flujos Principales del Usuario

1. **Creación de Jugador, Elegibilidad Ranked y Selección de Proyecto Inicial (`/leyenda` en estado cero)**
   - **Paso 1 — Identidad y ADN Regional**:
     - **Username / Tag**, **País** (agrupado por las 4 regiones y las 13 subregiones exactas), **Edad** (`17` a `22` años, cumpliendo el mínimo global 2027) y **Rol Principal** (`Duelista`, `Iniciador`, `Controlador`, `Centinela`, `Flex`).
     - **Vista previa en vivo de los 8 atributos (`AIM`, `FD`, `CLU`, `ENT`, `UTI`, `IGL`, `CNF`, `CNS`)**: Base del rol + ajuste de edad + modificador exacto de subregión con balance suma-cero (`+4 / +2` vs. `-3 / -3`):
       - *Americas*: Norteamérica (`+4 CNF, +2 AIM / -3 CNS, -3 UTI`), Brasil (`+4 ENT, +2 CLU / -3 IGL, -3 UTI`), LATAM (`+4 FD, +2 ENT / -3 IGL, -3 CNS`).
       - *EMEA*: Europa Occidental / Nórdicos (`+4 IGL, +2 UTI / -3 ENT, -3 AIM`), Turquía (`+4 CLU, +2 CNF / -3 UTI, -3 IGL`), CIS (`+4 UTI, +2 CNS / -3 ENT, -3 CNF`), MENA (`+4 AIM, +2 FD / -3 IGL, -3 CNS`).
       - *Pacific*: Corea (`+4 CNS, +2 UTI / -3 CLU, -3 FD`), Japón (`+4 UTI, +2 IGL / -3 FD, -3 CNF`), Sudeste Asiático (`+4 AIM, +2 ENT / -3 CNS, -3 IGL`), Oceanía (`+4 IGL, +2 AIM / -3 CLU, -3 CNF`), India / Asia del Sur (`+4 CLU, +2 FD / -3 UTI, -3 CNS`).
       - *China*: China (`+4 CNF, +2 CNS / -3 AIM, -3 CLU`).
     - **Tarjeta de Elegibilidad Ranked VCT 2027**: Muestra el rango calculado de tu perfil (ej. `Radiante #142 · Elegible para Open Qualifiers · Vanguard Check OK · Edad 17+`) junto a un **Mini-Evento de Scouting en Ranked** con 3 decisiones iniciales de narrativa:
       - *Clip viral en Top Radiante* → `+12 Hype inicial, +$1,500 ahorros de stream`.
       - *Pruebas privadas en scrims Tier 2* → `+14 Confianza del Coach inicial, +1 Química`.
       - *Grind intensivo de VODs con un IGL veterano* → `+2 Puntos SP iniciales`.
   - **Paso 2 — Elección de Proyecto Inicial del Circuito Abierto**:
     - Selector filtrable por región (`Tu Región` primero, más `AMERICAS`, `EMEA`, `PACIFIC`, `CHINA`) con proyectos formativos independientes, rosters de Open Qualifier y equipos **Game Changers** (aclarando que en 2027 las academias oficiales de Partners están prohibidas). Muestra OVR del quinteto, calidad de entrenamiento, estatus de residencia 3/5 y ruta competitiva.
     - Botón secundario para importar una carrera guardada en JSON.

2. **Consola de Carrera del Jugador (Hub `/leyenda`)**
   - **Cabecera del Jugador**: Tag + bandera + subregión, edad, rol, club actual (`OPEN` / `GAME CHANGERS` / `VISITOR CN` / `PARTNER VCT`), rango/estatus actual, fase de la temporada 2027, KPIs tabulares (`OVR`, `POT`, `Rating`, `SP`, `Patrimonio`, `Hype / Rep`) y acciones (`Guardar / JSON`, `Retirarse`).
   - **5 Pestañas Enfocadas**:
     1. **Mi Semana & Partido**: Próximo encuentro oficial y contexto real de clasificación/eliminación (incluyendo alertas de riesgo cuando un Partner cae a Play-Ins), selector de **Agente Preferido** + **Enfoque Táctico Pre-Partido**, botón primario **"Jugar Partido en Vivo (2D)"** y secundario **"Simular Rápido"**, estado físico/mental (Fatiga, Moral, Confianza del Coach) y dilemas activos de carrera.
     2. **Perfil, Mejoras & Inversiones**:
        - Distribución manual de **Puntos SP** en las 8 estadísticas con progreso hacia `POT`.
        - Selector de **Entrenamiento Semanal** (Ranked/AimLab, VOD Review, Scrims, Práctica de Clutch, Descanso Mental) y **Laboratorio de Agentes & Rol** (aprender agentes, Maestría Hush o rol secundario / IGL).
        - **Inversiones Personales de Carrera (Uso real del Patrimonio)**: 4 mejoras escalables (Nv. 1–3) financiadas con tus ingresos reales:
          - *Setup & Periféricos Pro* (`+XP mecánico y consistencia`).
          - *Coach Privado 1-a-1* (`+SP ganados por partido y -1 semana al aprender agentes`).
          - *Psicólogo Deportivo & Salud* (`-fatiga semanal y protección de moral tras derrotas`).
          - *Agente de Marca & Redes* (`+Hype pasivo, mejores contratos Partner y patrocinios personales`).
        - Indicador de **Estabilidad Económica**: vivir sin colchón en un equipo Open genera presión moral; asegurar el pago de $100k o firmar un contrato Partner estabiliza tu moral y desbloquea mejoras de nivel alto.
     3. **Circuito VCT 2027**: Ruta interactiva de la temporada completa (**OQ #1**, **OQ #2**, **Qualifier Playoffs / LCQ**, **Kickoff LAN**, **Masters 1 Seúl**, **Play-Ins Cup 1**, **Cup 1 LAN**, **Masters 2 Valencia**, **Play-Ins Cup 2**, **Cup 2 LAN**, **Champions Austin**), indicando claramente qué Partners cayeron a Play-Ins, tabla de **Championship Points** (con aviso de continuidad 3/5) y registro de pagos garantizados Open ($100k / $200k / $400k).
     4. **Ofertas & Contratos**: Ofertas reales de clubes Open, Visitor (CN) y **Partner VCT** (salario mínimo protegido $50,000/año + bonos + cápsula vs. reparto de premios en Open, rol prometido `Estrella / Titular / 6to Hombre`), validación visible de **regla 3/5 de residencia**, respeto estricto de **Roster Lock** durante torneos en curso y opción de solicitar **Pruebas (Tryouts)** a franquicias cuando tu OVR/Hype sea suficiente.
     5. **Legado & Noticias**: Estadísticas acumuladas por temporada, vitrina de trofeos (OQ Playoffs, Kickoff, VCT Cup, Masters, Champions, MVPs), logros desbloqueables y feed de noticias / redes enfocado en tu historia.

3. **Transmisión en Vivo y Decisiones Clave del Jugador**
   - Reutiliza `BroadcastViewer` con Radar 2D, tabla de boxscore destacando la fila de tu jugador y modal de victoria al finalizar la serie.
   - Durante 1–2 momentos bisagra por mapa (clutch 1vX, ronda económica, cambio de lado u overtime), la transmisión pausa para abrir el **Panel de Decisión de Jugador** con 3 jugadas vinculadas a tus atributos reales (ej. *Duelo agresivo de apertura [AIM/FD]*, *Controlar información y clutch [CLU/UTI]*, *Llamar fake/rotación [IGL/CNF]*). Tu elección recalcula las rondas restantes desde ese checkpoint y afecta directamente el marcador, tu Rating y la confianza del coach.

### Identidad Visual y Tema

- **Dirección Estética**: Consola táctica Broadcast-Grade coherente con `VCT SIM 2027` y Modo Manager, respetando la distribución 60-30-10 y profundidad plana de una sola elevación (`border-line` de 1px sin tarjetas anidadas).
- **Paleta y Tokens Dual-Theme**: Tokens semánticos existentes (`bg-canvas`, `bg-surface`, `bg-elevated`, `text-ink`, `text-ink-secondary`, `text-ink-muted`, `border-line`, `text-vct` / `bg-vct`, `text-win`, `text-warn`, `text-loss`, `text-cyan-tac`) compatibles al 100% con modo oscuro y modo claro.
- **Tipografía y Datos**: `Barlow Condensed` (`font-display-vct`) para titulares/marcadores, `Plus Jakarta Sans` para lectura general y `JetBrains Mono` (`font-mono tabular-nums`) en todas las cifras, atributos, ratings, K/D, ACS y dinero.
- **Restricciones Anti-Clutter**: Metadatos como texto limpio separado por `·` (sin acumulación de píldoras), controles en una sola línea, sin puntos parpadeantes decorativos ni barras laterales gruesas.

---

## 3. Decisiones Clave de Producto y Compromisos

- **Bucle Real de Play-Ins para Partners**
  - *Enfoque elegido*: Al terminar Kickoff (o Cup 1), si el jugador está en un equipo Partner y no entra al Top 3 hacia Masters, la fase siguiente lo envía obligatoriamente a disputar **Play-Ins** frente a ganadores de Open Qualifiers para poder entrar a Cup 1 (o Cup 2). Si pierde esos Play-Ins, queda eliminado de esa Cup LAN.
  - *Por qué*: Recrea la presión auténtica del VCT 2027 donde el estatus de Partner solo garantiza Kickoff y el resto se defiende en el servidor.
  - *Alternativas descartadas*: Dar pase automático a Partners en todas las Cups (rompería la regla central de 2027).

- **Economía Personal Conectada a Progresión y Moral**
  - *Enfoque elegido*: Separar el modelo financiero de equipos Open (gastos básicos + reparto de bonos fijos $100k/$200k/$400k por clasificar) frente a Partners (salario mínimo protegido $50,000/año + cápsula + premios) y vincular el Patrimonio a 4 inversiones de carrera + un indicador de estabilidad moral.
  - *Por qué*: Hace que firmar por un Partner o clasificar a LAN con un equipo Open se sienta como un cambio de vida tangible que acelera tu crecimiento hacia la élite.
  - *Alternativas descartadas*: Dejar el dinero como un contador pasivo de legado sin impacto mecánico.

- **Aislamiento Total de la Base de Datos Principal**
  - *Enfoque elegido*: Store Zustand propio con clave exclusiva en `localStorage` y guardado JSON independiente; copias profundas de solo lectura desde la base oficial/datapack actual y pools de agentes locales (`_agentPool`) sin tocar `PLAYER_AGENTS` ni `useDbStore`.
  - *Por qué*: Mantiene intactos el Simulador Principal, Torneos, Base de Datos y Modo Manager.

---

## 4. Arquitectura Técnica y Estrategia de Datos *(Referencia Técnica)*

### Diagrama de Arquitectura y Flujo de Datos

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                   NAVEGACIÓN GLOBAL & ENRUTAMIENTO                         │
│   Sidebar ("06 Modo Leyenda") ──▶ Ruta dedicada /leyenda (App Shell)       │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                     MODO LEYENDA (PÁGINA INDEPENDIENTE)                    │
│                                                                            │
│  ┌──────────────────────────────┐     ┌──────────────────────────────────┐ │
│  │ Estado Cero: Creador         │     │ Estado Activo: Hub de Carrera    │ │
│  │ • Tag, País (13 subreg.),    │────▶│ • Mi Semana & Partido            │ │
│  │   Edad (17-22), Rol          │     │ • Perfil, SP, Agentes e          │ │
│  │ • Preview Stats (+6 / -6)    │     │   Inversiones Personales         │ │
│  │ • Elegibilidad Ranked +      │     │ • Circuito VCT 2027 (OQ→Play-Ins │ │
│  │   Evento Scouting Inicial    │     │   →Kickoff/Cups→Masters/Champs)  │ │
│  │ • Selector Proyecto Abierto  │     │ • Ofertas, Contratos y Tryouts   │ │
│  └──────────────────────────────┘     │ • Legado, Trofeos y Noticias     │ │
│                                       └──────────────────┬───────────────┘ │
│                                                          │                 │
│                                                          ▼                 │
│                              ┌───────────────────────────────────────────┐ │
│                              │   Visor de Partido en Vivo (Broadcast)    │ │
│                              │   • BroadcastViewer + Radar 2D            │ │
│                              │   • Panel de Decisiones Clave del Jugador │ │
│                              └───────────────────────────┬───────────────┘ │
└──────────────────────────────────────────────────────────┼─────────────────┘
                                                           │
                                                           ▼
┌────────────────────────────────────────────────────────────────────────────┐
│             CAPA DE ESTADO AISLADA & MOTOR DE SIMULACIÓN                   │
│                                                                            │
│  ┌────────────────────────────────────┐   ┌──────────────────────────────┐ │
│  │ Store de Carrera Leyenda           │   │ Motor Core VCT (Reutilizado) │ │
│  │ • Persistencia localStorage propia │◀─▶│ • runCoachVeto / simMatch    │ │
│  │ • Exportar / Importar JSON         │   │ • resimulateMapFromCheckpoint│ │
│  │ • Lectura SOLO CLONADA de DB       │   │ • _agentPool aislado        │ │
│  │   (cero escrituras a DB global)    │   │                              │ │
│  └────────────────────────────────────┘   └──────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────┘
```

### Modelo de Datos y Estado

- **Perfil del Jugador Leyenda**: Identidad (`username`, `countryCode`, `countryName`, `flag`, `territory`, `subregionId`, `age`, `role`, `secondaryRole`, `initialRankLabel`, `scoutingOrigin`), 8 atributos + deltas, `pot`, `skillPoints`, `xp`, `fatigue`, `morale`, `coachTrust`, `hype`, `reputation`, `balance` (patrimonio líquido), `careerEarnings` (total histórico), `annualSalary`, `contractType` (`OPEN_SPLIT` | `VISITOR` | `PARTNER_PROTECTED`), `rosterRole` (`STAR` | `STARTER` | `SIXTH_MAN`), `investments` (`setup`, `privateCoach`, `psychologist`, `brandAgent` niveles `0–3`), `_agentPool`, `learnedAgents`, `hushProgress` y tarea activa de aprendizaje.
- **Estado del Mundo VCT 2027**: Temporada (`2027+`), fase oficial (`OQ1`, `OQ2`, `QUAL_PLAYOFFS`, `KICKOFF`, `MASTERS_1`, `PLAYINS_C1`, `CUP_1`, `MASTERS_2`, `PLAYINS_C2`, `CUP_2`, `CHAMPIONS`, `OFFSEASON`), indicador explícito de estatus del club (`PARTNER` | `OPEN` | `GAME_CHANGERS` | `VISITOR_CN`) y si el Partner cayó a Play-Ins, pool de 7 mapas propio, plantilla actual (4 compañeros + jugador + coach), tabla de **Championship Points** (continuidad 3/5), estado de **Roster Lock**, ofertas activas, historial de temporadas, trofeos, logros y feed de noticias.

### Mapeo de Componentes Interactivos y Transiciones de Estado

- **Creador + Elegibilidad Ranked**: Validar username (2–16 caracteres), recalcular en tiempo real los 8 atributos y el OVR al cambiar país/subregión, edad o rol; generar badge de elegibilidad Ranked (`Ascendente 1+` / `Radiante`) y aplicar el bono del mini-evento de scouting elegido; filtrar equipos iniciales destacando región/residencia 3/5; iniciar carrera o importar JSON con validación.
- **Ciclo de Temporada y Caída de Partners**: Cada avance de fase ejecuta el partido del usuario (en vivo 2D o rápido) y resuelve las llaves del circuito; si un Partner no alcanza Top 3 en Kickoff o Cup 1, el estado transiciona automáticamente a `PLAYINS_C1` / `PLAYINS_C2` frente a clasificados Open; perder los Play-Ins omite la LAN Cup correspondiente y aplica penalización de moral/hype antes de abrir la siguiente ventana.
- **Economía Personal e Inversiones**: Pagar mantenimiento básico y acreditar salarios semanales (Partners) o repartos de pagos fijos ($100k/$200k/$400k entre 5 en Open) y premios; comprar mejoras en la pestaña de Perfil descuenta el costo del Patrimonio y aplica de inmediato sus bonos pasivos en entrenamiento, SP, recuperación y ofertas.
- **Partido en Vivo y Decisiones Clave**: Pausa el Broadcast 2D en 1–2 rondas bisagra para elegir una jugada; llama a `resimulateMapFromCheckpoint` aplicando el resultado de la decisión y continúa la reproducción hasta el modal de victoria y el resumen post-partido (Rating 2.0, ACS, K/D, SP, dinero ganado y nuevas ofertas).
