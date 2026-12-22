# Libro de Récords Históricos VCT & Noticias "Bombazo"

Sistema vivo de récords oficiales del circuito VCT —precargado con las marcas reales históricas hasta 2026— integrado en **Modo Manager** y **Modo Leyenda**. Cada vez que un jugador o club (tuyo o de la IA) supera una marca histórica, el juego dispara una cobertura mediática de **Bombazo**, alertas en tiempo real durante la transmisión en vivo, actualización permanente en el **Libro de Récords** (con historial de poseedores anteriores) y bonos tangibles de moral, directiva, fama y reputación.

---

## Decisiones Confirmadas y Puntos Clave de Revisión

> [!IMPORTANT]
> Estas decisiones quedaron confirmadas con tus respuestas y guían todo el diseño:

- **Alcance de modos:** Activo de forma unificada en **Modo Manager** y **Modo Leyenda** (compatible con partidas nuevas y migración automática no destructiva para carreras ya guardadas).
- **Categorías de récords incluidas (10 marcas oficiales precargadas con datos reales VCT):**
  1. **Más Kills en un Mapa:** `47 kills` — *aspas* (Leviatán vs Sentinels, Lotus 19-17 · VCT Americas 2024).
  2. **Más Kills en una Serie Bo3:** `82 kills` — *aspas* (MIBR vs KRÜ Esports · VCT Americas Kickoff 2025).
  3. **Más Kills en una Serie Bo5:** `126 kills` — *marteen* (Gentle Mates vs Fnatic, 3-2 · VCT EMEA Kickoff 2026).
  4. **Mayor ACS en un Mapa:** `516 ACS` — *PatMen* (Global Esports vs DFM, Breeze · VCT Pacific Kickoff).
  5. **Mayor Rating 2.0 en un Mapa:** `2.49 R2.0` — *Cryocells* (100 Thieves vs FUT Esports, Bind 13-5 · Masters Shanghai 2024). *Pendiente de verificar como récord absoluto.*
  6. **Más First Bloods en un Mapa:** `10 FB` — *Umbral provisional del juego* (sin poseedor ni partido verificado; no presentarlo como récord real).
  7. **Más Clutches Ganados en un Mapa:** `4 clutches` — *Umbral provisional del juego* (sin poseedor ni partido verificado; no presentarlo como récord real).
  8. **Mapa Más Largo (Más Rondas en OT):** `48 rondas` — *BBL Esports vs FUT Esports* (Ascent 25-23 · VCT EMEA 2025).
  9. **Mayor Racha de Victorias de Club (Series):** `21 series` — *Fnatic* (oct. 2022 – may. 2023, incluye torneos off-season; si solo cuentan partidos VCT, recalcular antes de sembrar).
  10. **Club Más Laureado (Títulos Internacionales VCT):** `2 títulos` — *Fnatic / Sentinels / LOUD*, co-poseedores (Masters & Champions; se actualiza automáticamente cuando cualquier club los supera).
- **Impacto al romper un récord:** Paquete completo con **Noticia Bombazo** (nueva categoría editorial `RÉCORD`), **aviso en vivo** durante la retransmisión del partido, registro permanente en el **Libro de Récords** (con linaje de poseedores previos) y **bonos jugables** en moral, directiva/hype y reputación.

> [!NOTE]
> **Ajuste técnico recomendado incluido:** Actualmente el motor de simulación detiene las prórrogas en un máximo de 40 rondas, lo que haría imposible superar el récord real de 48 rondas de BBL vs FUT. Sustituiremos el techo por un límite puramente técnico (p. ej. **100 rondas**) para que los partidos épicos en OT puedan romper genuinamente la marca histórica. Además, cada récord mostrará tanto la **Marca Histórica Mundial VCT** como la **Mejor Marca de la Temporada Actual**, para que cada campaña tenga carreras vivas hacia el récord incluso cuando la marca absoluta tarde varias temporadas en caer.

---

## 1. Visión General y Concepto

