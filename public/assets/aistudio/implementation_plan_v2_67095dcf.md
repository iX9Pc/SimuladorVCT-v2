# Evolución Social & Táctica — InstaVal Vivo, Modo Leyenda y Modo Manager (v2)

Este plan renueva **InstaVal** para eliminar las respuestas repetitivas y darle vida real (respuestas contextuales con vista previa, réplicas de vuelta, publicaciones de vida privada y creación manual de posts), e incorpora mejoras profundas de vestuario, vínculos, días libres y rivalidades en **Modo Leyenda** y **Modo Manager**.

> [!NOTE]
> **Qué cambió respecto a la versión anterior.** El alcance funcional se mantiene intacto. Lo que se agregó es lo que faltaba para que se pueda construir sin sorpresas: (1) un presupuesto de balance con topes numéricos y anti-farmeo, (2) un registro único de eventos sociales que desacopla las fases, (3) IDs estables y límites de guardado, (4) manejo explícito de casos borde (Agencia Libre, traspasos, lesiones), (5) consecuencias reales en las charlas (promesas), (6) aleatoriedad con semilla para evitar save-scumming, y (7) una verificación continua por fase en vez de una sola al final.

---

## Decisiones Confirmadas (sin cambios)

- **Vida privada en InstaVal**: todos los actores (tu jugador, compañeros, rivales y pros VCT) publican momentos fuera del servidor (cenas de equipo, juntadas, duos en ranked, paseos por la ciudad de la LAN, café/descanso), siempre en tono sano y deportivo.
- **Nuevas interacciones en InstaVal**:
  1. Respuestas contextuales con **vista previa del mensaje exacto** antes de enviar, con opción de rotar frase dentro del tono elegido.
  2. **Réplicas de vuelta** del autor (o de un compañero/rival etiquetado).
  3. **Publicador manual de posts**.
- **Modo Manager**: (1) química de vestuario y charlas 1-a-1; (2) rivalidades entre clubes con H2H ampliado y previa especial en la tarjeta del próximo partido.
- **Modo Leyenda**: (1) vínculos con compañeros y rivalidades personales con pros; (2) eventos de Día Libre interactivos; (3) charlas de vestuario y táctica en Playoffs y finales LAN.
- **Topes semanales de recompensa en InstaVal**: `1` post manual, `2` respuestas, `3` likes recompensados. Las interacciones extra siguen permitidas como cosméticas/narrativas.

## Decisiones Nuevas a Confirmar (con valor recomendado)

> [!IMPORTANT]
> Si respondes **Proceed**, se aplican los valores recomendados.

| # | Pregunta | Recomendado |
|---|----------|-------------|
| A | ¿Las réplicas a posts manuales de texto libre deben "entender" el texto? | **No en v1.** Reaccionan a *categoría + tono + etiquetado*, nunca al contenido literal (ver Decisión 5). IA opcional más adelante, con fallback determinista. |
| B | ¿Los pros VCT usan nombres/handles reales? | Si son reales, las réplicas generadas son frases ficticias atribuidas a personas reales. Recomendado: tono siempre neutro-positivo, sin insultos ni polémicas, y revisar si conviene handles genéricos. |
| C | ¿Feature flags por sistema? | **Sí**: `instavalV2`, `socialGraph`, `dayOff`, `playoffTalk`, `managerTalks`, `h2hPreview`. Permiten entregar por fases sin romper partidas. |
| D | ¿Las promesas del Manager (minutos, renovación) tienen consecuencia si se incumplen? | **Sí** (ver sección 2.4). Sin esto, las charlas se vuelven un clic óptimo sin memoria. |

---

## 1. Visión General y Principios de Diseño

### Qué resuelve
Hoy InstaVal sufre dos rupturas de inmersión: las respuestas del jugador reciclan 3 frases genéricas (incluso al post de un rival, con un *"gracias al equipo y al staff"*), y el feed se siente rígido porque los demás jugadores solo publican anuncios deportivos. Al mismo tiempo, Leyenda y Manager ya tienen bases de química, moral y rivalidades que ganan profundidad al conectarse con interacciones humanas.

### Quién lo disfruta
- **Leyenda**: vive dentro del ecosistema VCT: sale a cenar con su roster, hace duo con un rival antes de un Masters, contesta posts y recibe réplica, construye amistades/rivalidades con impacto real y toma el micrófono antes de una eliminatoria.
- **Manager**: gestiona personas, no solo planillas: conversa 1-a-1 con suplentes molestos o estrellas en mala racha, y llega a los Clásicos con contexto H2H y temperatura mediática.

