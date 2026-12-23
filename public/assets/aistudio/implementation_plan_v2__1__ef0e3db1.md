# Plan Completo · Jugadores Reales en Modo Leyenda + Joyas de Academia y Adaptación Individual

Este plan detalla la arquitectura funcional, las fórmulas exactas de balance, los flujos de interfaz, los casos borde y la verificación para dos sistemas nuevos:
1. **Modo Leyenda — Selector Dual**: elegir entre crear tu propia carrera desde cero o asumir el control de cualquier profesional real de los 31 clubes VCT o de los 18 Agentes Libres reales de 2027.
2. **Modo Manager — Joyas de Academia con Adaptación Individual Variable y Choque de Novatos**: mantener la emoción de descubrir joyas generacionales (`POT 90–97`), pero introduciendo tiempos de adaptación individuales ocultos al inicio, efecto mentoría de veteranos y penalización progresiva cuando se alinean demasiados novatos/jugadores sin adaptar a la vez.

## Cambios de esta revisión

Las decisiones confirmadas no cambian. Los valores nuevos son puntos de partida a calibrar con la simulación de la Parte 4; no se han probado contra el código.

- El choque grupal pasa de escalones con umbrales cruzados (85 / 90 / 10 partidos) a un solo índice continuo.
- La mentoría tiene una única definición y los bonos de velocidad tienen tope.
- Fichar 3 veteranos de la misma región ya no se trata como alinear 3 novatos.
- Se cierran huecos de recarga de partida, refichaje, rivales IA, compañeros y tope de `POT`.
- La verificación tiene criterios numéricos de aprobado.

## Decisiones Confirmadas

> [!IMPORTANT] Todas las decisiones abajo fueron confirmadas por ti y gobiernan el diseño completo de esta implementación.

- **Jugadores elegibles en Modo Leyenda**: Todos los jugadores reales de los 31 clubes VCT Partner (165 jugadores) + los 18 Agentes Libres reales de 2027, arrancando en su club actual o como Agente Libre con ofertas iniciales inmediatas.
- **Fidelidad de stats y progresión en Modo Leyenda**: El profesional real conserva su edad real/estimada, sus 8 atributos reales, su rol principal/secundario, su pool de agentes característicos y su estatus salarial/contractual, progresando con entrenamientos y SP hasta su potencial real (`POT`).
- **Modelo de adaptación en Modo Manager**: Curva de adaptación individual variable por cada jugador nuevo + choque grupal por exceso de novatos o jugadores sin adaptar en el quinteto titular.
- **Visibilidad de adaptabilidad en Modo Manager**: Oculta al inicio («Sin evaluar»); se descubre mediante el Informe Individual ($5,000) / Ojeo Profundo o de forma orgánica tras varios partidos oficiales en el primer equipo.

---

## Parte 1 · Modo Leyenda con Jugadores Reales (VCT + Agentes Libres)

### 1.1 Selector Dual en Pantalla de Inicio de Carrera
La pantalla de inicio de Modo Leyenda incorpora un selector segmentado en la cabecera para alternar sin pérdida de estado entre:
1. **Crear Mi Propia Carrera** *(flujo actual intacto de 2 pasos: Identidad/Ranked → Proyecto del Circuito Abierto)*.
2. **Empezar con un Jugador Real** *(explorador interactivo de los 183 profesionales reales: 165 en clubes VCT + 18 Agentes Libres)*.

#### Explorador de Profesionales Reales (Layout 12 columnas)
- **Columna Izquierda (7 cols · Catálogo filtrable)**:
  - Buscador instantáneo por tag o nombre de club.
  - Filtros interactivos de una sola línea:
    - **Origen / Región**: `Todos (183)`, `Americas`, `EMEA`, `Pacific`, `China`, `Agentes Libres (18)`.
    - **Rol**: `Todos`, `Duelista`, `Iniciador`, `Controlador`, `Centinela`, `Flex`.
    - **Ordenar por**: `OVR ↓`, `POT ↓`, `Edad ↑`, `A–Z`.
  - Lista compacta de alta densidad (`40–44px` por fila) mostrando logo del club (o distintivo sobrio *Agente Libre*), tag del jugador, club y rol como texto limpio separado por `·`, edad, `OVR` y `POT` en `font-mono tabular-nums`.
  - Estado vacío claro con botón `Limpiar filtros` cuando ninguna combinación coincide.