- **Qué aporta:** Convierte cada partido —tanto tus encuentros en vivo como los resultados de la IA alrededor del mundo— en parte de una historia compartida del circuito VCT. Cuando un duelista firma 48 kills en un overtime infinito o tu equipo encadena 13 victorias seguidas, el mundo reacciona como un verdadero suceso histórico del esports.
- **Para quién está diseñado:** Jugadores de **Modo Manager** (que construyen dinastías, gestionan estrellas y buscan legado de club) y de **Modo Leyenda** (que persiguen convertirse en el GOAT individual rompiendo marcas personales y mundiales).
- **Valor principal:** Sensación de liga verdaderamente viva y memoria a largo plazo: los titulares dejan de ser genéricos, los partidos épicos dejan huella permanente en el Libro de Récords y el jugador tiene metas orgánicas e inolvidables más allá de ganar trofeos.

---

## 2. Experiencia de Usuario y Diseño Visual

### Flujos Principales de Usuario

1. **Durante una partida en vivo (Broadcast Viewer — Manager y Leyenda):**
   - El motor detecta el momento exacto (ronda o cierre de mapa/serie) en que una estadística supera el umbral vigente del Libro de Récords.
   - En el instante en que esa ronda o mapa se revela en pantalla, aparece una **cinta de alerta de transmisión en vivo** encima del marcador: *"¡RÉCORD HISTÓRICO VCT ROTO! aspas alcanza 48 kills en Split (supera los 47 de 2024)"*, acompañada de una señal sonora distintiva y la entrada dorada en el registro de highlights del mapa.
   - Si una pausa táctica en vivo (Modo Manager) o una decisión en vivo (Modo Leyenda) cambia el desarrollo del mapa y hace que un récord se rompa o deje de romperse, el sistema se resincroniza con el resultado final real sin dejar récords fantasma.

2. **En la pestaña de Noticias (Cobertura "Bombazo"):**
   - Nueva pestaña de filtro **`RÉCORDS`** junto a *Todos, Rumores, Upsets, Drama y Oficial*.
   - Las noticias de tipo `RÉCORD` destacan con una jerarquía editorial de portada (*Breaking / Edición Especial*): titular de alto impacto, comparación directa `Nueva Marca vs. Marca Anterior`, nombre del poseedor destronado, mapa/torneo/marcador exacto, cita del vestuario o mesa de analistas y escudos de los clubes implicados.
   - Si en una misma serie excepcional caen múltiples marcas (por ejemplo, kills en un mapa + kills en Bo5), el sistema prioriza el titular más grande o agrupa la hazaña para evitar saturación en el feed.

3. **En el Libro de Récords VCT (Finanzas & Legado en Manager / Legado en Leyenda):**
   - Nueva sub-vista dedicada **`LIBRO DE RÉCORDS`** integrada junto a Salón de la Fama y Premios en Manager, y como sección destacada dentro de la pestaña **Legado** en Leyenda.
   - Incluye filtros segmentados por ámbito (**Todos**, **Individuales**, **Partidos & Clubes**, **Rotos en tu Carrera**) y una vista clara de dos columnas/grilla editorial limpia.
   - Cada entrada muestra: título de la marca, valor destacado en tipografía tabular de alto impacto, poseedor actual (con escudo de club y marcador si es récord original VCT o batido en tu partida), contexto del partido (rival, mapa, torneo, temporada), barra o indicador de mejor marca de la temporada actual y un desplegable compacto de **Historial de Poseedores** para ver a quién destronó.

4. **Recompensas y Bonos de Impacto:**
   - **En Modo Manager (cuando un jugador de tu club o tu club rompe un récord mundial):**
     - `+6 Confianza de Directiva` (con registro explícito en el historial directivo y bandeja de entrada).
     - `+8 Moral` al jugador protagonista y `+4 Moral` al resto del quinteto titular.
     - Bono de impacto comercial/patrocinadores (`+$25,000` en caja por repercusión mediática global) y impulso de reputación de Manager.
   - **En Modo Leyenda (cuando TU jugador rompe un récord mundial):**
     - Impulso grande de **Fama / Hype (`+12`)**, **Moral (`+10`)**, **Confianza con el Coach (`+6`)**, bono salarial/valor de mercado y registro automático en tus hitos de carrera.
   - **Cuando un rival/IA rompe un récord:**
     - Se actualiza el Libro de Récords global y se publica la noticia **Bombazo** en el circuito (con tono periodístico de asombro internacional), haciendo sentir que las otras regiones también están vivas.