### Principios de diseño (nuevos, guían todas las decisiones)
1. **Toda acción deja huella visible y explicable.** Cada cambio de vínculo, moral o rivalidad se puede consultar con un "¿por qué?" (últimos eventos que lo movieron).
2. **Ningún sistema se puede farmear.** Toda fuente de efectos pasa por topes semanales y rendimientos decrecientes (sección 5).
3. **Determinista con semilla.** Las variantes y réplicas se generan con una semilla (`saveId + weekKey + postId`), de modo que recargar la página no re-sortea el resultado y las pruebas son reproducibles.
4. **Nada rompe una partida existente.** Migraciones puras, probadas con guardados reales.
5. **Los números viven en un solo archivo de balance**, no dispersos en el código.

---

## 2. Experiencia de Usuario y Diseño Visual

### 2.1 InstaVal — Responder con Contexto y Recibir Réplica
- El feed es filtrable por *Todos*, *Mis Posts*, *Compañeros y Pros*, *Vida Social*.
- Al elegir un tono (**Humilde**, **Gracioso**, **Picante**) se despliega inline la **vista previa exacta** adaptada a quién publicó y al tipo de post.
- Botón discreto **Otra frase** rota entre variantes sin repetir las últimas 6 usadas por ese autor. Si no quedan variantes nuevas, se indica ("Ya viste todas las variantes de este tono") en lugar de repetir en silencio.
- **Matriz de compatibilidad tono × relación** (evita incongruencias):

| Relación del autor | Humilde | Gracioso | Picante |
|---|---|---|---|
| `self` | ✓ | ✓ | ✓ (autoironía / hype) |
| `teammate` | ✓ | ✓ | Se convierte en *banter* amistoso, nunca confrontación |
| `rival` | ✓ (respeto) | ✓ | ✓ (competitivo, sin insultos) |
| `pro` (neutral) | ✓ | ✓ | Suavizado a *desafío deportivo* |
| `media` | ✓ | ✓ | No disponible; se reemplaza por *Directo* |

- Al enviar, la respuesta se incrusta en el hilo y se genera la **réplica de vuelta** del autor o del etiquetado. La relación del autor se **congela al crear el post** (si luego hay un traspaso, el hilo histórico no cambia de sentido).

### 2.2 InstaVal — Publicar Post Propio
- Compositor plegable en 3 pasos: **categoría** (*Salida con el equipo*, *Juntada / Duo con pro*, *Banter pre-partido*, *Día libre / Lifestyle*, *Mensaje a los fans*), **etiquetado** opcional (compañero o rival), y **texto** propio (hasta 220 caracteres) o plantilla editable.
- Contador de caracteres visible y validación inline (sin bloquear con alertas).
- Al publicar: tarjeta gráfica con colores de club/ciudad/agente, 2–3 comentarios de fans y réplica del etiquetado. Las reacciones dependen de **categoría + tono + contexto competitivo** (racha, fase), no del texto literal.

### 2.3 Modo Leyenda — Día Libre, Vínculos y Charla de Playoffs
- **Día Libre**: bloque compacto en la vista semanal (1 actividad por semana competitiva; deshabilitado con lesión, con el motivo visible). 4 planes con efectos visibles sobre Fatiga, Moral, Vínculos y publicación automática opcional en InstaVal. Si el jugador es **Agencia Libre**, los planes que requieren equipo se sustituyen por alternativas (entrenar con un pro, descanso, charla con agente).
- **Vínculos y Rivalidades**: tarjeta en *Perfil* con barras de afinidad de los compañeros y H2H / tensión de pros clave. Cada barra tiene "¿por qué?" con los últimos 3 eventos. Alerta en la previa cuando el rival tiene un pro con rivalidad activa.
- **Charla de Vestuario en Playoffs/LAN**: antes de series decisivas, panel con 4 enfoques (liderazgo, fuego competitivo, ajuste táctico, distensión). El resultado **depende del liderazgo y la química** y puede salir mal (ver sección 5). El bono queda visible sobre el botón de jugar y se muestra en el resumen post-serie. La charla es opcional: saltarla es una opción válida sin penalización.