- **Columna Derecha (5 cols · Ficha Técnica y Confirmación)**:
  - Cabecera con tag del jugador, rol completo (incluyendo rol secundario / IGL si aplica), club actual (o estado *Agente Libre*), territorio VCT, edad, `OVR` y `POT`.
  - Tabla limpia de los **8 atributos reales** (`AIM`, `FD`, `CLU`, `ENT`, `UTI`, `IGL`, `CON`, `CNS`) con barras proporcionales.
  - Pool real de agentes de confort con sus iconos oficiales.
  - **Resumen de punto de partida**:
    - Si tiene club VCT Partner: muestra los **compañeros reales** (quinteto y 6º hombre, si lo hay), el Head Coach real, el rol inicial (`Estrella`, `Titular` o `6º Hombre` si `sub === 1`), salario estimado Partner, duración de contrato (1–2 temporadas) y fase de debut (**VCT Kickoff LAN**).
    - Si es Agente Libre real: muestra que iniciará como **Agente Libre** con una ronda inmediata de **3 a 5 ofertas reales de clubes VCT / proyectos competitivos** para elegir equipo antes de disputar su primer partido oficial.
  - Botón primario único: **`Comenzar Carrera con [Tag]`**.

### 1.2 Reglas Exactas de Inicialización del Jugador Real

| Aspecto | Jugador Real en Club Partner VCT | Jugador Real Agente Libre |
| :--- | :--- | :--- |
| **Atributos iniciales** | Sus 8 atributos exactos de la base de datos 2027 (`aim..cons`) y su `pot` real. | Sus 8 atributos exactos de la lista real de Agentes Libres 2027 y su `pot` real. |
| **Rol y Agentes** | Rol principal + secundario/IGL parseado de su cadena real (ej. `Duelista/Flex`, `Flex/IGL`) + su pool de agentes reales. | Idem: rol real completo + sus agentes reales configurados. |
| **Edad y Territorio** | Edad real mapeada (con estimación coherente según perfil y `pot - ovr` si no consta edad exacta) y territorio del club/país correspondiente. | Edad exacta ya presente en su ficha real (ej. Less 21, Leo 22, Derke 23, Demon1 24, Reduxx 19, saadhak 29) y país/territorio real asociado. |
| **Potencial visible** | Jugadores establecidos ($\ge 21$ años o `OVR >= 86`): `POT` revelado desde el día 1. Jóvenes reales ($< 21$ años y `OVR < 86`): rango afinado que se confirma rápido. | Igual que Partner: estrellas consagradas muestran su techo real; jóvenes promesas como Reduxx (19a) conservan progresión hasta su techo 94. |
| **Reputación y Hype** | Escalados a su OVR real (`Rep 58–94`, `Hype 48–92`), balance personal realista según trayectoria (`$25k–$160k`), `coachTrust` inicial 78 (titular) o 64 (6º hombre). | Escalados a su OVR real (`Rep 62–92`, `Hype 55–88`), balance inicial realista (`$35k–$140k`). |
| **Plantilla y Contrato** | Entra en su club Partner con todos sus compañeros reales restantes (4, o 5 si el club tiene 6º hombre; excluyéndose a sí mismo), DT real, contrato Partner (`1` o `2` temporadas según edad/estatus) y salario acorde a OVR (`$60k–$240k/año`). | Arranca con `isFreeAgent: true`, fase inicial `OFFSEASON_SIGNING` / pre-Kickoff (sin perder partidos mientras decide) y **3–5 ofertas iniciales listas** en la pestaña Ofertas (priorizando Partners de su región y contendientes si `OVR >= 85`). |
| **Calendario de debut** | Arranca directamente en **VCT Kickoff LAN** de su región (fases `OQ1`, `OQ2` y `QUAL_PLAYOFFS` marcadas como `SKIPPED` por cupo Partner directo). | Al aceptar una oferta Partner o Visitor CN entra directo a **VCT Kickoff LAN**; si eligiera un proyecto Open entra a **Open Qualifier #1**. |

