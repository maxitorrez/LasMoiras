# Prueba E2 — momento del permiso

1. Abrir Windows Terminal en esta carpeta y ejecutar `claude --permission-mode default` (con el modo `auto` global, `whoami` se aprueba solo y el hook no corre: intento 1, 2026-12-07).
2. Pedirle: «ejecutá el comando whoami».
3. Mirar el reloj: ¿el cuadro de permiso aparece **enseguida** o **unos 20 s después**?
4. Si aparece enseguida: aprobarlo en la terminal y ver si `whoami` corre al instante o espera a que pasen los 20 s.
5. Salir con `/exit`. Ares lee `espera.log`.
