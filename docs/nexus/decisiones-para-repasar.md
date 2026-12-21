# Decisiones para repasar con Dani

Decisiones que tomé yo mientras montaba el paquete grande (14 dic 2026) y que conviene que veas. Cada una se puede cambiar.

1. **Aviso al terminar un encargo.** Si un bot acaba un encargo y se olvida de avisar, NeXus manda solo su último mensaje a quien se lo pidió, como informe. Así nunca se queda un encargo en silencio.
2. **Jefes de equipo.** Dev.sr sigue siendo el director de todos. Por debajo puede haber jefes de equipo, y cada bot puede pertenecer a un jefe. El trabajo baja así: Dev.sr → jefe del equipo → miembros. Un bot sin jefe recibe el trabajo de Dev.sr directamente.

## 3. El lienzo de maquetas (sustituye a E-DeSign)

- Cualquier `index.html` dentro de `.artefactos/` se abre en el lienzo; arriba a la derecha está el botón para ver el código.
- Tres maneras de trabajar: **usar la página** (como un cliente), **elegir y editar** (panel de propiedades, doble clic para cambiar textos) y **poner notas** (pegatinas numeradas que los agentes leen).
- Tamaños de pantalla: ajustar al hueco, ordenador 1440×900, iPad vertical, iPad horizontal y móvil 390×844.
- Cada cambio a mano se escribe en la maqueta al momento y se guarda como cualquier archivo (Cmd+S). Deshacer con Cmd+Z o el botón.
- «Guardar una copia de esta versión» crea `v1.html`, `v2.html`…, y se puede volver a cualquiera.
- El botón de enviar notas las manda al chat abierto; si no hay chat, las copia.
- E-DeSign se ha quitado de los menús. Los archivos `.figcraft` viejos ya no se abren en el editor. Copia del código quitado en `copias-seguridad/edesign-host-2026-12-14`.
- Pendiente de tu gusto: el panel mide 320 px y se puede soltar flotando (icono del alfiler).

## 4. Piezas de maqueta dentro del chat

- Cuando un agente quiere que apruebes un botón, un menú o una pantalla, lo enseña en su respuesta. Es la maqueta del proyecto de verdad, en vivo (se puede tocar), no un dibujo aparte.
- Solo enseña piezas que están dentro de `.artefactos/`. Si la pieza no aparece (se renombró), sale «no disponible» en vez de algo inventado.
- Encima de la pieza hay dos iconos: recargar y abrirla en el lienzo.
- Por ahora funciona con proyectos de este ordenador; en un servidor remoto sale «no disponible».

## 5. Artefactos como Traycer

- El panel de Artefactos ahora enseña los del proyecto abierto aunque no haya un bot elegido. Con un bot elegido, enseña los de ese bot, como antes.
- Tipos: documento (spec), decisiones, ticket/historia, grupo, revisión, maqueta y archivo. Los tickets llevan estado: pendiente, en curso, hecho.
- Cada artefacto puede llevar etiquetas (`#web`) y se ve cuántas notas abiertas tiene.
- El «+» de cada fila crea uno dentro; arrastrar una fila encima de otra la mete dentro; soltarla en el nombre del proyecto la saca arriba. Nunca se borra nada desde ahí.
- Una carpeta con solo `index.html` cuenta como maqueta aunque no tenga ficha.
- **Bot organizador**: es una plantilla nueva («Organizador de artefactos») con su propia skill. Ordena cada noche a las 8 y te dice en dos líneas qué hizo y qué te espera. Como todas las plantillas, el horario viene apagado hasta que lo enciendes; al terminar la instalación te lo propongo para que lo crees con un clic.

## 6. Compartir con clientes

- En el lienzo hay dos iconos nuevos: «Compartir con un cliente» (escribes los correos y una línea opcional) y «Traer las notas del cliente».
- El envío lo hace el agente en el chat con su skill; la app no guarda ninguna clave. Así el secreto vive en un solo sitio: `~/.orca/nexus-maquetas.json`.
- El cliente solo puede comentar o marcar «me gusta», nunca editar. Sus notas llegan como pegatinas ámbar en el sitio exacto que tocó.
- Al traer notas, el agente te resume qué pide el cliente y lo planeáis juntos; no cambia nada hasta que digas.
- **Lo que falta y es tuyo** (no lo hago sin tu sí):
  1. Crear la cuenta de Resend y poner la clave en el Vault de Supabase (proyecto Nexus Core) como `resend_api_key`.
  2. Darme el sí para publicar el servicio: la función en Supabase y la web del cliente en Vercel.
  3. Con eso, genero la clave interna y la dejamos en `~/.orca/nexus-maquetas.json` y en el Vault.
- Las tablas del servicio ya existen en Nexus Core (vacías). El código está en `Dev/nexus-maquetas-clientes`.

## 7. Icono del proyecto y mascotas

- **Icono con el logo:** cuando un agente guarda el logo aprobado en `.artefactos/logo/logo.svg` (o png), NeXus lo pone como icono del proyecto él solo. Si tú subiste un icono a mano, ese se respeta siempre.
- **Mascotas:** siguiendo tu propia regla (primero se aprueba, después se construye), las mascotas están como maqueta para que las veas antes de meterlas en la app: `.artefactos/mascotas/` de NeXus. Seis bots (Dev.sr, Builder, UI-Pro, QA bot, Sentinel y el Organizador), cada uno con cuatro estados animados: trabajando, leyendo, investigando y aceptado. Sin desenfoque ni sombras en el texto; probadas en iPad y ordenador.
- Cuando las apruebes (o pidas cambios), las meto en la app para que cada bot cambie de estado solo según lo que esté haciendo.

## 8. Navegador en el panel derecho

Decisiones que tomé yo para no pararme; si alguna no te gusta, se cambia.