### Identidad Visual y Disciplina de Diseño

- **Dirección estética:** Editorial deportiva de retransmisión VCT de alta densidad y máxima legibilidad — respetando las variables semánticas existentes de la app (`--bg`, `--surface`, `--elevated`, `--ink`, `--vct-red`, `--accent-gold`) en modo oscuro y modo claro.
- **Paleta y contraste (60-30-10):** Lienzo neutro oscuro/claro dominante, superficies planas de un solo nivel con borde hairline de 1px (sin tarjetas anidadas dentro de tarjetas ni barras gruesas `border-l-4`), reservando el acento dorado/ámbar (`--warn` / `--accent-gold`) exclusivamente para récords históricos vigentes y el rojo VCT (`--vct`) para alertas en vivo de ruptura reciente.
- **Tipografía y disciplina tabular:** Títulos de récords en la fuente display existente de la app (`font-display-vct`), contexto en texto limpio sin cajas/píldoras estáticas separado por `·`, y todos los valores numéricos (`47 KILLS`, `516 ACS`, `2.49 R2.0`, `48 RONDAS`) con `font-mono tabular-nums` para alineación exacta.
- **Micro-interacciones:** Entrada suave (<= 200ms usando solo `transform` y `opacity`) para la alerta en vivo y transiciones instantáneas en los filtros del Libro de Récords.

---

## 3. Decisiones Clave de Producto y Balance

- **Decisión 1: Récords Reales VCT + Seguimiento de Marca de Temporada**
  - *Enfoque elegido:* Sembrar el Libro de Récords con las 8 marcas reales y 2 umbrales provisionales del circuito VCT (aspas 47K/82K, marteen 126K, PatMen 516 ACS, Cryocells 2.49 R2.0, 10 FB, 4 clutches, BBL vs FUT 48 rondas, racha y títulos históricos), y paralelamente registrar el **Líder de la Temporada Actual** para cada categoría.
  - *Por qué:* Las marcas absolutas reales (como 516 ACS o 48 rondas) son genuinamente difíciles y épicas; mantenerlas intactas preserva la autenticidad esports, mientras que mostrar quién lideró la temporada actual da contexto vivo en cada split.
  - *Alternativa descartada:* Bajar artificialmente los récords reales a cifras pequeñas (p. ej., 30 kills), lo que se sentiría falso y haría que se rompan récords cada semana perdiendo el efecto "Bombazo".

- **Decisión 2: Reglas Anti-Spam y Umbral de Elegibilidad**
  - *Enfoque elegido:* Solo cuentan partidos oficiales de liga/playoffs/internacionales (excluyendo scrims/amistosos y, en Modo Leyenda, distinguiendo partidos Tier-1 VCT de partidas Ranked/Challengers para los récords mundiales VCT — con una nota clara si aún estás en Challengers/Ranked). Además, un récord solo se rompe si **supera estrictamente** (`>`) la marca vigente (los empates generan mención de *"Iguala el récord histórico"* en noticia especial sin sobreescribir al poseedor original o registrando co-poseedor).
  - *Por qué:* Evita que partidos no oficiales o empates repetidos diluyan el valor del Libro de Récords.

- **Decisión 3: Integridad Total con Remontadas en Vivo (Manager y Leyenda)**
  - *Enfoque elegido:* Los récords se evalúan dentro del mismo pipeline autoritativo de resolución semanal (`finalizeWeekWithUserSeries` en Manager y commit de serie en Leyenda). Si una pausa táctica en vivo cambia el resultado o las estadísticas del mapa, el Libro de Récords se reconstruye limpiamente desde el snapshot previo a la serie del usuario.
  - *Por qué:* Garantiza consistencia absoluta entre marcador en vivo, noticias, bonos y Libro de Récords, evitando el tipo de desincronización que ya corregimos anteriormente.

---

## 4. Arquitectura Técnica y Estrategia de Datos