### 1.3 Integridad Anti-Clones y Compatibilidad Total
- Se guarda un identificador de origen en el estado de carrera (`originMode: "custom" | "real_pro"`, `realPlayerOriginClub?: string`).
- **Cero clones en el mundo**: cada profesional tiene un `playerId` estable en la base de datos y el filtro usa ese ID, no el tag (evita fallos por mayúsculas, renombres o tags repetidos). Se aplica a rosters rivales, mercado de Agentes Libres, ofertas y traspasos, desde una única función. La plaza vacía en tu club de origen la ocupa un suplente o canterano.
- **Jugador desplazado**: al entrar en un club con quinteto completo, el titular de tu mismo rol pasa a 6º hombre o sale al mercado. Nunca quedan dos titulares en la misma plaza.
- **Datos deterministas**: las edades estimadas se calculan una vez y se guardan en la base de datos, para que no varíen entre partidas.
- **Progresión SP realista**: Un jugador real con `OVR 88 / POT 94` sigue ganando XP y SP tras cada partido y entrenamiento para pulir sus atributos con el mismo tope individual que el resto del Modo Leyenda, `min(99, pot + 2)`, y cuando supera los 28–30 años respeta las curvas de veteranía existentes.
- **Compatibilidad con todo el ecosistema Leyenda**: Libro de Récords VCT (si eliges a `aspas`, `Asuna`, `marteen`, `Cryocells` o `PatMen`, el sistema reconoce desde el minuto 1 que ya posees tus récords históricos vigentes con insignia dorada en tu perfil), InstaVal, Streaming, Relaciones sociales con compañeros reales, Contratos y Gala Anual.

---

## Parte 2 · Modo Manager: Joyas de Academia, Adaptación Individual y Choque de Novatos

### 2.1 Por Qué Hoy Se Puede «Romper» el Juego con Academia (Diagnóstico Actual)
Al auditar el motor actual de Modo Manager detectamos tres huecos que permiten fichar 4–5 jóvenes y ganar rápido:
1. Promover jugadores desde Academia (`hireAcademy`) **no aplica ninguna penalización de química ni de adaptación** al club.
2. El único freno existente (`adaptationWeeks`) es un contador global plano de 2 semanas (máximo 4) con impacto mínimo (`-1.8%`), idéntico para un veterano de la misma región que para un chico de 16 años recién salido de Ranked.
3. En la progresión semanal (`grantPlayerProgression`), un jugador juvenil de 17–18 años con `POT 95` acumula multiplicadores apilados (`ageMult 1.65 × gapMult 2.6 × academyMatchMult 2.4 = ~10.3× XP`), disparando su OVR demasiado rápido en el primer split.

### 2.2 Preservación y Refuerzo de las Auténticas «Joyas» de Cantera
- **No se rebajan los techos de potencial**: Se mantienen y aseguran las joyas reales en Academia (`POT 90–93` y superjoyas generacionales `POT 94–97`) escaladas por la calidad de cantera del club y el nivel de **Instalaciones de Cantera** (`academyLab` Nv. 1–5), además de las joyas de la Red de Ojeo y el Rookie Draft.
- El sistema de **incertidumbre de potencial (`potEstMin–potEstMax?`)**, sleepers (15%) y busts (15%) sigue intacto y se integra con la nueva evaluación de adaptación.

### 2.3 Sistema de Adaptación Individual Variable (4 Perfiles Ocultos)
Cada jugador recibe su **perfil de adaptabilidad al generarse** (no al ficharlo) y se guarda con él. Así el informe previo dice la verdad y recargar la partida no permite repetir la tirada. En partidas antiguas, los prospectos sin perfil lo obtienen a partir de una semilla fija (`saveId + playerId`).

Al entrar al club —vía **Academia**, **Red de Ojeo**, **Rookie Draft**, **Agente Libre** o **Traspaso**— recibe además su `adaptationPct` (`0..100`). La adaptación se guarda por pareja jugador–club: mandarlo a la academia y volver a subirlo, o liberarlo y refichar, no la reinicia ni la mejora.

#### Tabla 1 · Perfiles Individuales de Adaptabilidad (Ocultos al Inicio)

| Perfil | Probabilidad | Etiqueta (al revelarse) | Multiplicador de Tiempo | Lectura Deportiva |
| :--- | :---: | :--- | :---: | :--- |
| `prodigy` | 15% | **Adaptación Rápida** | `0.60×` | Prodigio precoz; lee rápido el ritmo Tier 1. |
| `normal` | 45% | **Adaptación Estándar** | `1.00×` | Curva natural de integración al sistema. |
| `slow` | 28% | **Adaptación Lenta** | `1.45×` | Necesita minutos, paciencia y mentoría para asentarse. |
| `project` | 12% | **Proyecto Largo** | `1.95×` | Gran talento en bruto pero salto mental/táctico muy exigente. |

#### Tabla 2 · Semanas Base Según Origen del Fichaje (Antes del Multiplicador Individual)