### 2.4 Modo Manager — Charlas 1-a-1 y Previa H2H
- **Charla 1-a-1**: botón en cada fila del Plantel con indicador discreto de inquietud (minutos, moral, contrato, sobrecarga). El modal muestra el motivo detectado y 3–4 respuestas con impacto transparente en Moral, Química y descontento.
- **Promesas (nuevo)**: algunas respuestas son compromisos ("te daré minutos las próximas 3 semanas", "hablamos de renovación en el próximo mercado"). Se registran, aparecen como chip en la ficha del jugador y, si se incumplen, el golpe a moral y química es **mayor** que el beneficio original. Esto hace que elegir la opción "obvia" tenga costo futuro.
- **Previa H2H**: en la Tarjeta Hero del próximo partido, franja compacta con récord `W-L`, barra de intensidad (*Tensión / Rivalidad / Clásico VCT / Némesis*), último cruce y selector de postura en prensa (*Respeto táctico* vs *Calentar el Clásico*). *Calentar* es una **apuesta**: sube Hype y presión, pero si se pierde la serie el golpe de Hype/moral es mayor que el de *Respeto*.
- Vista **Clubes / Rivalidades**: ordenada por intensidad, con últimos cruces, racha y balance de series.

### 2.5 Identidad Visual y Consistencia
- **Paleta**: identidad táctica oscura de alto contraste (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, acento `--club-accent` con respaldo neutro en Agencia Libre, textos secundarios `#D4D4D8` / `#A1A1AA`).
- **Tipografía y números**: títulos en `font-display-vct`, cuerpo limpio, cifras con `font-mono tabular-nums`.
- **Cero saturación de pills ni tarjetas anidadas**: metadatos como texto separado por `·`, una sola elevación con bordes de `1px`, controles de una línea (`whitespace-nowrap`).
- **Accesibilidad**: todo control operable con teclado, foco visible, contraste mínimo AA en textos secundarios, y los estados (afinidad, intensidad) nunca dependen solo del color: llevan etiqueta o número.
- **Estados completos**: vacíos útiles (sin H2H, enfriamiento con semanas restantes, día libre ya usado), errores recuperables y toasts con feedback inmediato.

---

## 3. Decisiones Clave de Producto y Trade-offs

### Decisión 1: Motor contextual determinista con plantillas **componibles**
- **Elegido**: no un banco de frases completas, sino fragmentos composables: `apertura(relación, tono) + núcleo(tipo de post, resultado) + cierre(tono)`, con *slots* (`{handle}`, `{agente}`, `{mapa}`, `{club}`, `{ciudad}`). Con mínimo **4 variantes por celda válida** de la matriz se superan las 1000 combinaciones reales sin escribir 1000 frases.
- **Por qué**: coherencia absoluta (nunca "gracias al staff" en el post de otro equipo), respuesta instantánea, sin red ni costos, y volumen de contenido manejable.
- **Anti-repetición**: buffer persistido de las últimas 6 plantillas usadas por autor y por tono.
- **Descartado**: 3 frases fijas (causa de la monotonía) y llamadas externas por clic (latencia, costo, fallos offline).
- **Evolución posible**: capa de IA opcional detrás de un flag, siempre con fallback al motor determinista.

### Decisión 2: Un grafo social alimentado por un **registro de eventos**
- **Elegido**: un único `socialEvents` (append-only, acotado) donde InstaVal, Día Libre y los resultados de serie escriben eventos `{type, actorIds, weekKey, delta, reason}`. `teammateBonds` y `proRivalries` son el estado resultante, con topes y decaimiento, y el "¿por qué?" de la UI sale de este registro.
- **Por qué**: desacopla las fases (InstaVal puede escribir eventos antes de que exista la UI de vínculos), da explicabilidad y facilita pruebas.
- **Descartado**: posts sociales como texto cosmético sin memoria.

### Decisión 3: Integración en vistas existentes
- *Día Libre* y *Charla de Playoffs* en la pestaña semanal; *Vínculos* en Perfil; *Charla 1-a-1* en cada fila del Plantel; *Previa H2H* en la Tarjeta Hero y Clubes.
- Evita sobrecargar la barra superior y fragmentar el flujo semanal.

### Decisión 4: Persistencia y compatibilidad
- **Leyenda**: `saveVersion` pasa a `v3` con una cadena de migraciones puras (`v1→v2→v3`).
- **Manager**: se agrega un `schemaVersion` explícito (hoy solo hay defaults defensivos, lo cual no permite migrar con certeza).
- Las migraciones **nunca lanzan excepciones**: ante un dato corrupto aplican el default y registran una advertencia.
- **Límites de tamaño**: máximo 80 posts en el feed, 60 hilos de respuesta, 100 eventos sociales y 8 rivalidades de pros. Política de expulsión: se descarta lo de menor intensidad y más antiguo.

