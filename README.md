# Relevo de alertas · Alert handoff

[Probar en español](https://erickhdez616.github.io/relevo-de-alertas/) · [Try in English](https://erickhdez616.github.io/relevo-de-alertas/?lang=en) · [Reglas y medición / Rules and evaluation](RULES.md)

A las 19:10 llega una recuperación. ¿Cerrarías el caso? La impresora la registró a las 19:01 y después volvió a pedir rollo. Programé una mesa de práctica que muestra las dos horas y deja recorrer el turno minuto a minuto.

![Mesa de relevo con la secuencia de señales de una impresora](preview.jpg)

## Reproduce el relevo

1. A las **19:10**, mira el rollo de A1. Alterna entre orden de llegada y de lectura. Las alertas de 19:03 y 19:08 llegaron antes que la recuperación de 19:01. Se puede evaluar una visita. Pulsa **Proponer relevo**. A conserva el caso.
2. Avanza a las **19:11**. La repetición de E12 deja vigente la propuesta.
3. A las **19:12**, la recuperación E19 de las 19:06 interrumpe la serie. Solo queda la alerta de 19:08. La propuesta se anula para que B lea la evidencia actual.
4. A las **19:13**, E22 completa otra serie. Propón el cambio y pulsa **Aceptar como B**. Guarda la nota y el registro. El JSON contiene cuatro movimientos de A1, termina en la revisión 6 y muestra que B recibió el caso.
5. [Prueba el enlace de D4 a las 19:16](https://erickhdez616.github.io/relevo-de-alertas/?minute=16&case=D4%2FLINK). ¿Por qué la última entrega volvería a abrir un caso ya recuperado?

Adelantar recorre los minutos intermedios. Retroceder, recargar o reiniciar abre una práctica nueva. Los enlaces fijan el minuto y la selección. Las acciones de un turno se quedan en memoria hasta guardar su copia local.

## Qué medí

El turno de ejemplo tiene **36 entregas**. Al corte final hay 30 utilizables, tres repeticiones, una entrega sin equipo y dos con un identificador en disputa. Además hay lecturas válidas que se contradicen al mismo minuto. Las separé de los problemas de formato.

Comparé la reconstrucción en JavaScript con una referencia independiente en Python. Coincidieron en las **15,360 combinaciones** de cinco lecturas binarias, todos sus órdenes de llegada y cuatro momentos de consulta. Usar solo la última entrega habría cerrado 3,072 casos abiertos y dejado abiertos 3,072 recuperados. Repetir el primer paquete de cada combinación mantuvo intacta la evidencia de la decisión.

Las proporciones dependen del diseño exhaustivo de este ejercicio. Para estimar un impacto real habría que contrastar los criterios con el equipo responsable, medir la distribución real de retrasos y revisar casos cerrados con evidencia independiente.

## Run locally

With Node.js 22+ and Python 3.10+ on your path, run these commands from the project root. No package install, access keys or external service required.

```sh
node --test
python verify/check.py
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [the English desk](http://127.0.0.1:8000/?lang=en). Compare **By receipt** with **By reading**. Select A1's roll at 19:10, request a handoff and advance through 19:11 and 19:12. A replay preserves the request. A delayed recovery splits the run, so B must see a fresh proposal. At 19:13, request again and accept as B. Save the JSON to inspect the four actions and their revisions. Moving back in time resets the exercise.

## How it works

- [Input](docs/data.js) supplies a fictional shift. [The engine](docs/engine.js) checks the cutoff, groups readings by printer and channel and derives the next step. [The interface](docs/workspace.js) renders the queue and exports one ticket.
- [Tests](test/engine.test.js) cover boundaries, mixed identifiers, handoff revisions and stale notes. [The Python comparison](verify/check.py) drives [the JavaScript replay](verify/replay.mjs) over 15,360 cases. The observed-time rule agreed with the reference in every case. Reading the last arrival alone produced 3,072 false closures and 3,072 false open states.
- The exercise gives equal weight to all arrival orders. Those counts describe the test grid. The sample provides no estimate of real-world error rates.

Proyecto personal creado con asistencia de IA y datos sintéticos. Las reglas y los turnos son ficticios. Todo ocurre en una pestaña. No se controlan equipos, no se asignan técnicos y no hay autenticación entre operadores.

Personal project built with AI assistance and fictional data. Recommendations are deterministic. Both desks share one browser session. No real ticket, service request or hardware action is created.