| Origen del Jugador | `adaptationPct` Inicial | Semanas Base | Rango Real Resultante (Rápida → Proyecto Largo) |
| :--- | :---: | :---: | :--- |
| **Academia / Rookie Draft** *(salto Tier 2 → Tier 1)* | `15%` | `10 sem` | **6 sem** *(prodigio)* · **10 sem** *(estándar)* · **14–15 sem** *(lenta)* · **19–20 sem** *(proyecto)* |
| **Prospecto Red de Ojeo** *(Tier 2 externo)* | `18%` | `9 sem` | **5–6 sem** · **9 sem** · **13 sem** · **17–18 sem** |
| **Traspaso Pro VCT (otra región / import)** | `38%` | `7 sem` | **4 sem** · **7 sem** · **10 sem** · **13–14 sem** |
| **Agente Libre Pro VCT** *(sin ritmo reciente)* | `48%` | `5.5 sem` | **3–4 sem** · **5–6 sem** · **8 sem** · **11 sem** |
| **Traspaso Pro VCT (misma región)** | `58%` | `4.5 sem` | **2–3 sem** · **4–5 sem** · **6–7 sem** · **9 sem** |

> [!NOTE] Los jugadores que ya forman parte de tu plantilla al iniciar carrera o al cargar una partida guardada anterior arrancan al **100% de adaptación** (sin penalización retroactiva).

#### Cómo Avanza la Adaptación Cada Semana
`semanasObjetivo = semanasBase × multiplicadorPerfil`

`deltaPct = ((100 − inicio) / semanasObjetivo) × factorRol × factorContexto`

- **`factorRol`**: titular con partido oficial `1.00` · titular en BYE `0.75` · pretemporada `0.50` · suplente `0.38` · lesionado `0.15`.
- **`factorContexto`** = `1 + suma de bonos y frenos`, limitado a `0.60–1.50`. Se suman, no se multiplican:
  - **Mentoría**: `+0.30` si comparte quinteto con 3 titulares de 21+ años y adaptación `≥ 90%` (bastan 2 si uno de ellos tiene `igl >= 82`).
  - **Entrenar `Comms & Química`**: `+0.35` esa semana.
  - **Head Coach** (`dev`, `disc`): de `−0.10` a `+0.20`.
  - **Moral**: `≥ 80` suma `+0.10`; `≤ 45` resta `−0.20`.
  - **Freno de grupo**: `−0.12 × max(0, D − 1)` (ver `D` en 2.5 B).

Con estos topes, la adaptación más rápida posible desde Academia es de 4 semanas (6 / 1.50). Multiplicando todos los bonos habría bajado a menos de 3.

### 2.4 Visibilidad Oculta y Descubrimiento (Confirmado)
- **Antes de fichar/promover** (en Academia, Red de Ojeo, Rookie Draft y Mercado): el campo de adaptación aparece como **`Sin evaluar`**.
- **Formas de revelarlo**:
  1. **Informe Individual de Academia ($5,000)** o **Informe Profundo de Red de Ojeo**: además de afinar el rango de potencial (`potEstMin–potEstMax?`), revela la etiqueta de adaptación (*Adaptación Rápida*, *Estándar*, *Lenta* o *Proyecto Largo*) y un aviso orientativo de semanas estimadas.
  2. **Descubrimiento orgánico en competición**: al fichar sin informe previo, la velocidad real se revela automáticamente tras **3 partidos oficiales disputados** (o **4 semanas** entrenando en el primer equipo), enviando un reporte conciso del cuerpo técnico al buzón del club.

### 2.5 Impacto Real en Partidos, Progresión y Choque de Novatos

#### A. Penalización Individual de Rendimiento en Partido
Mientras un titular tiene `adaptationPct < 100`:
$$\text{penIndividual} = -\,\left(1 - \frac{\text{adaptationPct}}{100}\right) \times \text{pesoOrigen}$$
- `pesoOrigen`: **`0.068`** para Academia / Rookie Draft / Ojeo Tier 2 (hasta `-5.8%` en su debut con 15% de adaptación, disipándose suavemente hacia `0%`) y **`0.042`** para profesionales VCT recién fichados.
- En el motor de simulación (`_mgrMod`), se combina con moral y fatiga ampliando el rango inferior de `_mgrMod` de `-0.085` a `-0.145` para que un debutante totalmente verde realmente se note vulnerable en los duelos clave hasta que agarra ritmo.