### Decisión 5: Los posts de texto libre no se "leen" (nuevo)
- Un motor determinista no puede reaccionar con sentido al texto arbitrario del jugador. Prometerlo produciría réplicas incongruentes, justo lo que este plan quiere eliminar.
- **Elegido**: las reacciones se basan en **categoría, tono, etiquetado y contexto competitivo**. El texto libre es expresión del jugador; la UI no promete que "entiende" lo escrito.
- Se aplica un filtro básico de longitud y de contenido para el texto libre, ya que se muestra en tarjetas del feed.

### Decisión 6: IDs estables, no nombres (nuevo)
- `teammateBonds` y `proRivalries` se indexan por `playerId`, no por nombre. Los nombres cambian, se repiten o desaparecen con traspasos y retiros.
- El nombre se guarda solo como snapshot de visualización.

### Decisión 7: Los datos de los pros reales (nuevo)
- Si el juego usa nombres reales de pros VCT, las publicaciones y réplicas son contenido ficticio atribuido a personas reales. Mantener un tono neutro-positivo, sin polémicas ni frases comprometedoras, y decidir con criterio legal si se usan handles reales o genéricos.

---

## 4. Arquitectura Técnica y Estrategia de Datos *(Referencia Técnica)*

### Diagrama de arquitectura

```
┌────────────────────────────────────────────────────────────────────────────┐
│                        CAPA DE ESTADO Y MIGRACIÓN                          │
│  ┌──────────────────────────────────┐  ┌────────────────────────────────┐  │
│  │  Store Modo Leyenda (save v3)    │  │  Store Modo Manager            │  │
│  │  • instaVal (posts, replyThreads,│  │  (schemaVersion explícito)     │  │
│  │    manualPosts)                  │  │  • rosterChemistry             │  │
│  │  • socialEvents (log acotado)    │  │  • talks (cooldowns, promesas) │  │
│  │  • socialGraph (bonds, rivals)   │  │  • rivalries (heat, H2H,       │  │
│  │  • dayOffState                   │  │    history, streak, stance)    │  │
│  │  • playoffTalkBonus              │  │                                │  │
│  └───────────────┬──────────────────┘  └───────────────┬────────────────┘  │
└──────────────────┼─────────────────────────────────────┼───────────────────┘
                   │         ┌───────────────────┐       │
                   ├────────▶│ balance.config    │◀──────┤
                   │         │ (todos los topes) │       │
                   │         └───────────────────┘       │
      ┌────────────▼────────────┐           ┌────────────▼────────────┐
      │   Motores Puros Leyenda │           │  Motores Puros Manager  │
      │  • InstaVal v2          │           │  • Charlas 1-a-1        │
      │    - Plantillas         │           │    - Detector de tema   │
      │      componibles        │           │    - Promesas           │
      │    - Réplicas (semilla) │           │  • Rivalidades          │
      │  • Vínculos / Día Libre │           │    - Registro H2H       │
      │  • Charla de Playoffs   │           │    - Postura pre-clásico│
      │  • Presupuesto de       │           │                         │
      │    efectos semanal      │           │                         │
      └────────────┬────────────┘           └────────────┬────────────┘
                   │                                     │
      ┌────────────▼────────────┐           ┌────────────▼────────────┐
      │   Vistas Modo Leyenda   │           │   Vistas Modo Manager   │
      │  InstaVal · Semana ·    │           │  Hero · Plantel ·       │
      │  Perfil                 │           │  Clubes                 │
      └─────────────────────────┘           └─────────────────────────┘
```

### Modelo de datos y estado (nomenclatura unificada)

> [!NOTE]
> La versión anterior usaba nombres distintos para lo mismo (`dayOffUsedWeekKey` vs `dayOffState.lastUsedWeekKey`, `playoffTalkState` vs `playoffTalkBonus`). Esta versión fija un solo nombre por concepto.

**InstaVal v2 (Leyenda)**
- `post.kind` incluye la nueva categoría `"social"`.
- `post.authorRelation: "self" | "teammate" | "rival" | "pro" | "media"`, **congelada al crear el post**.
- `replyThreads[postId]`: `{ tone, templateId, variantIndex, slots, seed, authorReply: { authorId, templateId, slots } }`. Se guardan **ids y slots**, no el texto renderizado, para reducir el tamaño del guardado y permitir corregir frases en parches futuros. Se mantiene `repliedIds` por compatibilidad.
- `manualPosts[]`: `{ category, customCaption (≤220), taggedPlayerId?, weekKey }`.
- `weeklyActions`: `manualPostsRewarded`, `repliesRewarded`, `likesRewarded`.

