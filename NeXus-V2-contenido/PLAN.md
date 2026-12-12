# Plan: tu propia app (fork de Orca + artefactos estilo Traycer + E-Design dentro)

Versión 1 · 27-nov-2026 · Solo plan: no hay nada construido, instalado, bifurcado ni subido.
Nombre de la app: PENDIENTE (lo eliges tú). No puede llamarse Orca, Traycer ni ArtCraft.

Guardado el 28-nov-2026 para consultarlo. No ejecutar hasta que Ist lo diga. Hay más cosas que contar antes de construir.

## 0. Condición de arranque

- 28-nov-2026: la regla de «nada sin OK» queda anulada. Se construye directo. Si algo no gusta, se cambia después.
- ECOS primero sigue siendo el contexto de Ist, pero no bloquea este repo.
- Crear el repo, instalar o gastar sigue pasando por NeXus cuando haga falta.
- No reinventar la app ni escribir una copia interpretada. Se coge el repo de Orca tal cual y se tunea: quitar Stably, diseño, y añadir lo pedido. Reinterpretarlo deja fuera piezas importantes. Esto no se negocia.
- Trabajar con los bots que ya existen en este Mac. NeXus y Fhather no son de desarrollo: no usarlos para construir. Del resto (Dev.sr, Builder, Sentinel, QA bot, UI-Pro, Security check, Pull request review, Bug investigation, Dependency updates, Unreviewed agent work, Workspace cleanup) usar solo los que encajen en la tarea, no todos a la vez. No crear bots nuevos. Se les escribe con `orca orchestration send --to bot:<nombre>`.
- Cada fase sigue siendo una rama y un PR, pequeña.

## 1. Resumen en 6 líneas

1. Partimos de Orca, que ya trae bots, agentes en paralelo y una copia del código (worktree) para cada agente. Lo copiamos una vez y desde ahí va por su cuenta.
2. Le quitamos lo que habla con los servidores de Stably (telemetría, actualizaciones, nube) y le ponemos tu diseño, sin blur, glass ni sombras de texto.
3. Le añadimos artefactos como los de Traycer: tickets, planes, maquetas y animados, cada tipo con su color. Se meten unos dentro de otros como carpetas y puedes comentar en cualquier parte.
4. Metemos dentro tu E-Design (tu FigCraft modificado) troceado, para diseñar y editar esas maquetas.
5. De las novedades de Orca solo entra lo que tú elijas, una a una.
6. Fases cortas: una rama y un PR por pieza, Sentinel revisa, QA prueba y tú das el OK final a través de NeXus.

## 2. Lo comprobado (27-nov-2026)

Orca · https://github.com/stablyai/orca

- Licencia MIT. App de escritorio Electron + React en TypeScript. Enorme: unos 36.000 archivos.
- Bots, agentes en paralelo y worktrees ya existen.
- Su carpeta "artifacts" es para publicar en su nube, no son artefactos como los de Traycer.
- Habla con servidores de Stably: telemetría (unos 222 archivos), orca.dev/stably (unos 42) y relay del móvil.
- Rompe tu regla de diseño: 48 usos de blur o sombra de texto.

Traycer · https://github.com/traycerai/traycer

- Licencia MIT. OJO: su Host y su nube NO son abiertos. Sincronizar y colaborar en tiempo real lo haremos nosotros, en local.
- Artefactos: 7 tipos (plan, ticket, grupo, revisión, HTML interactivo, pizarra, archivo). Tickets y grupos con estado: Por hacer, En curso, Hecho.
- En disco: cada artefacto es una carpeta con index.md; un hijo es una subcarpeta; los comentarios van en .comments/. Un agente crea un artefacto escribiendo una carpeta.
- Comentarios anclados a texto, a un elemento HTML o a un punto de la pizarra; se responden, resuelven y reabren, con @menciones. Los agentes los leen y los atienden.
- Maquetas y animaciones son páginas HTML aisladas, con versiones. Sus tutoriales animados son vídeos mp4.

FigCraft original · https://github.com/storytold/figcraft

- Licencia MIT o Apache-2.0 a elegir. La marca ArtCraft NO es libre.
- Rust puro (egui/wgpu), partido en piezas. Ya tiene versión web (WebAssembly), CLI y servidor MCP para agentes.
- Exportar a vídeo: no aparece.

