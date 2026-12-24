# Reglas del ejercicio · Decision rules

## De la entrega al caso

Cada fila tiene un minuto de recepción `rx`, un minuto observado `at`, identificador `id`, equipo `unit`, canal `line` y valor `value`. Un minuto es un entero entre 0 y 59 dentro de la misma hora ficticia. Se usa la posición en el lote para desempatar llegadas simultáneas.

1. Sin minuto de recepción válido se rechaza la reconstrucción completa. Con un corte válido, solo entran entregas recibidas hasta ese minuto, inclusive.
2. Una fila incompleta, una lectura del futuro o un valor fuera del vocabulario se aparta. Una fila inválida no participa en la comparación de identificadores.
3. Un mismo identificador puede repetirse si coinciden minuto observado, equipo, canal y valor. Se usa la primera copia. Si varía ese contenido, todas las versiones del identificador quedan en conflicto y **cada caso afectado** va a revisión. A las 19:11 E18 afecta a G7 y H8.
4. Dentro de equipo y canal se ordena por lectura. Dos valores incompatibles en el mismo minuto activan revisión aun si después llega una recuperación. Véase F6 a las 19:10 o E5 a las 19:18. La simulación conserva la duda histórica hasta corregir el origen.
5. Si la lectura más reciente es `UP`, el caso queda recuperado. Una recuperación antigua no garantiza que el equipo siga funcionando. Para cualquier decisión real faltaría confirmar la vigencia de toda la telemetría.
6. En una serie abierta se cuentan minutos de alerta distintos posteriores a la última recuperación. Si la alerta más reciente tiene **más de seis minutos**, se pide otra lectura. Si tiene seis minutos o menos, una separación de **al menos tres** entre la primera y la última permite evaluar una visita. En otro caso se observa.

El orden visual es revisión, evaluación de visita, lectura reciente, observación y recuperación. Cada categoría usa la clave del caso para desempatar. La prioridad es pedagógica y una persona conserva la decisión final.

## Quién conserva el caso

Proponer (`offer`) mantiene la responsabilidad de A. A puede retirar (`withdraw`) mientras B no haya aceptado (`accept`). El cambio aceptado queda a cargo de B en ese recorrido. Una modificación de estado, motivo o evidencia cambia la revisión. Si había una propuesta pendiente, el movimiento `void` la cancela. Una copia idéntica no modifica la evidencia. Una acción contra una revisión anterior falla. No se puede traspasar un caso recuperado.

| Minuto | Acción en A1, rollo | Revisión resultante | Responsable |
| --- | --- | ---: | --- |
| 10 | Inicio en el minuto 10 | 1 | A |
| 10 | Proponer | 2 | A |
| 11 | E12 repetido | 2 | A |
| 12 | E19 anula la propuesta | 3 | A |
| 13 | E22 cambia la serie | 4 | A |
| 13 | Proponer | 5 | A |
| 13 | Aceptar | 6 | B |

Al guardar un caso, el JSON conserva la nota, el detalle de ese caso y sus movimientos de relevo. No equivale a la bitácora completa del turno. El historial de movimientos solo incluye acciones y anulaciones, de ahí el salto entre las revisiones 3 y 5.

## Independent check

Each combination starts with five observed values at minutes 0, 1, 3, 4 and 8. A value is either `UP` or `ALERT`. Each of the 120 permutations assigns those observations to receipt slots 8 through 12. All five readings have arrived at each cutoff (12, 13, 14 and 15). The independent reference walks the original sequence backwards until recovery. The browser implementation only sees the delivered packets.

| State | Cases | Meaning in this exercise |
| --- | ---: | --- |
| clear | 7,680 | Latest observed value shows recovery |
| watch | 2,880 | A fresh alert needs more evidence |
| refresh | 1,920 | Newest alert is over six minutes old |
| visit | 2,880 | A human can assess a visit |
| total | 15,360 | 32 binary sequences × 120 arrival orders × 4 cutoffs |

For the binary comparison, watch, refresh and visit all count as open. The last arrival can disagree with the latest observation only when they are different packets. That happens in four of five orders by final position. Of those, one quarter have a recovery delivered last and an alert observed last. The reverse accounts for another quarter. This gives 3,072 errors in each direction. Repeating the first delivered packet at the cutoff is a separate invariant check within every case.

The grid excludes invalid packets, conflicting IDs and ties in observation time. The shift timeline and unit tests cover examples of those conditions separately. A real service would also need clock normalization, authenticated operators, durable storage, concurrency control, channel-specific thresholds and an explicit way to resolve disputed observations. This demo does not evaluate those capabilities.