**Grafo social (Leyenda)**
- `socialEvents[]`: `{ id, type, actorIds, weekKey, delta, reason }` (máx. 100, FIFO).
- `teammateBonds[playerId]`: `{ affinity (0..100), level, lastWeekKey }`.
- `proRivalries[playerId]` (máx. 8): `{ relation: "AMIGO" | "RIVAL", intensity (0..100), h2hWins, h2hLosses, lastNote }`.
- Definición de **H2H en Leyenda**: serie ganada/perdida cuando ambos están en equipos opuestos. Es el único dato que alimenta `h2hWins/h2hLosses`; el banter y los duos solo mueven `intensity` y `relation`.
- `dayOffState`: `{ lastUsedWeekKey, lastPlan }`.
- `playoffTalkBonus`: `{ approach, moraleBoost, clutchBoost, entryBoost, label, appliedMatchId }`, consumido al jugar la serie.

**Manager**
- `talks`: `{ weeklyUsed (tope 2), cooldowns[playerId] (3 semanas), promises[] }`.
- `promises[]`: `{ playerId, type, dueWeekKey, fulfilled }`.
- `ClubRivalryRecord` extendido: `history` (últimas 5 series: `season`, `stage`, `score`, `won`), `streak`, `preMatchStance: "respect" | "hype" | null` (se limpia al resolver la jornada).

### Mapeo de interacciones y transiciones

- **Elegir tono** → genera la vista previa para `(authorRelation, kind, ctx, tone, variantIndex)` con la semilla del post; *Otra frase* incrementa `variantIndex`; *Enviar* ejecuta `replyToInstaValPost(postId, tone, variantIndex)`, pasa los deltas por el **presupuesto semanal**, escribe un evento en `socialEvents` y genera la réplica del autor.
- **Publicar post manual** → valida, inserta al inicio, genera 2–3 comentarios de fans y la réplica del etiquetado, escribe evento y aplica recompensa solo si queda cupo.
- **Día Libre** → ajusta Fatiga/Moral/Vínculo/Confianza del coach (con tope), marca `dayOffState`, y si corresponde publica automáticamente en InstaVal.
- **Charla de Playoffs** → evalúa enfoque × liderazgo × química, guarda `playoffTalkBonus` y lo refleja en simulación y resumen.
- **Charla 1-a-1** → detecta el tema prioritario (orden de desempate: contrato por vencer > minutos > moral > fatiga > elogio), presenta opciones, aplica efectos, registra cooldown y promesas.
- **Postura pre-Clásico** → guarda la postura, aplica el ajuste al simular y registra el resultado en el historial H2H.

---

## 5. Presupuesto de Balance (nuevo)

Todos los valores viven en `balance.config` y son **puntos de partida a calibrar** con la simulación de la sección 7. Nunca se codifican a mano en los motores.

| Fuente | Tope / regla inicial propuesta |
|---|---|
| Recompensas InstaVal | 1 post manual, 2 respuestas, 3 likes por semana (confirmado) |
| Afinidad con un compañero desde InstaVal | máx. ±6 por semana; desde la 3.ª interacción con la misma persona, ×0.5 |
| Afinidad desde Día Libre | máx. +8 por semana (una sola actividad) |
| Intensidad de rivalidad por banter | máx. ±8 por semana por rival; rendimiento decreciente igual que arriba |
| Decaimiento | afinidad e intensidad se acercan lentamente a 50 / 0 si no hay eventos en 4+ semanas |
| Charla de Playoffs | bono acotado (ej. ±2–4 % en el modificador de la serie); éxito depende de liderazgo y química; un enfoque mal elegido para el contexto puede dar bono 0 o penalización leve |
| Postura *Calentar el Clásico* | Hype + presión si gana; pérdida de Hype/moral mayor que *Respeto* si pierde |
| Charla 1-a-1 | 2 por semana, 3 semanas de cooldown por jugador, promesa incumplida = efecto negativo > beneficio original |
| Total semanal de Moral/Hype desde el sistema social | tope global (ej. ±10) para impedir apilar Día Libre + InstaVal + charlas |

