# Desarrollos v1: abrir los proyectos en curso (FR-008, paso 8b)

Fecha: 2026-12-08 · Decisiones: D-004, D-007 · Reglas: BR-001, BR-006..008 · Amenazas: T-07, T-15, T-22 · Pruebas: AC-018..021, SEC-14..16, SEC-32

El teléfono solo nombra un proyecto por su id y una de tres acciones. Las carpetas, los programas y los comandos de servidor los resuelve la PC.

## 1. Lista (BR-006)

- Un desarrollo es una carpeta de primer nivel de `P:\Desarrollos` con `resumen/RESUMEN.md`, cuyo nombre cumple `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$` y que no es enlace ni unión (su ruta real queda dentro de `P:\Desarrollos`).
- Del RESUMEN se leen los primeros 64 KiB:
  - `Actualizado: AAAA-MM-DD` (el primero que aparezca); si falta, la fecha de modificación del archivo.
  - `Estado:` (también `**Estado:**`), hasta ` · ` o el fin de la línea; sin `*` ni `` ` ``, sin caracteres de control ni de formato Unicode, cortado a 80 caracteres.
- Se excluyen los estados que contienen «en pausa», «archivado» o «finalizado» (sin distinguir mayúsculas). «finalizado» se agregó en el 8b porque ProyectoHades lo usa; confirmado por el Señor (2026-12-08).
- Orden: `actualizado` más reciente primero; a igual fecha, por nombre.
- Se relee como mucho una vez cada 5 s.

## 2. API del teléfono (firmada)

`GET /api/v1/desarrollos` → `200`:

```json
{ "desarrollos": [ { "id": "LasMoiras", "estado": "E6 construcción", "actualizado": "2026-12-08",
    "servidor": null | { "estado": "apagado" | "arrancando" | "listo" | "fallo" | "sin-confirmar", "puerto": 5399 } } ] }
```

`servidor` vale `null` cuando el proyecto no tiene servidor registrado en la PC (AC-020: el botón no se muestra).

`POST /api/v1/desarrollos/{id}/{accion}`: `accion` ∈ `claude`, `vscode`, `servidor`; el cuerpo es exactamente `{}`. Es una ruta con efecto: rige T-22. Límite: 10 por segundo por dispositivo.

| Caso | Respuesta |
|---|---|
| `claude` | Windows Terminal (`wt.exe -d <carpeta> <claude.exe>`) → `200 {"resultado":"hecho"}` |
| `vscode` | `Code.exe <carpeta>` → `200 {"resultado":"hecho"}`; sin VS Code → `200 {"resultado":"fallo","detalle":"VS Code no encontrado"}` |
| `servidor` sin confirmar | abre VEN-002 en la PC → `200 {"resultado":"confirmar-en-pc"}` |
| `servidor` con el puerto ya respondiendo (BR-008) | no lanza nada → `200 {"resultado":"listo","puerto":P}` |
| `servidor` confirmado y apagado | lo lanza → `200 {"resultado":"arrancando","puerto":P}`; el teléfono sigue el estado con `GET /api/v1/desarrollos` |
| id que no está en la lista, acción desconocida, proyecto sin servidor | `404 {"error":"no-encontrado"}` |
| cuerpo distinto de `{}` | `400 {"error":"cuerpo-invalido"}` |

Registro: `tipo: "desarrollo"`, `detalle: "<id> <accion>"`, `resultado`. Nunca se registra la ruta ni el comando.

## 3. Servidores (BR-007, BR-008, T-07)

- Archivo `%LOCALAPPDATA%\LasMoiras\servidores.json`, con ACL solo del usuario y releído al cambiar:
  `{ "version": 1, "servidores": { "<id>": { "programa": "C:\\…\\x.exe", "argumentos": ["…"], "puerto": 5399 } } }`.
  - `programa` sigue las reglas de acciones-v1 §1.
  - `argumentos`: como mucho 10, de hasta 200 caracteres, sin comillas ni caracteres de control.
  - `puerto`: de 1024 a 65535, distinto del de Cloto.
  - Una entrada inválida se descarta, con aviso.
- Nunca se lee de un archivo del repositorio. Ares propone las entradas leyendo cada proyecto (D-007); valen recién cuando el Señor las confirma.
- **Confirmación (VEN-002).** La huella es el SHA-256 de `{id, carpeta, programa, argumentos, puerto}`. Si no está en `servidores-confirmados.json` (ACL del usuario), «Servidor» abre en la PC una ventana con el proyecto, la carpeta, el comando completo y el puerto. Botones «Permitir» y «Cancelar»; Cancelar es el predeterminado (Enter y Esc cancelan); se cierra sola a los 120 s. Con «Permitir» solo se guarda la huella: el servidor no se lanza hasta el próximo toque. Si el comando cambia, la huella cambia y se vuelve a preguntar. Hay una sola ventana por proyecto a la vez.
- **Lanzar.** `spawn` sin shell y desprendido, con `cwd` = carpeta del proyecto, ventana oculta y salida a `%LOCALAPPDATA%\LasMoiras\servidores\<id>.log` (tope 5 MiB: se trunca al lanzar). Arrancado queda `arrancando`; pasa a `listo` cuando el puerto acepta conexión en 127.0.0.1, o a `fallo` («El servidor no arrancó») a los 30 s o si el proceso termina antes.
- **Ver en el teléfono (T-15).** Con `listo`, Cloto mantiene `adb reverse tcp:P tcp:P` (mismo vigía que el 5330) y lo quita al cerrarse. La página se abre en **Chrome del teléfono**, nunca dentro de Láquesis.
- Cloto no detiene servidores: siguen corriendo hasta que el Señor los cierre en la PC.

## 4. Láquesis

- La pestaña «Desarrollos» pide `GET /api/v1/desarrollos` al abrirse y cada 2 s mientras está visible.
- Cada proyecto muestra nombre, estado y fecha; al tocarlo se despliegan «Claude Code», «VS Code» y, si `servidor` no es `null`, «Servidor».
- «Servidor»:
  - `confirmar-en-pc` → aviso «Confirmá en la PC y tocá de nuevo».
  - `arrancando` → aviso y espera hasta `listo` (máximo 35 s).
  - `listo` → se pide al nativo `abrir-pagina` con el puerto.
  - `fallo` → aviso con el motivo.
- Nativo: `abrir-pagina {puerto}` solo con un puerto que vino como `listo` en una respuesta **verificada** de `/api/v1/desarrollos`. Abre `http://127.0.0.1:P/` con `Intent.ACTION_VIEW`, en Chrome si está instalado. La página no ve el puente ni la credencial (SEC-32).
- `ReglasPuente`:
  - `GET /api/v1/desarrollos`, exacto.
  - `POST /api/v1/desarrollos/{id}/{claude|vscode|servidor}`, con el id con el formato de §1 y el cuerpo `{}`.
  - Nada más bajo `/api/v1/desarrollos`.