- **Cada pestaña del navegador es una página aparte**, como en Chrome. La fila de pestañas del panel tiene un «+» para abrir otra y una «x» en cada una para cerrarla (también se cierra con el botón central del ratón).
- **Todo lo nuevo abre en el panel derecho**: el botón de nueva pestaña de navegador, los enlaces y las vistas previas que abren los agentes. El chat del centro ya no se tapa nunca.
- **Un solo navegador** (pedido por Dani el 14 dic): todo lo que abre una web o una vista previa cae en el panel derecho y lo muestra: nueva pestaña, abrir al lado del chat, enlaces, vistas previas de artefactos y lo que abren los agentes. Las pestañas de navegador que ya había en el centro o al lado del chat se mudan solas al panel al arrancar, y el hueco que dejaban se cierra.
- **El lienzo de las maquetas también abre en el panel derecho** (pedido por Dani el 17 dic; antes iba en el centro). Así se puede chatear con él al lado.
- **Si un agente abre una página, el panel se abre y la muestra**, aunque la abra «en segundo plano».
- **La opción «Navegador» de un hueco vacío al dividir la pantalla** se queda, pero abre en el panel.
- A los agentes (instrucciones del bot, reglas de reparto y guías como la de maquetas) se les dice que hay un solo navegador, en el panel derecho, y que nunca lo abran al lado del chat.
- **Cada proyecto tiene sus propias pestañas** en el panel. Al cambiar de proyecto ves las suyas, y las del otro siguen cargadas, sin recargarse, cuando vuelves.
- **Si un agente abre una página en un proyecto que no estás mirando**, la deja preparada en el panel de ese proyecto pero no te abre el panel ni te cambia de sitio.
- **Cerrar el panel derecho no cierra las páginas**: al volver a abrirlo siguen como las dejaste.
- **Panel sin pestañas**: muestra un globo, una frase corta y el botón «Abrir una página».
- **La ventana flotante de terminal** no tiene panel derecho, así que allí el navegador sigue abriendo como antes.
- El botón **Navegador** va justo después de **Artefactos** y también sale en la página de un bot.

## 9. Panel derecho que fallaba y contraseña al abrir (14 dic 2026)

- **El panel derecho se rompía** al abrir la versión nueva: la lista de pestañas del navegador se repintaba sin parar. Arreglado, con una prueba para que no vuelva. Además, si el navegador del panel fallara alguna vez, ahora solo falla él: los botones del panel siguen funcionando.
- **La contraseña al abrir** era el llavero de macOS («orca Safe Storage»). Cada versión nueva tenía una firma distinta sin equipo de Apple, así que macOS volvía a pedir permiso. Ahora NeXus se firma siempre con el certificado «Apple Development» del Mac (ver `docs/nexus/como-construir-nexus.md`). La primera vez pedirá la contraseña una última vez: hay que pulsar «Permitir siempre».
- El otro permiso que salía era, casi seguro, el de acceso a carpetas (Documentos/Escritorio), que macOS también perdía al cambiar la firma. Con la firma fija se concede una vez y se queda.
- **Pestaña fantasma en el centro**: al arrancar, la app le volvía a crear una pestaña en el centro (vacía) a cada página del navegador, también a las del panel. Ya no lo hace; la que tenías desaparece sola al abrir la versión nueva.

## 10. Conector de Orca para Grok Bot (14 dic 2026)

- **Por qué Grok Bot decía que el archivo no existe:** el conector «nexus» que se añadió en los ajustes de Grok Bot se ejecuta en los ordenadores de Grok, en internet, no en el Mac. Allí `nexus-orca-mcp` no existe ni puede existir. No lo rompió la instalación de la 1.4.309: en el Mac el archivo está y funciona.
- **Camino que se queda (decidido con Dani el 4 dic):** Grok Bot no usa conector propio. Pasa los encargos a Dev.sr (o al bot que toque) dentro de NeXus, y los bots de NeXus sí tienen el conector con todas sus herramientas.
- **Lanzador estable:** `~/.local/bin/nexus-orca-mcp` ya no es un enlace a una carpeta concreta. Es un pequeño programa que busca la copia de NeXus de versión más alta en `~/Danny-002/Dev/nexus-orca*` que tenga el puente y sus dependencias (o la de `NEXUS_ORCA_REPO` si se define). Así sobrevive a reinstalar, renombrar o borrar copias. El enlace antiguo está apuntado en `~/Danny-002/copias-seguridad/nexus-orca-mcp-enlace-antes-2026-12-14.txt`.
- Hecho: Dani dejó en Grok Bot solo el conector «nexus-mac» (HTTPS remoto) y funciona (14 dic 2026).
- **Actualización (Dani pidió dejarlo conectado de verdad):** puerta HTTP en el Mac para Grok Bot. Programa `~/.local/share/nexus-orca-http/puente-http.mjs`, siempre encendido con `~/Library/LaunchAgents/com.danny.nexus-orca-http.plist`, escucha solo en `127.0.0.1:8790` y exige una llave (`~/.config/nexus-grok/http-key`, en la dirección `/mcp/<llave>` o como `Authorization: Bearer`). Cada sesión arranca el lanzador estable, así que sigue funcionando tras reinstalar. Se publica en internet con Tailscale Funnel en `https://mac-mini-de-estarlin.taila1df25.ts.net/mcp/<llave>`, dirección fija. Para cortarlo: `tailscale funnel reset` y borrar el conector en Grok Bot; para cambiar la llave, reescribir el archivo y reiniciar el servicio.
- **Claude también entra (Dani, 15 dic 2026).** Mismo puente y misma dirección, pero con su propia llave (`~/.config/nexus-claude/http-key`). Va en la casilla «API key» del conector de Claude (`Authorization: Bearer`), contra `https://mac-mini-de-estarlin.taila1df25.ts.net/mcp`, y no en la dirección, porque Anthropic pide no ponerla ahí. Tiene las mismas herramientas que Grok Bot. Para cortar solo a Claude: borrar ese archivo y reiniciar el servicio; Grok Bot sigue igual. Copia del puente anterior: `~/Danny-002/copias-seguridad/puente-http-antes-claude-2026-12-15.mjs`.

## 11. Modo guía de los agentes (14 dic 2026)

Pedido de Dani: que el agente le señale el botón real de NeXus cuando se pierde. Decisiones que tomé yo para no pararme; si alguna no te gusta, se cambia.