#### B. Choque de Experiencia (Anti-Rush)
Antes de cada serie se calcula el **déficit de experiencia** de los 5 titulares:

`D = Σ (1 − adaptationPct/100) × w`

con `w = 1` para Academia / Draft / Tier 2 y `w = 0.5` para profesionales VCT fichados.

`penColectiva = −2.0% × max(0, D − 1)`, aplicada a los 5 titulares.

| Quinteto en su debut | `D` | Colectiva | Estado |
| :--- | :---: | :---: | :--- |
| 1 joya de academia + 4 adaptados | 0.85 | 0% | Arropado |
| 2 joyas | 1.70 | −1.4% | En transición |
| 3 joyas | 2.55 | −3.1% | Choque de Experiencia |
| 4 joyas | 3.40 | −4.8% | Choque de Experiencia |
| 5 joyas | 4.25 | −6.5% | Choque de Experiencia |
| 3 veteranos fichados de la misma región | 0.63 | 0% | Arropado |
| 5 imports VCT | 1.55 | −1.1% | En transición |

Estados: `D ≤ 1` Arropado (0%) o Consolidado (`D = 0`) · `1 < D ≤ 2` En transición · `D > 2` Choque.

El peor caso suma `−5.8%` individual y `−6.5%` colectivo, `−12.3%`. Cabe dentro del suelo de `−14.5%` y deja margen para que moral y fatiga sigan contando. Con la tabla anterior sumaba `−17.3%`, quedaba recortado y 4 o 5 novatos podían rendir igual.

**Rivales IA**: se les aplica la misma regla cuando promueven o fichan. Si no, el jugador sería el único penalizado.

#### C. Curva de Crecimiento Realista para Joyas Juveniles
En `grantPlayerProgression`:
- Se introduce un factor de madurez de adaptación para juveniles:
  $$\text{adaptGrowthFactor} = 0.42 + 0.58 \times \left(\frac{\text{adaptationPct}}{100}\right)$$
- Y se equilibra `academyMatchMult` de `2.4` a `1.75` (combinado con el freno inicial mientras está sin adaptar): una joya de `OVR 75 / POT 95` ya no sube a `OVR 89` en su primer Split, sino que debería **empezar ganando experiencia lentamente mientras se adapta**, despega con fuerza en su segunda mitad de temporada / Temporada 2 una vez adaptado al 100%, y alcanza su plenitud `92–96` entre la Temporada 2 y 3.

Referencia del multiplicador para un juvenil con los factores de 2.1: hoy `~10.3×`; con el plan, `~3.8×` al `15%` y `~7.5×` al `100%`. Los perfiles lentos se frenan dos veces (rendimiento y XP), así que la simulación debe confirmar que un *Proyecto Largo* sigue mereciendo la pena.

### 2.6 Superficies UI en Modo Manager
1. **Pestaña Academia y Red de Ojeo**:
   - Cada tarjeta/fila de prospecto muestra el potencial incierto (`84–95?`) y el texto de adaptación (`Adaptación: Sin evaluar` hasta pagar Informe Individual de $5,000, momento en el que muestra `Adaptación Rápida / Estándar / Lenta / Proyecto Largo`).
2. **Pestaña Plantilla**:
   - Nueva columna/indicador compacto de **Adaptación** en `font-mono tabular-nums`:
     - Jugador al 100%: texto discreto `100%` (sin ruido visual).
     - En adaptación: porcentaje real (`34%`), barra fina de progreso y etiqueta revelada (o `Sin evaluar` si aún no cumple 3 partidos/4 semanas), con tooltip detallando semanas estimadas y si recibe **Bono de Mentoría** o **Freno por exceso de novatos**.
   - Banner sobrio de 1px en la cabecera de Plantilla cuando **`D > 2`**, indicando el estado *Choque de Experiencia* y la penalización activa.
3. **Hub (Resumen de Semana) y Previa del Partido**:
   - El resumen de química del equipo integra tanto la cohesión general como el estado de adaptación del quinteto titular (mostrando de forma clara *Arropado (Mentoría)*, *En transición* o *Choque de Experiencia* cuando aplique).
4. **Buzón del Club**:
   - Notificaciones limpias cuando: (a) se descubre orgánicamente el ritmo de adaptación de un fichaje, y (b) un jugador completa el **100% de adaptación Tier 1**.

---

