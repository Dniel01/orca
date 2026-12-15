# Cómo construir Corner (antes NeXus) en el Mac (sin que pida la contraseña al abrir)

Se construye siempre con:

    config/scripts/nexus/build-local-mac.sh dist/<nombre-de-la-version>

El .app queda en `dist/<nombre-de-la-version>/mac-arm64/Corner.app`.

## Por qué este script

macOS guarda la llave del llavero «orca Safe Storage» y los permisos de carpetas
asociados a la firma de la app. Antes, electron-builder firmaba con el certificado propio
«Orbit Local Dev», que no tiene equipo de Apple (Team ID). Sin Team ID, macOS asocia el
permiso a la huella exacta de cada versión, y cada versión nueva volvía a pedir la contraseña.

El script firma con el certificado «Apple Development» del Mac (equipo 79A5JX8847).
Con un Team ID fijo, macOS reconoce todas las versiones como la misma app. Después de
pulsar «Permitir siempre» una vez, no vuelve a preguntar.

- No hace falta notarizar ni cuenta de pago: es solo para este Mac.
- Si el certificado caduca, se renueva entrando en Xcode con el Apple ID (Ajustes > Cuentas).
- `NEXUS_SIGN_IDENTITY` permite forzar otro certificado.