Tu E-Design · https://github.com/Dniel01/E-DeSign (privado)

- Misma doble licencia. main en d4bfe70b (iPad hito 1).
- La rama feat/figcraft-v0.17.0 está solo en el Mac, sin subir.
- PENDIENTE: ruta exacta en el Mac mini (preguntar a NeXus).

## 3. Arquitectura

TU APP (Electron, TypeScript)

- Núcleo Orca (ya existe): bots, agentes en paralelo, un worktree por agente, terminal y chat.
- Artefactos (nuevo, idea de Traycer): árbol anidado, tipos con color, editor de planes, comentarios anclados, maquetas HTML y animadas. Los agentes leen y escriben artefactos.
- Los artefactos no van en la barra izquierda. Un botón Artifacts abre un panel a la derecha. Ahí, «Este proyecto» enseña solo los de la rama abierta; «Todos» los enseña clasificados por proyecto.
- Diseño (E-Design troceado): panel con el motor en WebAssembly + proceso aparte (CLI/MCP) para que los agentes editen y exporten.
- Disco local: `<proyecto>/.artefactos/<carpeta>/index.md`, con `.comments/`, `hijos/` y `maqueta.figcraft`.
- Sin nube de Stably ni de Traycer. Origin manda y GitHub es espejo.

Tipos y colores (propuesta, tú eliges):

| Tipo             | Para qué                     | Color    |
| ---------------- | ---------------------------- | -------- |
| Plan / Documento | planes, decisiones           | azul     |
| Ticket           | una tarea, con estado        | naranja  |
| Grupo            | junta tickets y planes       | morado   |
| Revisión         | lo que dicen Sentinel o QA   | rojo     |
| Maqueta          | pantalla interactiva         | verde    |
| Animado          | tutorial o demo que se mueve | amarillo |
| Archivo          | PDF, imagen, vídeo           | gris     |

Cómo meter E-Design (Rust) en la app:

| Camino                      | Ventaja                                    | Pega                                                             |
| --------------------------- | ------------------------------------------ | ---------------------------------------------------------------- |
| A. WebAssembly en un panel  | se ve dentro; reutiliza figcraft-web       | más lento con archivos grandes; aspecto distinto; tope de tamaño |
| B. Proceso aparte (CLI/MCP) | velocidad completa; los agentes lo manejan | abre su propia ventana                                           |
| C. Reescribir en TypeScript | todo igual de aspecto                      | meses; perdemos el motor Rust y el iPad                          |

Recomendación: A + B. Se decide con una prueba medida (fase 6a) antes de construir.

## 4. Qué sale de cada sitio

- De Orca: todo el armazón (app, bots, agentes en paralelo, worktrees, terminal, chat, comprobaciones).
- Se quita de Orca: telemetría, actualizaciones de Stably, publicar en su nube, relay del móvil (apagado de entrada), su nombre y su logo.
- De Traycer (con su aviso MIT): formato en disco, tipos y estados, anclaje de comentarios, extensiones del editor (TipTap), bloques wireframe y el flujo plan → tickets → construir → revisar.
- NO viene de Traycer: Host, sincronización ni colaboración en la nube.
- De tu E-Design, por piezas: doc, engine, render, layout, text, geom, pathops, svg, format, mcp y lo necesario de ui-egui, con tus cambios (flechas ↩, logo, icono, tema oscuro, bloques 1–3, S4, limpieza). Fuera al principio: collab y plugins. El iPad, más adelante.

## 5. Fases (cada una con entregable y prueba)

Fase 0 · Preparar (sin código)

- Tu OK para salir de ECOS, nombre de la app, ruta de E-Design (NeXus), inventario de solo lectura de qué partes de Orca dependen de Stably, hoja de decisiones de una página.
- Bien si: lees la página y dices «sí» o «cambia esto».

Fase 1 · Copia limpia de Orca

- Repo en Origin + espejo GitHub (con tu OK), copia congelada, tu nombre e icono, telemetría y nube apagadas, arranca en el Mac mini.
- Bien si: 3 agentes a la vez, cada uno en su worktree, terminan; cero conexiones a Stably; avisos de licencia dentro.

Fase 2 · Tu diseño