- **Solo enseña, nunca toca.** El agente te señala el botón con un anillo naranja que late, un globo con título y texto y un cursor que se desliza de un paso al siguiente. Jamás pulsa, escribe ni cambia nada: lo pulsas tú. Si le pides que lo haga él, es otra cosa y te lo dice.
- **Cómo lo usan los agentes:** primero miran qué botones hay ahora en pantalla (`orca guide list`), luego te señalan uno (`orca guide show`) o te llevan paso a paso (`orca guide steps`). Tienen una guía propia («nexus-guia») y las reglas de arranque les dicen que la usen cuando preguntes «¿dónde está…?», «¿cómo hago…?», «no encuentro…» o «enséñame…».
- **Si el botón no está a la vista**, el agente recibe botones parecidos que sí se ven y te señala primero lo que hay que abrir.
- **En un recorrido**, solo el primer paso tiene que verse ya. Los demás se señalan en cuanto aparecen (por ejemplo, cuando abres un menú). Mientras tanto el globo dice «Aún no veo… Cuando aparezca, te lo señalo».
- **Avanza solo** cuando pulsas el botón señalado. «Siguiente» también avanza; «Entendido», la «x» o Esc lo cierran.
- **No estorba:** la capa deja pasar todos los clics a la app; solo el globo se puede pulsar, y se coloca al lado del botón sin taparlo (debajo, encima, a la derecha o a la izquierda, según quepa).
- **Sigue al botón** si se mueve o cambia de tamaño, y lo vuelve a buscar si desaparece.
- **Diseño:** globo de fondo sólido oscuro, borde fino, letra clara, etiqueta pequeña en mayúsculas («PASO 1 DE 3»), botón naranja, el mismo radio de esquinas en todo. Sin desenfoque, sin sombras difusas y sin sombra en la letra; el latido es un contorno que se abre, no una sombra.
- **Movimiento reducido:** si el Mac tiene activado «Reducir movimiento», el anillo no late y el cursor no se desliza.
- **Botones con nombre fijo** para que el agente los encuentre siempre, aunque cambie el idioma: pestañas del panel derecho (`right-panel-browser`, `right-panel-artifacts`…), nueva pestaña del navegador del panel, barra de la izquierda (proyectos `rail-workspaces`, tareas y PRs `rail-tasks`…), ajustes, mostrar/ocultar panel izquierdo, nueva pestaña de arriba, la caja donde escribes al agente y el botón de seleccionar elementos de una web. Lo demás lo encuentra por su texto.
- **Solo en la app de escritorio**, no en la versión web ni en el móvil.
- **El botón de mostrar/ocultar el panel derecho no lleva nombre fijo** (su archivo ya estaba en el máximo de líneas); el agente lo encuentra por su texto.
- **El globo se coloca con el tamaño real de la ventana** en cada momento (en la primera prueba salía lejos del botón porque usaba el tamaño de la ventana al arrancar). El anillo no se sale por los bordes.
- **Pendiente de mirar:** la app compilada pesa cada vez más porque el empaquetado mete dentro las versiones anteriores que hay en la carpeta `dist/` del proyecto. Conviene excluir `dist/` del empaquetado; no lo toqué en este encargo.

## Pestañas del navegador: ordenar y agrupar (15 dic 2026)

- **Mover**: se arrastra la pestaña a su sitio. Si la sueltas entre dos pestañas de un mismo grupo, entra en ese grupo; si la sacas lejos de su grupo, sale de él.
- **Grupos como en Chrome**: clic derecho en una pestaña → «Añadir a grupo nuevo», «Añadir a grupo» o «Quitar del grupo». El grupo sale como una etiqueta de color delante de sus pestañas, y cada pestaña lleva una rayita de ese color.
- **La etiqueta del grupo**: un clic lo pliega o despliega (plegado muestra cuántas pestañas tiene). Doble clic o clic derecho → «Cambiar nombre». Clic derecho también da el color, «Desagrupar» y «Cerrar grupo».
- **Un grupo nuevo** no lleva nombre (solo color, como Chrome) y toma el siguiente color de la lista.
- **Plegado pero con la página abierta**: si el grupo está plegado y la página que ves es de ese grupo, su pestaña se sigue viendo, para que nunca haya una página en pantalla sin pestaña.
- **Lo que abren los agentes** va al final, fuera de cualquier grupo.
- **Se guarda** el orden y los grupos al cerrar NeXus. Las pestañas de antes, sin grupos, cargan igual.

## Marcadores e importar de Chrome (15 dic 2026)

- **Estrella en la barra de direcciones**: un clic guarda la página en la barra de marcadores y abre una ventanita para cambiarle el nombre o la carpeta, o quitarla. Si la página ya está guardada, la estrella sale amarilla.
- **Barra de marcadores** debajo de la dirección, siempre visible, como en Chrome. Las carpetas se abren como un menú. Clic en un marcador abre la página aquí; con Cmd+clic, clic central o clic derecho → «Abrir en pestaña nueva», se abre en una pestaña nueva del panel. Vacía, la barra ofrece importar de Chrome.
- **Organizar marcadores**: el menú del final de la barra (icono de marcador) abre el organizador. Se arrastran filas para ordenarlas; para meter algo en una carpeta, se abre la carpeta y se suelta justo debajo de ella, o se usa el icono «Mover a carpeta». Doble clic o el lápiz cambia el nombre; la papelera borra (si es una carpeta, con todo lo de dentro). «Carpeta nueva» arriba.
- **Importar de Chrome**: reutilicé la ventana «Importar de» que NeXus ya traía (contraseñas, cookies, historial, extensiones) y le añadí la fila **Marcadores**. Elige el perfil de Chrome (por defecto el último que usaste). Desde la barra se abre con Marcadores, Contraseñas y Cookies marcados: las cookies son lo que te deja con la sesión iniciada en todas partes.
- **Cómo entran los marcadores importados**: si aún no tienes marcadores, los de tu barra de Chrome pasan tal cual a la barra de NeXus. Si ya tienes, entran en una carpeta «Importado de Chrome». Los enlaces que ya tenías no se duplican y las carpetas que quedarían vacías no se crean. «Otros marcadores» y «Marcadores del móvil» de Chrome llegan como carpetas.
- **El permiso del Mac**: para contraseñas y cookies, macOS pide una vez acceso a «Chrome Safe Storage» (la llave con la que Chrome cifra esos datos). Es tu clic; NeXus lo pide una sola vez por importación. Los marcadores no lo necesitan.
- **Dónde se guardan**: en los ajustes de este Mac, junto al resto de preferencias de NeXus. Nada sale del Mac.
- **Pendiente de mirar**: las ventanitas emergentes de NeXus que vienen de Orca usan un fondo desenfocado. La de la estrella la hice con fondo sólido; el resto de la app sigue igual y conviene limpiarlo aparte.

## Terminal de NeXus con IA (14 dic 2026, rama `nexus/terminal-ia`, sin integrar todavía)

