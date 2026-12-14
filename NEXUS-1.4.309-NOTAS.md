# NeXus-Orca sobre Orca 1.4.309 — notas

Rama: `nexus/actualizacion-orca-1.4.309` (carpeta `nexus-orca-1.4.309`).
Base: `c6e0d082098` (lo último guardado en `nexus-bots-obligatorios`, 14 dic 2026) + `v1.4.309` de Orca, unidos con merge.

## Choques resueltos (30 archivos)

| Archivo | Cómo quedó |
| --- | --- |
| `package.json` | versión 1.4.309 |
| `src/renderer/src/main.tsx` | lo de Orca (quitó `react-grab`); se borró `react-grab-agent-notes.ts`, que se quedaba sin paquete (era solo de desarrollo) |
| `src/main/window/dashboard-popout-window.ts`, `src/main/startup/preview-protocol-handlers.ts`, `src/main/claude/structured/launch/claude-bot-session-options.ts` | los dos imports |
| `src/shared/settings/global-settings-types.ts` | comentario nuestro (escribir mientras trabaja) |
| `src/shared/bot-roster.ts` | Discord de Orca + jefes de equipo nuestros |
| `src/main/bots/bot-session-instructions.ts` | firma nueva de Orca + reglas ligeras/equipo nuestras |
| `src/main/acp/launch/acp-visuals-instructions.ts` | funciones nuevas de Orca (`canLoadAcpVisuals`, `acpVisualsLaunch`, colocación opcional) + reglas de reparto nuestras |
| `.../messaging/bot-request-outcome.ts` | aplazamiento por correo pendiente de Orca + informe al terminar nuestro |
| `.../messaging/bot-request-sender-notice.ts` | imports de Orca + `botRequestReportText` |
| `mobile/.../use-mobile-structured-send-with-outcome.ts` | cuerpo de envío nuevo de Orca; se borró nuestro `mobile-structured-send-wire-body.ts` (Orca hizo lo mismo) |
| `NativeChatComposerActions.tsx` | Parar al lado de Enviar (nuestro) con los estilos nuevos `composer-primary`/`composer-secondary` |
| `native-chat-structured-composer-dispatch.ts` | cambio de modo de Orca + envío durante el trabajo (nuestro) |
| `use-native-chat-structured-composer-send.ts` | ref de modo de Orca + envío E-DeSign nuestro |
| `use-structured-agent-session-sends.ts` | `structuredAgentSessionSendWire` de Orca alimentado con nuestra regla de “no hace cola” |
| `SidebarBotsSection.tsx`, `BotSidebarOptionsMenu.tsx`, `BotSidebarListed.tsx` | carpetas y fijados nuestros + orden por actividad, vista previa con teclado y menú de cabecera de Orca |
| `sidebar-header-actions.tsx` | versión de Orca (es la misma función que teníamos copiada) |
| `maquetas.md` (guía y stub) | lo nuestro |
| i18n (9 JSON) | unión por clave: lo nuevo de Orca + lo nuestro; si los dos cambiaron el mismo texto, gana el nuestro (no hubo ninguno) |

## Cierre automático de chats de bots

Orca ahora cierra solo un chat lateral de bot tras 7 días quieto, o cuando terminó su tarea y está ocioso. Ya respetaba trabajadores activos, peticiones abiertas, correo sin leer y automatizaciones. Añadido (`src/main/bots/nexus-side-chat-keep.ts`):

- No se cierra nunca un chat que **repartió trabajo a otro bot** (como hace Dev.sr) ni el que **lo recibió**.
- No se cierra un chat que **vigila un pull request abierto** (ni fusionado ni cerrado).
- Si no se puede leer el registro, el chat se queda (cerrar es lo que no se deshace).
- Vale para los tres caminos: chat terminado, chat quieto 7 días y huérfanos de bots borrados.

Borrar un bot sigue haciendo lo de Orca (es una orden explícita del dueño).

## Modelo y esfuerzo por bot

Orca guarda modelo y esfuerzo por bot (`bot.launch`) y los registra en cada trabajador. A Dev.sr se le añadió la regla: cada bot trabaja con el modelo que le puso su dueño, no lo cambia; un trabajador suyo usa su propio modelo salvo que la pieza pida otro.

**Propuesta, no aplicada** (cambia la configuración de `~/.orca`, que no se tocó). Cuando lo apruebes, con la app nueva abierta:

```bash
orca bot set --bot Dev.sr --model <modelo-fuerte> --effort high
```

```bash
orca bot set --bot Builder --model <modelo-de-código> --effort medium
```

```bash
orca bot set --bot UI-Pro --model <modelo-de-diseño> --effort medium
```

Los revisores (Sentinel, QA bot, Security check, Pull request review) pueden ir con un modelo más barato y `--effort low`.

## Pruebas

- Tipos: sin errores.
- Lint (oxlint) en `src`: sin errores. Siete archivos superan el límite de líneas por mezclar Orca y NeXus; llevan una excepción con su porqué.
- Pruebas de bots, ACP, chat, barra lateral, mensajería e i18n: todas pasan.
- Pruebas del redactor de chat de `mobile/`: pasan (se instalaron sus dependencias en esta carpeta para construir la app).
- Controles “ratchet” que ya fallaban antes en NeXus (no los causa esta unión): `packaged-renderer-protocol.ts`, `preview-protocol-handlers.ts`, `ArtifactsPanel.tsx`.