- Fuera los 48 blur/sombras, regla automática que rechaza blur, glass y text-shadow, tus colores.
- Bien si: regla en verde y capturas a 1440 y 390 sin efectos prohibidos.

Fase 3 · Artefactos básicos

- Panel con árbol anidado (arrastrar para mover), 7 tipos con color, editor de planes, tickets con estado, formato en disco.
- Bien si: un agente convierte un plan en 5 tickets anidados que salen solos, y siguen ahí al reabrir.

Fase 4 · Comentarios

- Hilos anclados, responder/resolver/reabrir, «Pide al agente que atienda los comentarios».
- Bien si: dejas 3 comentarios, el agente cambia el texto y los resuelve.

Fase 5 · Maquetas interactivas y animadas

- Artefactos HTML aislados con versiones, wireframes en planes, comentarios sobre la maqueta, tipo «Animado» y tutorial automático de novedades.
- Bien si: abres el tutorial de la última versión y ves el botón nuevo animado, sin blur.

Fase 6 · E-Design dentro, por piezas

- 6a. Prueba WebAssembly vs proceso aparte, con números.
- 6b. Ver una maqueta .figcraft dentro de un artefacto.
- 6c. Editar dentro con tu tema, flechas y bloques.
- 6d. Los agentes editan por MCP/CLI.
- 6e. Exportar a PNG/SVG/HTML como hijo de la maqueta y comentar en la pizarra.

Fase 7 · Extras, uno a uno y con su OK

- Maquetas con animaciones, giros 360° y sonido; exportar a vídeo (PENDIENTE estudiar); iPad.

Siempre · Novedades de Orca a la carta

- Una vez al mes, lista corta con su riesgo; tú eliges; cada una en su PR.

## 6. Cómo trabaja el equipo

- Dev.sr escribe un encargo corto por pieza.
- Claude Code planifica y construye (Composer si no hay crédito), en un worktree del Mac mini.
- Sentinel revisa el SHA exacto: una revisión y una ronda de arreglos por PR.
- QA prueba solo mirando, con capturas.
- Tú das el OK de merge, instalación o gasto vía NeXus.
- Origin manda, GitHub espejo. Sin force, merge commit. Secretos nunca en el chat.

## 7. Cómo evitar que se disperse

1. Una fase a la vez.
2. Una rama y un PR por pieza, pequeño y con prueba.
3. Lista cerrada por fase; lo demás a «después».
4. Solo entran novedades de Orca que tú elijas.
5. Tope de gasto por fase, acordado con NeXus.
6. Si una fase pasa del doble de lo previsto, se para y se te pregunta.

## 8. Riesgos

| Riesgo                      | Qué pasa                                       | Cómo lo tapamos                                    |
| --------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| Sin upstream                | perdemos arreglos de seguridad de Orca         | revisión mensual; los de seguridad siempre entran  |
| Tamaño                      | 36.000 archivos                                | inventario en fase 0; tocar lo mínimo              |
| Nube cerrada de Traycer     | sin colaboración en tiempo real                | todo local                                         |
| Bots que dependen de Stably | Slack, Linear o móvil pueden necesitar su nube | PENDIENTE: se confirma en fase 0                   |
| Licencias                   | MIT y Apache obligan a mantener avisos         | archivo de avisos desde fase 1; Sentinel lo revisa |
| Marcas                      | ArtCraft protegida; Orca y Traycer PENDIENTE   | nombre y logo propios                              |
| Rust en Electron            | más lento, aspecto distinto                    | prueba 6a; plan B proceso aparte                   |
| Cuota y tokens              | proyecto largo                                 | tope por fase; noche ≤ 70 %                        |
| Choque con ECOS             | quitarle tiempo                                | ECOS primero                                       |

## 9. Por dónde empezar

1. Dices «OK, arranca la fase 0» y si va antes o después de lo que queda de ECOS.
2. NeXus confirma la ruta de E-Design y tú eliges nombre.
3. Dev.sr manda el inventario de Orca (solo lectura, sin instalar) y te trae una página.

## 10. PENDIENTE

- Nombre de la app.
- Ruta de E-Design en el Mac mini.
- Qué partes de Orca necesitan la nube de Stably.
- Marcas Orca y Traycer.
- Exportar animaciones a vídeo.
- Colores de cada tipo.