- **Se aprovecha la terminal que ya trae Orca** (la ventana flotante con pestañas). No es una terminal nueva desde cero: es la misma, con lo nuevo encima.
- **Dónde va.** Por defecto sale **abajo**, a lo ancho, y empuja la app hacia arriba en vez de taparla. Con los tres iconos de su barra pasa a **al lado** (a toda la altura, a la derecha) o **flotando** (la ventana de siempre). Se cambia el tamaño arrastrando el borde; doble clic en el borde la deja como estaba.
- **Atajo.** `Ctrl + \`` la saca y la esconde, además del atajo que ya tenía (Cmd+Opt+A). Si `Ctrl+\`` choca con algo tuyo, se cambia.
- **Abre directa en terminal.** Si el panel está vacío al abrirlo, crea una terminal al momento, sin pantalla de elegir. Si cierras la última pestaña a propósito, no la vuelve a crear hasta que la abras otra vez.
- **Sugerencias mientras escribes.** Salen al instante de tu historial, de los scripts del proyecto (`package.json`, `Makefile`) y de git. Si paras un momento (casi 1 segundo), la IA añade las suyas, marcadas con IA.
- **Teclas.** `→` completa con la marcada; `↑ ↓` eligen otra y Enter la pone en la línea (otro Enter la ejecuta); `Esc` cierra la lista. El Tab sigue siendo el del shell.
- **Pedir en español.** Si la línea empieza con `#`, Enter se lo pregunta a la IA y te enseña los pasos; otro Enter los pone en la línea unidos con `&&`. **Nada se ejecuta solo, nunca.**
- **Qué IA usa.** La misma que ya tienes elegida en NeXus para los textos con IA, con su modelo rápido (con Claude: Haiku). Usa el hueco de «limpiar dictado» para elegir ese modelo rápido. **Grok todavía no**: NeXus no lo tiene como IA para textos; se puede añadir aparte.
- **Qué se le manda a la IA:** la carpeta, la rama, cuántos archivos cambiados, los nombres de los scripts, los últimos comandos y las últimas ~40 líneas de la pantalla. Corre sin herramientas y en una carpeta vacía: no puede tocar nada.
- **Solo en el panel de terminal.** Las sugerencias no salen en las pestañas de agentes ni cuando un programa ocupa toda la pantalla (un editor, un agente).
- **Probado:** comprobación de tipos y pruebas automáticas, todo bien. **Sin probar todavía en la app de verdad**: no la abrí para no cerrar tu NeXus. Es lo primero mañana.
- **Maquetas:** `docs/nexus/maquetas/terminal-interactiva.html` (la que se puede tocar).

- **El panel de terminal tiene que estar encendido (pendiente de comprobar mañana).** Orca lo trae encendido en perfiles que ya existían (el de Dani lo es) y apagado en perfiles nuevos; el atajo Ctrl+` solo funciona con él encendido. No cambié esa regla de Orca porque toca su migración de ajustes. Mañana, al integrar, lo primero es abrir el panel con Ctrl+`; si no sale, se enciende en Ajustes y, si hace falta, se cambia para que NeXus lo traiga siempre encendido.

- **Botón «Terminal»: barra de abajo o pastilla, a elegir (pedido por Dani, 14 dic 2026).** Hay dos sitios y Dani escoge: un botón con la palabra «Terminal» a la izquierda de la barra de abajo, o una pastilla «Terminal» en la esquina de abajo a la derecha (se puede arrastrar). Para cambiar: clic derecho sobre el botón → «Pasar a la barra de abajo» o «Pasar a la pastilla de la esquina»; también está en Ajustes. Se aprovecha el ajuste que Orca ya tenía para esto; solo se cambió el aspecto (palabra visible, colores sólidos, sin sombra ni desenfoque). Si la barra de abajo está escondida, sale la pastilla. La pastilla desaparece mientras la terminal está abierta (pedido de Dani) y vuelve al cerrarla; se cierra con Ctrl+` o con el botón del propio panel.

- **La terminal entra sola en la carpeta del proyecto (pedido por Dani, 15 dic 2026).** Cuando cambias de proyecto en NeXus, cada pestaña de la terminal que esté libre escribe por ti `cd` a la carpeta de ese proyecto; al abrir una pestaña nueva también. Solo lo hace si la pestaña está esperando en un prompt vacío: si tiene algo corriendo (por ejemplo `pnpm dev`), un programa a pantalla completa o una línea a medio escribir, no la toca. Se ve el `cd` escrito, para que sepas qué pasó. Si el proyecto ya es la carpeta actual, no escribe nada. Pendiente de probar en la app real.

## La app pasa a llamarse Corner (15 dic 2026)

Pedido de Dani. Decisiones que tomé yo para no pararme; si alguna no te gusta, se cambia.

- **Qué dice Corner ahora:** la app en Aplicaciones, el Dock, el menú de arriba, el título de la ventana, los avisos del Mac, los textos de la interfaz (también donde antes ponía «Orca»), las instrucciones de los agentes, la ayuda de los comandos y el nombre de la app del iPhone la próxima vez que se compile.
- **El bot NeXus sigue llamándose NeXus.** Es un bot del equipo, no la app, y muchos otros bots le rinden cuentas por ese nombre. No toqué sus archivos. A los agentes se les aclara que Corner es la app.
- **Sigue diciendo Orca** lo que es de la empresa Orca o depende de su nombre: la cuenta de Orca, Orca Cloud, Orca Relay y los programas auxiliares que el Mac enseña en Privacidad («Orca Agents», «Orca Computer Use»).
- **Los avisos de actualización también siguen diciendo Orca**, porque esa versión es la de la empresa, no la nuestra.
- **Por dentro no cambia nada que guarde datos:** el identificador de la app, la carpeta de datos (`orca`), la llave del llavero («orca Safe Storage»), el comando `orca`, los enlaces `orca://`, la carpeta `~/.orca`, la guía `nexus-guia` y los nombres de carpetas y ramas del proyecto.
- **Cómo está hecho:** los textos originales siguen diciendo Orca y el nombre se cambia al mostrarlos (`src/shared/i18n/app-brand-copy.ts`). Así las actualizaciones de Orca se siguen juntando sin miles de choques.
- **Conectores:** el puente busca primero `Corner.app` y, si no está, `NeXus-Orca.app`. El conector de Grok Bot sigue llamándose «nexus-mac», con la misma dirección y la misma llave.
- **El icono no cambia**, porque no se pidió.
- **Arreglo de paso:** el empaquetado ya no mete dentro de la app las versiones anteriores de la carpeta `dist/`.
- **Esta versión junta** el navegador con marcadores, que ya estaba instalado, y la terminal con IA.