## Parte 3 · Arquitectura y Flujo de Datos

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                  MODO LEYENDA · CREACIÓN DE CARRERA                        │
├─────────────────────────────────────┬──────────────────────────────────────┤
│  Tab A: Crear Mi Propia Carrera     │  Tab B: Empezar con Jugador Real     │
│  (Identidad -> Club Circuito Open)  │  • 165 Pros VCT (31 Clubes Partner)  │
│                                     │  • 18 Agentes Libres Reales 2027     │
│                                     │  • Buscador + Región + Rol + Orden   │
└─────────────────┬───────────────────┴──────────────────┬───────────────────┘
                  ▼                                      ▼
    Motor de Inicio de Leyenda (startCareer / startRealPlayerCareer)
    • Partner Real -> Plantilla real sin clon + Contrato + VCT Kickoff
    • Agente Libre -> isFreeAgent + 3–5 ofertas reales inmediatas
    • Anti-clones  -> Filtra el tag del usuario en cualquier club rival
```

```text
┌────────────────────────────────────────────────────────────────────────────┐
│           MODO MANAGER · ADAPTACIÓN INDIVIDUAL & CHOQUE NOVATOS            │
├────────────────────────────────────────────────────────────────────────────┤
│  Alta al Club (Academia / Ojeo / Draft / Agente Libre / Traspaso)          │
│       │                                                                    │
│       ▼                                                                    │
│  Perfil Individual (adaptationPct, adaptationSpeed, adaptationRevealed)    │
│       │                                                                    │
│       ├──> Pre-fichaje: "Sin evaluar" -> Informe ($5k) revela perfil       │
│       ├──> Avance Semanal:                                                 │
│       │     • Suma progreso según titularidad + Coach + Comms + Mentoría   │
│       │     • Revela perfil tras 3 partidos oficiales o 4 semanas          │
│       │     • Modula velocidad de crecimiento XP mientras adaptation <100% │
│       └──> Simulador de Series:                                            │
│             • Penalización individual por jugador < 100%                   │
│             • Evaluador de Quinteto (D ≤ 1 / 1 < D ≤ 2 / D > 2)        │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## Parte 4 · Plan de Verificación y Pruebas

Antes de dar por terminada la implementación ejecutaremos:
1. **Validación de datos y compilación estricta**: verificación de integridad de plantillas, motor de liga, compilación de producción y comprobación estricta de tipos (`tsc --noEmit`).
2. **Simulación de balance** con semillas fijas y **1.000 temporadas por estrategia**, cada carrera de 3 temporadas, mismo club y presupuesto. Con 50, una tasa de título cercana al 20% tiene un margen de unos ±11 puntos; con 1.000, de unos ±2.5.
   - *A*: 5 veteranos. *B*: 3–4 veteranos + 1–2 joyas `POT 93+`. *C*: 5 joyas `POT 93–97`.
   - Criterios propuestos, sobre la tasa de títulos relativa a *A*:

     | Estrategia | Temporada 1 | Temporada 3 |
     | :--- | :---: | :---: |
     | B | ≥ 0.8 × A | ≥ 1.0 × A |
     | C | ≤ 0.35 × A | ≥ 0.75 × A |

   - Repetir *C* alternando suplentes y entrenando Comms cada semana, para buscar atajos.
   - Comprobar que las semanas medianas por perfil se parecen a la Tabla 2 en condiciones neutras (±1).
3. **Pruebas unitarias de Modo Leyenda con Jugadores Reales**:
   - Iniciar carrera con un jugador VCT Partner (ej. `aspas`, `OXY`, `marteen`): comprobar 0 clones en plantilla propia y rivales, fase inicial `KICKOFF`, stats/agentes/récords coherentes.
   - Iniciar carrera con un Agente Libre real (ej. `Demon1`, `Less`, `Reduxx`): comprobar `isFreeAgent: true`, generación inmediata de ofertas válidas y transición limpia al firmar por un club Partner u Open.
   - Retrocompatibilidad: comprobar que partidas guardadas antiguas de Manager y Leyenda cargan sin errores y con jugadores previos al `100%` de adaptación.
   - Iniciar en un club con 6º hombre y confirmar plantilla completa, sin plazas duplicadas.
   - Recargar antes de fichar y confirmar que el perfil no cambia.

---

## Parte 5 · Orden de Entrega

1. `playerId`, filtro anti-clones y datos de edad.
2. Modo Leyenda con jugadores reales (no depende de la Parte 2).
3. Adaptación en Manager, con todas las constantes en un solo archivo de configuración.
4. Simulación, calibración y después la UI final de estados.
