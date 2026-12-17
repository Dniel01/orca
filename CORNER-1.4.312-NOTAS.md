# Corner con Orca 1.4.312

- **Base:** `nexus/jefes-de-grupo`. La Corner instalada es `89f633ceecd`; después se sumaron sus tres commits posteriores (hasta `be1e72c7634`).
- **Unión:** tag `v1.4.312` con merge. 59 archivos en conflicto, conservando las dos partes.

## Decisiones

| Tema | Cómo queda |
|---|---|
| Barra lateral | Manda la de Corner: jefes, proyectos por bot, ramas plegables. |
| App rail y Activity Center | Apagados. Se encienden en Settings > Experimental. Interruptor: `CORNER_OFFERS_APP_RAIL` en `src/shared/corner/corner-feature-defaults.ts`. |
| Telegram | Oculto. El código sigue ahí; `ORCA_TELEGRAM_CONNECTOR=1` lo enciende. |
| Navegador lateral | Orca ahora guarda las pestañas del centro desde el proceso principal. Las de la derecha tienen campo propio, `dockedBrowserTabsByWorktree`; las antiguas se trasladan solas al abrir. |
| Seguimientos a un bot ocupado | Se mantiene el de Corner: el texto entra en el trabajo en marcha. Con adjuntos, va a la cola de Orca. |
| Desenfoque | Sigue prohibido por la regla general de `main.css`; dos superficies nuevas de Orca pasan a fondo sólido. |

## Pruebas que ya fallan en Orca 1.4.312 sin tocar

- `structured-agent-launch-support.test.ts` (2)
- `v52-fork-upgrade.test.ts` (1)