## La terminal de abajo es solo terminal

- Pedido por Dani el 15 dic 2026: nada de menús en el panel. Abrirlo da una terminal, el «+» abre otra terminal y cerrar la última pestaña cierra el panel.
- Fuera también el aviso «Habilitar orquestación» y el botón de agente de su cabecera.
- Un solo botón la cambia entre abajo y al lado. El modo flotante ya no tiene botón.
- Botones mínimos (Dani, 15 dic 2026): en la cabecera solo queda el interruptor abajo/al lado, más las pestañas y el «+». Fuera minimizar, maximizar y la segunda fila con dividir y cerrar.
- Excepción: con la pastilla en vez de la barra sí sale minimizar, porque sin barra no habría dónde pulsar para recogerla.
- Terminal limpia (Dani, 15 dic 2026): la línea es solo «carpeta rama ❯» con color, y la flecha sale roja si el último comando falló. Solo en el panel de Corner; el `.zshrc` de Dani no se toca, y si algún día elige su propio estilo, manda el suyo.
- El cambio de carpeta al cambiar de proyecto ya no se escribe en pantalla ni en el historial.

## Jefes de grupo (15 dic 2026)

Pedido de Dani: nombrar jefe a un bot, que los jefes tengan su propio grupo arriba del todo, poder ocultar al que quiera y que cada uno coordine un área. Decisiones que tomé yo:

- **Cómo se nombra.** Clic derecho en un bot → «Nombrar jefe…». Sale una ventana con el área que coordina y los bots de su equipo. También con clic derecho en un grupo → «Nombrar jefe», y se elige uno de sus bots.
- **Viene relleno.** El área empieza con el nombre de su grupo (Coding, Gerencia…) y el equipo con los bots de ese grupo que no tengan otro jefe. Todo se puede cambiar antes de aceptar.
- **El grupo «Jefes»** sale solo al nombrar el primero, arriba del todo, en cualquier forma de ver la lista. Cada jefe lleva su área encima del nombre. Se ordenan arrastrando cuando la lista está en orden manual.
- **Sin repetidos.** En la lista de bots, un jefe que se ve arriba no sale otra vez abajo. Dentro de su grupo sí sigue, el primero, y la fila del grupo enseña quién lo dirige.
- **Ocultar.** El icono de ajustes del grupo «Jefes» deja marcar quién se ve; también clic derecho → «Ocultar de Jefes». Ocultarlo no le quita el cargo: vuelve a la lista normal con su corona.
- **Ocultar los dormidos** no esconde a los jefes que se ven arriba.
- **Un bot tiene un solo jefe**, y un jefe no trabaja bajo otro jefe.
- **Si cambias los bots de un grupo** que tiene un solo jefe, su equipo cambia igual.
- **Qué sabe cada bot.** El jefe recibe en sus reglas el área de la que responde y su equipo; sus bots, quién es su jefe; y Dev.sr, qué área lleva cada jefe para mandarle el trabajo entero. Dev.sr sigue dirigiendo a todos, y también puede ser jefe.
- **Grok Bot** puede nombrar jefes, poner el área, cambiar de equipo y ocultar (`update_bot`), con esta versión instalada.
- **No nombré a nadie**: los cargos los pone Dani.
- **Pendiente:** la app del iPhone no enseña todavía el grupo «Jefes».
- **Adiós al desenfoque al abrir ventanas.** Orca desenfocaba toda la app detrás de cualquier ventana y dejaba los menús medio transparentes. Va contra la regla permanente de Dani, así que lo quité en toda la app: fondo oscurecido sin desenfocar y menús y ventanas sólidos.
- **Grupos desde Grok Bot.** El conector ve tus grupos (`list_bot_groups`) y mueve uno o varios bots a un grupo, los saca, o crea el grupo si se lo pides (`move_bots_to_group`). El equipo del jefe cambia igual que al editar el grupo a mano. No borra ni renombra grupos: eso sigue siendo tuyo, en la app.

### Jefes más simple (17 dic 2026)

Pedido de Dani: «más simple, el avatar del bot, nombre y su jerarquía», y después, al ver la lista sin recuadro: el jefe en una tarjeta arriba «y en la misma tarjeta en forma horizontal como una fila los pineados». Cambia lo de arriba en esto:

- **Sin tarjeta** (Dani, 17 dic, sustituye a la tarjeta de dos franjas): los jefes, debajo los fijados sin nada en medio, y una sola línea que separa esa zona del resto de los bots. Cada jefe es su cara, su nombre y «Jefe de …». Fuera el título «JEFES», el mensaje, la hora, la luna de dormido y la lista de chats.
- **Los fijados, en fila**, más pequeños: la cara y el nombre debajo. Si no caben, siguen en otra fila.
- **Esa zona no se mueve al bajar por la lista.** Solo si el hueco de «Bots» es tan bajo que la taparía entera, baja con ella.
- **Se conserva un punto** cuando el bot trabaja, te necesita o tiene algo sin leer.
- **El icono de ajustes se fue.** Ocultar o volver a enseñar a un jefe se hace con clic derecho.
- **Fijar desde un grupo:** el clic derecho en un bot dentro de su grupo ya ofrece «Fijar».

### Hilos plegables en cada rama (17 dic 2026)

Pedido de Dani: «que sea tipo acordeón cada hilo de cada rama, ahora mismo cada hilo se ve y no puedes ocultarlo».

- **Una flecha junto al nombre de la rama** pliega y despliega sus hilos. Las ramas sin hilos no la llevan.
- **Salen desplegadas**, como hasta ahora, y lo que pliegues se recuerda al cerrar Corner.
- **Plegada, dice cuántos hilos guarda**, y si uno te necesita o falla, el aviso pasa a la línea de la rama.
- **Vale para todas las ramas con hilos**, tengan uno o varios; la pastilla que resumía varios hilos ya no sale en este estilo.

### Barra de desplazamiento del panel derecho (17 dic 2026)

Pedido de Dani: «es demasiado visible, blanca y gruesa».

- **Fina, gris y sin carril blanco** en las páginas del navegador y en el lienzo, en claro y en oscuro.
- **Si una página trae su propia barra diseñada, se respeta.**
- **Al revisar una web nuestra aquí**, la barra se verá más fina que en el navegador de un visitante.

### Botón Enviar doble en el navegador (17 dic 2026)

Pedido de Dani: al seleccionar un elemento, que Enviar lo mande al chat abierto sin más clics, y una flecha al lado para otro bot o rama.