### Diagrama de Arquitectura y Flujo

```text
┌────────────────────────────────────────────────────────────────────────┐
│                    MOTOR COMPARTIDO DE RÉCORDS VCT                     │
│  ┌──────────────────────┐   ┌────────────────────────────────────────┐ │
│  │ Semilla Real VCT 2026│   │ Evaluador de Series, Mapas y Clubes    │ │
│  │ (10 marcas oficiales)│──▶│ • Escanea stats por mapa y serie       │ │
│  └──────────────────────┘   │ • Detecta récords rotos / igualados    │ │
│                             │ • Calcula ronda exacta para alerta vivo│ │
│                             │ • Genera titular "Bombazo" editorial   │ │
│                             └───────────────────┬────────────────────┘ │
└─────────────────────────────────────────────────┼──────────────────────┘
                                                  │
                  ┌───────────────────────────────┴───────────────────────────────┐
                  ▼                                                               ▼
┌────────────────────────────────────┐                          ┌────────────────────────────────────┐
│        MODO MANAGER STORE          │                          │        MODO LEYENDA STORE          │
│ • Estado `recordBook` persistido   │                          │ • Estado `recordBook` persistido   │
│ • Migración automática de saves    │                          │ • Migración automática de saves    │
│ • Evalúa partidos IA + Usuario     │                          │ • Evalúa partidos VCT del circuito │
│ • Snapshot/Resync con pausas vivo  │                          │ • Aplica bonos Fama/Moral/Coach    │
│ • Aplica bonos Directiva/Moral/$   │                          │ • Registra hitos en carrera Pro    │
└─────────────────┬──────────────────┘                          └─────────────────┬──────────────────┘
                  │                                                               │
                  └───────────────────────────────┬───────────────────────────────┘
                                                  ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                      CAPA DE INTERFAZ (UI)                                         │
│  ┌────────────────────────────┐  ┌─────────────────────────────┐  ┌──────────────────────────────┐ │
│  │ BroadcastViewer (En Vivo)  │  │ Noticias (Manager & Leyenda)│  │ Libro de Récords VCT         │ │
│  │ • Alerta "¡Récord Roto!"   │  │ • Nueva categoría `RECORD`  │  │ • Grilla filtrable (10+ cat) │ │
│  │   al revelar ronda/mapa    │  │ • Tarjeta edición Bombazo   │  │ • Historial de poseedores    │ │
│  │ • Highlight dorado en log  │  │ • Comparativa Antes/Después │  │ • Líder de temporada actual  │ │
│  └────────────────────────────┘  └─────────────────────────────┘  └──────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Modelo de Datos y Estado

- **Estructura `VctRecordEntry` (almacenada dentro de `recordBook` en cada carrera de Manager y Leyenda):**
  - Identificador de categoría (`map_kills`, `bo3_kills`, `bo5_kills`, `map_acs`, `map_rating`, `map_fb`, `map_clutches`, `map_rounds`, `club_win_streak`, `club_intl_titles`).
  - Marca vigente: valor numérico, valor formateado, poseedor (jugador o club), club asociado, rival, mapa/formato, torneo, temporada/año y bandera `isOriginalRealVct` (para distinguir marcas históricas reales pre-2027 frente a marcas batidas dentro de la partida).
  - Historial `previousHolders`: lista cronológica de poseedores destronados para consultar el linaje completo de cada récord.
  - Seguimiento `seasonBest`: mejor registro de la temporada en curso (se resetea al iniciar cada nueva temporada).
- **Extensión de Noticias (`NewsCategory` / `LegendNewsCategory`):**
  - Se añade la categoría `"RECORD"` tanto en Manager como en Leyenda, con estilos propios en alto contraste dorado/rojo VCT y soporte de filtro dedicado.
- **Metadatos de Récord en Vivo (`LiveRecordBreak`):**
  - Cada serie reproducida en el visor en vivo recibe la lista de récords rotos detectados junto con su mapa y ronda disparadora (`triggerMapIdx`, `triggerRound`), permitiendo mostrar la alerta exactamente cuando ocurre en pantalla sin hacer spoilers antes de tiempo.

### Mapeo de Interacciones y Estados

- **Filtrado en el Libro de Récords:** Botones segmentados (*Todos*, *Individuales*, *Clubes y Mapas*, *Batidos en tu Carrera*) que filtran instantáneamente la grilla; cada tarjeta ofrece un control desplegable para ver el historial de poseedores anteriores si el récord ya cambió de manos.
- **Navegación cruzada:** Al ver la alerta en vivo o la noticia Bombazo, el usuario ve inmediatamente el cambio exacto (`47 → 49 KILLS`) y puede revisar la marca consolidada en Finanzas & Legado (Manager) o Legado (Leyenda).
- **Resiliencia y migración de guardados:** Cualquier partida existente en `localStorage` que no tenga `recordBook` recibe automáticamente la semilla oficial de los 10 récords reales al cargar, sin perder progreso ni requerir reiniciar carrera.
- **Límite de prórroga en simulación:** Tanto la simulación estándar como la resimulación tras pausas tácticas amplían el límite técnico de rondas de 40 a 100 para habilitar la ruptura real del récord de 48 rondas.

---

## 5. Mejoras (prevalecen sobre las secciones anteriores si hay conflicto)

### 5.1 Tres niveles de impacto
| Nivel | Qué es | Presentación | Bonos |
| --- | --- | --- | --- |
| Histórico | Marca mundial VCT | Bombazo a portada, alerta en vivo, reacciones | Completos |
| Club / Región | Récord de tu franquicia o liga | Noticia destacada | Reducidos |
| Personal / Temporada | Mejor marca propia o del año | Línea en el feed | Ninguno o mínimo |

Así el juego se siente vivo cada semana sin gastar el Bombazo.

### 5.2 Tensión antes de romperlo
- Aviso "a tiro" solo para marcas acumulativas (kills, FB, clutches, rondas): p. ej. al llegar al 90 % con partido por delante.
- El marcador muestra `43 / 47`. Nunca usa datos de rondas no reveladas.
- Si se queda a 1, noticia "Se quedó a una kill de la historia".
- ACS y Rating solo se confirman al cerrar el mapa.

### 5.3 El récord deja huella
- El destronado reacciona (declaración) y el siguiente cruce se anuncia como revancha.
- Distintivo permanente en el perfil del jugador, más valor de mercado y exigencias al renovar.
- Menciones posteriores: previas, aniversario y comentarios cuando alguien se acerque.
- El tono depende del resultado: récord en derrota = "hazaña amarga".

### 5.4 Balance medido, no supuesto
- Antes de fijar umbrales, simular 100 temporadas sin interfaz y contar rupturas por categoría.
- Objetivo inicial orientativo: 0 a 2 récords históricos por temporada en todo el circuito.
- Comprobar que el motor calcula ACS y Rating en una escala comparable a la real y registra FB y clutches.
- Si algo cae demasiado o nunca, ajustar la simulación; no inventar marcas "reales".

### 5.5 Reglas que faltaban
- **Sin pagos duplicados:** cada ruptura tiene un ID (`matchId + categoría + poseedor`); noticia y bonos se aplican una sola vez, también al recargar.
- **Pausas tácticas:** lo ya revelado es inmutable; solo se resimulan rondas futuras. El snapshot incluye dinero, moral, confianza y noticias, no solo `recordBook`.
- **Rachas:** un Bombazo al superar la marca; después solo se actualiza, con nuevas noticias en hitos (+5) y al cortarse (protagonista: quien la corta).
- **Varias marcas en una serie:** se guardan todas, una sola noticia y bonos con tope por serie.
- **Empates:** co-poseedor, sin bonos completos.
- **Fecha de la semilla:** filtrar por la fecha de inicio de la partida, para que una carrera que empieza a principios de 2026 no conozca marcas futuras.
- **Saves antiguos:** reconstruir marcas desde su historial si existe; si no, avisar que el seguimiento empieza ahora.

### 5.6 Orden de entrega
1. Motor, semilla, IDs y simulación de balance (con tests).
2. Noticias y Libro de Récords.
3. Alertas en vivo y "a tiro".
4. Reacciones, revanchas y perfil.
