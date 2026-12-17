# Icono de Corner

El icono es un hexágono blanco cerrado, apoyado en un lado plano, con un ojo dentro (iris naranja, pupila oscura y un brillo blanco). Lo eligió Dani el 17 dic 2026 y sustituye a la C hexagonal con la O naranja.

El dibujo de origen es `resources/icon-source/corner-icon-mac.svg`.

Para qué sirve cada archivo:

- `resources/build/icon.icns` es el icono de la app en Mac.
- `resources/build/icon.ico` es el icono de la app en Windows.
- `resources/build/icon.png` es el icono grande, de 1024 px, para el empaquetado.
- `resources/icon.png` es el icono de 256 px.
- `resources/icon-source/corner-icon-mac.svg` es el dibujo de origen.

En 16 y 32 px el icono llena todo el cuadro. Desde 64 px lleva el margen de Apple: el dibujo ocupa 824 de 1024.

La esquina redondeada tiene que ser la curva continua de Apple (radio 185,4 sobre 824); con otra curva, macOS mete el icono dentro de un marco gris. Por eso, tras cambiarlo, hay que mirar cómo lo enseña el Mac y no solo el archivo.