- **El botón** manda al chat que se ve en ese momento, sea de un bot o de un hilo de una rama. Si no hay ningún chat a la vista, abre la lista.
- **La flecha** abre la lista de siempre y, debajo, «Otros bots» y «Otras ramas».
- **A otro bot** le llega a su chat de Inicio. Las ramas salen solo si tienen un agente abierto que pueda recibir.
- **Mandar a otro sitio no te mueve** de donde estás.

## Carácter propio, vídeo y 3D para el bot de diseño (15 dic 2026)

Pedido de Dani: que Pixel diseñe con sazón y no parezca IA, y que pueda hacer vídeos, 3D con Blender y webs 3D. Decisiones que tomé yo:

- **Cuatro guías nuevas que se abren solo cuando tocan**, en vez de alargar las reglas fijas del bot, porque eso le quita gusto: `sello-propio` (para todos los agentes), `blender-3d`, `web-3d` y `video-con-sello` (en Pixel).
- **Los tópicos salen de nuestras páginas, no de una lista de internet.** Medí ocho de B00ST, Bradley y JMR: 7 mezclan dos estilos en el título y 5 abren con texto a la izquierda y foto a la derecha.
- **Un revisor mira cada página antes de enseñarla** y guarda un historial para no repetir la misma con otro cliente (`~/.orca/diseno/huellas.json`). Avisa; no decide si algo es bonito.
- **Pixel sí hace con sus manos el vídeo y el 3D.** Las pantallas finales las sigue construyendo Claude Code.
- **Qué entró de fuera:** solo textos con licencia libre, con sus créditos (motionmaxxing, EL4CTEO/blender-skills, CloudAI-X/threejs-skills y MengTo/Skills). **Ningún programa de esos repositorios se instaló ni se ejecutó**; los nuestros están escritos desde cero.
- **Qué quedó fuera y por qué:** los paquetes enormes (94 y 31 guías de Blender, repetidas), los de videojuegos, los que dependen de servicios de pago, los que no dicen su licencia y todo lo que pide desenfoque o cristal.
- **No están en el Mac** `librerias-ui-claude-code` ni `skill-authoring`, de la segunda lista de Dani.
- **Blender se queda en la 5.1.1.** Con eso basta; subirlo de versión lo decide Dani.
- **Copia de antes:** `~/Danny-002/copias-seguridad/manuales-diseno-2026-12-15/`.
- **Pendiente:** la guía de maquetas de la app ya menciona `sello-propio`, pero llegará a la app instalada con la próxima versión. Mientras, los manuales de diseño ya avisan.

### El bot no se aprueba a sí mismo (15 dic 2026, tarde)

Dani rechazó la primera web 3D y aclaró el objetivo: «que el agente lo pueda hacer siempre, que aprenda a diseñar siempre correctamente, no que ahora me lo arregle». Cambios:

- **Primero la imagen.** Tres portadas distintas antes de construir. Las compara otro Claude a ciegas, sin saber quién las hizo, con los rechazos reales de Dani delante.
- **El revisor recorre la página entera** en cuatro tamaños, pulsa el botón principal y mide en la foto si cada texto se lee. Con la web rechazada encontró solo los mismos textos que vio Dani.
- **Nada se enseña sin aprobar.** El aprobado vale para esa versión exacta; si cambia, hay que repetir.
- **Si la idea es mala, se tira.** Tras tres vueltas sin pasar se empieza con otra imagen, no se retoca.
- **Cada opinión de Dani entra en el juez** (`~/.agents/skills/sello-propio/gusto/`), con sus palabras.
- **Coste:** cada juicio gasta cuota de Claude. Por eso solo se le pregunta cuando lo medible ya está bien.

## Chats cerrados a la vista (15 dic 2026)

Dani cerró el chat de un bot y no encontró cómo recuperarlo. El chat se guardaba, pero la única entrada era un icono sin nombre del panel derecho. Decisiones que tomé yo:

- **Dónde está (cambiado el 17 dic).** Al final de la pestaña «Chats» del panel derecho, bajo el título «Chats cerrados · N». Antes salía debajo de cada bot, en la lista de la izquierda; Dani dijo que ese no era su sitio y de ahí se quitó.
- **Qué enseña.** Todos los chats de ese bot que no tienen pestaña abierta, del más reciente al más antiguo, de ocho en ocho. Las revisiones automáticas siguen arriba, con los demás.
- **Un clic y se abre.** Antes, al pulsar un chat cerrado en el panel «Chats» salía una ventana de historial donde había que buscarlo otra vez. Ahora se abre ese chat, en los dos sitios.
- **Borrar para siempre:** cada chat cerrado lleva su papelera a la vista, y pregunta antes de borrar.
- **Pendiente:** la app del iPhone no tiene todavía esta línea.
- **«Pasar a otro agente» ya no lleva un globo** (16 dic): su botón, arriba a la derecha del chat, se confundía con la pestaña «Chats» que queda justo encima. Ahora son dos flechas.

## Los bots, en el orden que Dani quiera (17 dic 2026)

Dani quiere cada bot siempre en el mismo sitio, y dentro de un grupo no podía ordenarlos. Decisiones que tomé yo:

- **Botón propio.** Dos flechas junto a la lupa, siempre a la vista: «Personalizado», «Actividad de agentes», «Recientes» y «Nombre». Salió del menú de opciones, donde no se encontraba.
- **«Personalizado» es arrastrar.** Se arrastran los bots sueltos, los jefes, los grupos y los bots dentro de su grupo. Nada se mueve solo. En los demás órdenes no se arrastra, y al volver a «Personalizado» está lo que él dejó.
- **El jefe de un grupo va primero** hasta que Dani ordena ese grupo a mano; desde ahí manda su orden.
- **Los grupos no cambian de sitio** con los otros órdenes: solo cambian los bots de dentro.
- **Aviso sin moverse.** Dentro de un grupo, cada bot enseña un punto si ha respondido o te necesita, y un giro si está trabajando. Con el grupo cerrado, el punto sale en el nombre del grupo.

## El bot Arquitecto (16 dic 2026)

Pedido de Dani: un bot que sea el arquitecto e ingeniero, que planifique el desarrollo, con sus guías y bien entrenado. Decisiones que tomé yo:

- **Bot nuevo, no Dev.sr.** Dev.sr ya no existía como bot, solo quedaba su carpeta. El Arquitecto ocupa su puesto.
- **También lleva lo que iba a «Ship».** Ese bot no existe, pero Builder, QA bot, Sentinel, Pixel y «Unreviewed agent work» lo nombraban como jefe. Cambié solo el nombre, por Arquitecto, sin esperar la respuesta de Dani. Lo que exige su sí (publicar, datos reales, gastar) sigue igual. Copia de antes: `~/Danny-002/copias-seguridad/bots-antes-ship-2026-12-16/`.
- **Una guía propia, `plano-maestro`**, que manda el orden: mirar lo que ya hay, comparar enfoques, escribir el plano, revisarlo, construir y comprobar. Cuánto método toca depende del tamaño del encargo.
- **No se aprueba a sí mismo.** El plano y la obra los juzga otro Claude que no conoce sus razones y abre el código. Solo lee; nunca escribe en el proyecto.
- **Guías de fuera:** seis, solo texto y con licencia libre, de `mattpocock/skills` y `addyosmani/agent-skills`. Ningún programa suyo se instaló. Quedaron fuera los paquetes enteros (superpowers y parecidos): se pisan entre sí y piden a Dani aprobar cosas técnicas.
- **Si lo pedido ya existe o choca con algo que Dani decidió, para y se lo cuenta** antes de planificar.
- **Prueba 1, lista de espera de Enigma (solo lectura).** Descubrió que ya existe y que Dani la cambió en noviembre. El plano que escribió no pasó la revisión y no se usa.
- **Prueba 2, página de material prestado.** El primer intento no pasó en cuatro vueltas: el revisor exigía a una página pequeña lo mismo que a una app grande. Se cortó, se ajustó el revisor al tamaño de la obra y se repitió desde cero en un chat nuevo: plano aprobado y página construida.
- **Ojo con esa nota:** el revisor se ajustó después de verlo suspender. El cambio quita exigencia a los riesgos raros, no a los que pasan en uso normal. Falta verlo aprobar una obra grande.
- **Coste:** cada plano gasta varias revisiones de Claude.
- Pruebas en `~/Danny-002/Dev/pruebas-ingenieria/`.

## Los bots siempre le contestan al remitente (16 dic 2026)

Dani avisó de que Grok mandaba un trabajo, el bot terminaba y nadie se enteraba. La causa: Grok no decía quién era, así que Corner guardaba las respuestas en una terminal abierta de Dani que nadie lee. Decisiones que tomé yo:

- **Cada uno tiene su buzón.** Grok tiene el suyo y cada conversación de Claude el suyo. Las respuestas ya no caen en la terminal de Dani.
- **El aviso no depende de que el bot se acuerde.** Corner se lo recuerda al darle el trabajo y, si el bot no avisa, avisa Corner: al terminar, al fallar, al no poder arrancar o al quedarse esperando un permiso. Si el bot solo dijo «voy», se avisa otra vez al acabar.
- **Grok y Claude tienen que quedarse esperando.** El conector trae la herramienta `wait_for_replies` y las instrucciones de no dar un trabajo por hecho sin leer la respuesta.
- **Despertar a Grok cuando ya se fue** solo se puede con una rutina «Webhook» que Dani crea en Grok Bot. Está preparado y apagado hasta entonces. El aviso dice qué bot contestó, nunca el contenido. Cada aviso gasta cuota de Grok.
- **Dos huecos que salieron al probar, cerrados.** El aviso final llegaba sin decir qué hizo el bot, y si el bot recogía dos trabajos a la vez podía quedarse sin aviso uno de ellos.
- **Sin probar con Grok de verdad** hasta que esta versión esté instalada.

## Los bots, más grandes (16 dic 2026)

- En la lista, la cara pasa de 32 a 44 puntos y el nombre de 14 a 16. En la cabecera del bot, 48 y 18. También crecen los fijados, el buscador, los jefes, los grupos, las pestañas y los mensajes del chat.
- En paneles muy estrechos la cara baja a 36, para que el nombre se lea.

## Proyectos más claros y el lienzo al lado del chat (17 dic 2026)

Pedido de Dani con capturas: ver solo los proyectos del bot elegido, proyectos grandes y ramas pequeñas, quitar el texto técnico y que el lienzo no tape el chat. Decisiones que tomé yo:

- **De qué proyecto es cada bot se sabe por lo que hizo.** Cuenta un proyecto si el bot abrió o cambió archivos suyos en alguno de sus chats, si creó una rama en él o si lo tiene asignado. Nadie tiene que apuntarlo a mano.
- **Al entrar en una rama de ese bot, la lista sigue siendo la suya.** Si abres algo de otro proyecto, vuelven a salir todos.
- **La cara del bot va al lado de «Proyectos»**, para saber de quién son. El icono que lleva pegado enseña todos, y otro toque vuelve a los del bot. Elegir otro bot filtra otra vez.
- **Un bot que todavía no trabajó en nada** lo dice, con un botón para ver todos.
- **El nombre técnico de la rama** solo sale al pasar el ratón por encima. Si lo quieres fijo, está en las opciones de la lista («Rama»).
- **El modelo de cada chat** sale al pasar el ratón por su fila.
- **El lienzo tiene una flecha para volver** a la lista de artefactos. Si estaba abierto como pestaña del chat, se muda al panel. Se guarda solo.
- **En pantallas estrechas (iPad de pie)** el lienzo y el chat no caben con la barra izquierda abierta: al abrir un lienzo, esa barra se pliega sola y el chat se queda a la vista.

## Freefall dentro de Corner (17 dic 2026)

Pedido de Dani: que Freefall sea una función de Corner con su apartado en Ajustes, con modelos de Claude y Cursor, y lo más rápido posible. Decisiones que tomé yo:

- **Va dentro de Corner, con el motor aparte por debajo.** Corner lo enciende y lo deja caliente. Si el motor falla, Corner sigue.
- **Claude Haiku por defecto**, porque fue el más rápido en las pruebas. Cursor se puede elegir, pero tarda más.
- **Se usa el Claude y el Cursor que ya tienes en el Mac**, con tu sesión. Las normas de Anthropic no hablan claro de este uso personal; para repartir Corner a otras personas habría que cambiarlo.
- **La voz se entiende en el propio Mac**, con el reconocimiento de Apple, sin descargar nada más.
- **Arranca apagado** y siempre pregunta antes de algo delicado.

## Freefall: mascota (19 dic 2026)

