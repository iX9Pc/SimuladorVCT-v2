# Revisión y mejoras al plan VCT 2027

*Análisis de `implementation_plan` (31 clubes, métricas VLR v2 y plan en 3 fases) · 15 de diciembre de 2026*

## Valoración general

El plan es sólido: las decisiones confirmadas están claras, el flujo de datos está bien pensado y el checkpoint reanudable del scraper es muy práctico. Aun así, tiene varios riesgos reales que conviene resolver antes de empezar, sobre todo en la calibración de métricas entre regiones y en el cambio de motor que implica la liga Pacific de 7 equipos.

## Mejoras propuestas

### 1. Separar "descargar" de "calcular" en el scraper

Ahora el script hace todo junto. Si tras ver los resultados quieres ajustar una fórmula, habría que volver a scrapear \~165 perfiles. Mejor dos etapas:

- `fetch`: guarda el HTML o los datos crudos en caché.
- `compute`: aplica las fórmulas offline.

Así se calibra en segundos, se respeta mejor el rate limit de VLR y el checkpoint pasa a ser casi gratis.

### 2. La ventana de 90 días es frágil ahora mismo

Estamos en pleno offseason, así que muchos jugadores, sobre todo de China y Pacific con menos torneos internacionales, tendrán pocas rondas en los últimos 90 días. Propuesta:

- Ventana adaptativa: si hay menos de N rondas recientes, ampliar a 180d o a la última temporada.
- En lugar del 65/35 fijo, pesar por rondas jugadas y encoger hacia la media del rol y tier (empirical Bayes). Es una curva continua en vez de un corte en 250 rondas.

### 3. Falta normalizar entre regiones

Es el hueco más grande. Un Rating 1.15 en VCT China no equivale a uno en Americas, y con 4 regiones eso distorsiona todo. "Curva progresiva por tier" es demasiado vago. Propuesta: calibrar un factor regional usando los eventos internacionales (Masters/Champions), donde las regiones sí se enfrentan entre sí.

### 4. Mapear por percentiles en lugar de curvas a mano

Convertir cada métrica a percentil dentro de su rol y mapearlo a una distribución objetivo (por ejemplo, top 5% → 92-97, mediana de titular → \~80). Es más defendible que curvas ajustadas a ojo y deja el OVR final predecible.

### 5. Validar el OVR contra resultados reales (backtest)

La validación actual revisa integridad (5 titulares, logos, duplicados), pero no si el OVR *predice* algo. Con resultados 2026 de VLR se puede comprobar si el equipo con mayor OVR gana más a menudo de lo esperado. Se complementa con una simulación Monte Carlo de temporadas completas para detectar regiones infladas.

### 6. Pacific con 7 equipos es un problema de motor, no solo de datos

7 equipos es un número impar, así que cada jornada alguien descansa (byes). El plan habla de una "estructura limpia de 33 semanas" sin explicar cómo encaja eso. Tampoco define:

- Cuántos cupos por región van a Masters y Champions con 31 clubes.
- El formato de playoffs para 7 equipos frente a 8.

Esto debe diseñarse antes, no quedar escondido en el paso 4 de la Fase 3.

### 7. La Fase 3 está sobrecargada

Mezcla datos de 15 clubes, un cambio de motor (liga Pacific), academias, libres y la "prueba completa de todos los modos". Eso contradice el objetivo de push incremental. Conviene dividirla.

### 8. Los agentes libres y las academias no se scrapean

Los \~165 jugadores son solo los de los 31 rosters. Pero `sheydos`, `GAIS`, `hvoya` y otros entran al mercado, y las academias alimentan el Draft, y el plan no dice de dónde salen sus stats. Hay que incluirlos en el scraper o definir un generador estadístico explícito.

### 9. IDs estables y versionado de datos

Hay homónimos y nicks que cambian. Si los jugadores se identifican por nombre, el caso de `nAts` duplicado entre libres y Team Liquid se repetirá. Usar IDs estables (slug o ID de VLR) y un `dataVersion` en el pack convierte "las partidas viejas siguen funcionando" en algo verificable en lugar de una promesa.

### 10. Cambios de plantillas como datos, no como ediciones a mano

Un `roster_changes.json` declarativo (jugador, club de origen y destino, rol, fecha, fuente) que un script aplica y valida. Se obtiene un diff legible por fase y se evitan errores de edición manual en 31 clubes.

### 11. Logos con fallback

Si falta un `.png`, el build no debería romperse: generar un monograma con el color del club como placeholder. Además, hay que verificar que el "ajuste automático de contraste" para logos blancos u oscuros exista de verdad en el código, porque el plan lo da por hecho.

### 12. Coaches con rúbrica auditable

Que cada eje (`macro`, `micro`, `adapt`, `dev`, `disc`) tenga una línea de justificación y una fecha, para que la escala 78-92 sea revisable y no una opinión opaca.

## Fases reordenadas

| Fase | Contenido | Por qué |
| :-- | :-- | :-- |
| **0** | Contrato de datos: esquema, IDs estables, `dataVersion`, validador como script de CI, placeholders de logos | Cada fase siguiente se valida sola |
| **1** | Scraper v2 (fetch y compute separados, caché, agentes libres incluidos) + calibración regional + backtest | Tú lo ejecutas en paralelo mientras se avanza en las fases 0 y 2 |
| **2** | Motor: liga Pacific de 7 (byes, cupos internacionales, playoffs), probada con equipos dummy | Es lo más riesgoso: se aísla y no depende del JSON |
| **3** | Datos por región (Americas, EMEA, Pacific, China), un push por región | Pushes más pequeños y fáciles de revertir |
| **4** | Academias, libres, coaches y prueba integral de todos los modos | Cierre y pulido |

La mejora clave del orden es que **la Fase 2 no depende de tu JSON**, así que no quedas bloqueado esperando a que ejecutes el scraper.

## Detalle menor

En el diagrama de arquitectura, "Simulador 1v1 & Torneos (31 equipos por región)" debería decir 31 equipos en total.

## Siguientes pasos sugeridos

1. Decidir el formato de la liga Pacific de 7 equipos y los cupos internacionales.
2. Definir el esquema de datos con IDs estables y `dataVersion`.
3. Reescribir el scraper con la separación `fetch` / `compute` y la ventana adaptativa.
4. Redactar `implementation_plan_v2.md` con las fases reordenadas.