---

## 6. Casos Borde (nuevo)

| Caso | Comportamiento definido |
|---|---|
| **Agencia Libre** (sin equipo) | Sin `teammate`; Día Libre con planes alternativos; acento neutro; charla de playoffs no aplica |
| **Traspaso del jugador** | Los antiguos compañeros pasan a `pro`/`rival` según corresponda; sus bonds se conservan con decaimiento; los posts históricos conservan su `authorRelation` original |
| **Un rival pasa a ser compañero** | Su rivalidad se convierte en vínculo inicial con afinidad base moderada; la historia se mantiene en el "¿por qué?" |
| **Compañero se va / retira** | Su bond se archiva; se libera el cupo de rivalidades |
| **Lesión** | Día Libre deshabilitado con motivo visible; InstaVal sigue disponible |
| **Equipo eliminado antes de playoffs** | No aparece Charla de Playoffs; no se consume bono |
| **Serie ya simulada / bono sin consumir** | El bono expira con `appliedMatchId`; nunca pasa a otra serie |
| **Saltar semanas / cargar un guardado antiguo** | Cooldowns y límites se calculan por `weekKey`, no por contadores en memoria |
| **Sin variantes nuevas** | Se avisa en la UI y se permite repetir la menos reciente |
| **Texto libre vacío o fuera de rango** | Validación inline; no se publica |
| **Guardado corrupto** | La migración aplica defaults y registra advertencia; nunca bloquea la carga |
| **Sin historial H2H** | Estado vacío útil ("Primer cruce"), la franja H2H no se muestra vacía |

---

## 7. Fases de Entrega y Verificación

Cada fase termina con su propia **Definición de Hecho (DoD)** y está detrás de un feature flag. La verificación es continua, no solo al final.

### Fase 0 — Cimientos (nueva, pequeña)
- `balance.config`, semilla determinista, `socialEvents` con límites, IDs estables, cadena de migraciones (Leyenda `v3`, Manager `schemaVersion`).
- **DoD**: migración probada con guardados reales de versiones anteriores; sin cambios visibles para el usuario.

### Fase 1 — InstaVal v2
- Plantillas componibles, matriz tono × relación, vista previa + *Otra frase*, réplicas del autor, posts de vida social, compositor manual.
- **DoD**: prueba de cobertura (cada celda válida de la matriz tiene ≥4 variantes y 0 *slots* sin resolver); prueba de coherencia (0 respuestas incongruentes entre propios/ajenos); recargar la página no cambia las réplicas; límites de guardado respetados.

### Fase 2 — Profundidad en Leyenda
- Grafo social alimentado por eventos, Día Libre, Charla de Playoffs/LAN, tarjeta de Vínculos en Perfil con "¿por qué?".
- **DoD**: casos borde de Agencia Libre, traspaso y lesión cubiertos por pruebas; topes de la sección 5 verificados por pruebas unitarias.

### Fase 3 — Profundidad en Manager
- Charlas 1-a-1 con promesas y expansión de rivalidades con H2H y postura pre-clásico.
- **DoD**: promesas incumplidas penalizan según lo definido; el historial H2H se registra correctamente tras cada serie.

### Fase 4 — Calibración y cierre
- Simulación headless de 30–50 temporadas, con y sin los sistemas nuevos, comparando deriva de Hype, Reputación, Moral y dinero; ajuste de `balance.config`.
- Validación completa de compilación y lint, revisión de accesibilidad básica (teclado, contraste) y de estados vacíos/error en mobile y escritorio.
- **DoD**: ninguna estrategia de "spam social" supera por más de un margen acordado a una estrategia sin interacción social.

---

## 8. Riesgos y Mitigaciones

| Riesgo | Mitigación |
|---|---|
| El contenido (plantillas) es el cuello de botella real | Plantillas componibles; priorizar las celdas más frecuentes; completar el resto por iteración |
| Farmeo de vínculos y recompensas | Presupuesto semanal global, rendimiento decreciente, simulación en Fase 4 |
| Guardados más pesados | Ids + slots en vez de texto; límites FIFO; poda por intensidad |
| Réplicas incongruentes con texto libre | Decisión 5: reaccionar a categoría, no al texto |
| Ruptura de partidas existentes | Fase 0 + fixtures reales + migraciones que no lanzan |
| Atribuir frases a personas reales | Decisión 7 |
| Alcance demasiado grande | Flags por sistema y DoD por fase; cada fase es entregable por sí sola |