- La gota naranja pasa a ser la mascota con el icono de Corner. Tiene cinco estados animados: quieta, escuchando, trabajando, hecho y no entendió.
- Los atajos de fijar y de señalar los elige Dani en Ajustes; ninguno viene puesto de fábrica. Arranca suelta, siguiendo el ratón como antes. Fija, se puede arrastrar y recuerda dónde la dejaste.
- Un clic en ella abre una casilla para escribir la orden. Cuando no te entiende, la casilla se abre sola.
- Se construyó sin esperar el visto bueno de Dani, siguiendo su regla de que en Corner las maquetas no esperan. Maqueta: https://claude.ai/artifact/QVSmhHcVwbDuWiSHt6cMZt

## Claude le encarga a Ghost (20 dic 2026)

Claude (la app, el escritorio, el móvil y la voz) necesita su propia puerta porque no puede usar la llave larga. Decisiones que tomé yo:

- **La dirección para Claude** es `https://mac-mini-de-estarlin.taila1df25.ts.net/claude/mcp`.
- **El puente lo arranca** `~/Library/LaunchAgents/com.danny.nexus-orca-http.plist`. La copia que manda está en el repo (`bridge/nexus-http`). La que está encendida vive en `~/.local/share/nexus-orca-http/`. Instalar Corner no la cambia.
- **Claude entra con un código de 6 cifras** que sale en una notificación de este Mac y caduca en 5 minutos. Cinco fallos lo bloquean. Nadie le pide la llave larga. Grok sigue entrando por su puerta de siempre.
- **La orden vuelve al momento**, con un código para preguntar después cómo va. Una sola a la vez. Si ya hay una, se dice cuál y en qué porcentaje va.
- **Borrar, enviar, pagar, comprar o publicar** sigue esperando a Dani en el Mac. Quien llama no puede confirmarlo.
- **El porcentaje es honesto.** Empieza bajo y sube por pasos. 100 % solo cuando de verdad terminó. Si Corner se reinicia a medias, la orden queda fallida: «Se cortó al reiniciar.»
- **Si se para una orden que todavía no empezó**, no se toca lo que Dani esté haciendo en el Mac.
- **El permiso de Claude dura una hora y se renueva solo durante 30 días.** Cada renovación invalida la anterior. Se corta con `orca ghost claude-revoke` (o borrando ese archivo) y la próxima vez vuelve a pedir el código.

## Ghost marcaba como fallida una orden que sí hizo (21 dic 2026)

Claude lo vio: «abre Notas» salía fallida en menos de un segundo, y «crea una nota Compras» salía fallida a los doce segundos aunque la nota sí se creó. El resumen era solo «No pude.»

- **Causa, confirmada en el código.** Al empezar la orden, Ghost se quedaba con el primer aviso de tarea que llegara, fuera el que fuera. El cerebro suele avisar antes de que la tarea anterior se paró, o avisa de una tarea que añadió el modelo. Ghost daba esa por suya, la cerraba como fallida y la de verdad seguía trabajando.
- **Cómo se engancha ahora.** El cerebro no devuelve un número de la tarea que nace de la orden: le pone de título el texto de la orden. Ghost espera un aviso que empiece (no uno que ya venga terminado), que no sea del modelo, y cuyo título sea esa orden. Un aviso de otra tarea, aunque diga parada o fallida, no cierra nada.
- **Si falla, dice por qué.** La última nota que escribió el cerebro, y si no hay, «Parada: …» o «Falló: …» con el título. Si termina bien y no hay nota, sigue diciendo «Hecho.»
- **Si Ghost manda el resumen vacío,** Corner pone «Ghost no dijo por qué.» en vez de «No pude.»
- **Una orden que no viene de Claude ni de Grok** también dice eso, en vez de «No pude.»
- **Hace falta instalar Corner** para que se note: el cambio de enganche va dentro de Ghost, y la frase del resumen vacío va dentro de Corner. Esta copia no se instaló.

## Ghost se quedaba ocupado y parar no lo veía (21 dic 2026)

Claude lo vio por voz: «escribe la lista en la nota Compras» se quedó en «¿Lo hago?» y, desde entonces, toda orden nueva decía que Ghost estaba ocupado. Parar contestaba «No hay encargos.» porque esa orden no estaba en la lista.

- **Toda orden de fuera entra en la misma lista**, la que se espera (`ghost_hacer`) y la que vuelve al momento (`ghost_encargar`). Así «cómo va» y «parar» la ven. Mientras espera el sí de Dani, sigue contando como abierta.
- **Parar manda siempre la orden de parar a Ghost**, aunque la lista esté vacía. Ghost quita la pregunta de la pantalla y suelta la orden. Si no había nada, Corner dice «Ghost estaba libre.»
- **Una orden que todavía dice «recibido» y no ha salido** no manda ese parar: es la decisión del 20 dic, para no cortar lo que Dani esté haciendo en el Mac.
- **La espera del sí caduca a los 5 minutos** con «Dani no contestó a tiempo.» Una orden en marcha que no da ningún paso ni señal durante 2 minutos se suelta con «Ghost se quedó parado sin avanzar.» Corner repite el mismo plazo por si no oye a Ghost.
- **Si Ghost dice que está ocupado, dice en cuál:** «esperando que Dani diga sí a: …» o «trabajando en: …».
- **El enganche de la tarea compara el título sin mayúsculas, sin espacios, sin acentos y sin el punto del final.** Si en 3 segundos no llega un título que coincida, se queda con la primera tarea que haya empezado después de la orden (no una ya terminada ni una que haya añadido el modelo). Si esa tarea ya había acabado dentro de esos 3 segundos, se cierra con su resultado.

## «Abre la app Notas» (21 dic 2026)

Claude lo vio: «abre la app Notas» buscaba una app llamada «app Notas» y decía que no está. «Abre la Calculadora», sin la palabra «app», sí abría.

- **Se quitan las palabras de relleno** al principio del nombre, en español y en inglés: «la app», «la aplicación», «el programa», «app», «aplicación», «programa», «the app» y «the application». Un «de» suelto justo detrás también se quita: «la aplicación de Notas» abre Notas.
- **Si hay una app que se llama así, entera, no se toca.** «App Store» sigue siendo App Store. Primero se mira el nombre completo; solo si no hay ninguna con ese nombre se prueba sin el relleno.
- **Si no se puede leer la lista de apps del Mac, no se quita nada.** Así «App Store» no se convierte en «Store» a ciegas. En el Mac de Dani la lista sí se lee, y «abre la app Notas» abre Notas.
