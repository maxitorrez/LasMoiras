# Protocolo de autenticación v1 — Cloto ⇄ Láquesis (paso 4c, 2026-12-08)

Aprobado por el Señor el 2026-12-08 (corrige M-1 y M-2 de la revisión de seguridad T-01). Reemplaza el Bearer reutilizable de ADR-005 y la confirmación «Permitir» de BR-003.

## Primitivas
- `H(x)` = SHA-256 de la cadena UTF-8 `x`, en hex minúscula.
- `MAC(k, x)` = HMAC-SHA256 con clave `k` sobre la cadena UTF-8 `x`, en hex minúscula. Si `k` es una cadena (credencial, código), se usan sus bytes UTF-8; si es una clave hex, se usan los bytes que representa (se indica `hex(k)`).
- Comparaciones de firmas siempre en tiempo constante.
- `\n` = salto de línea LF (U+000A).

## 1. Credencial
- 256 bits aleatorios en base64url (43 caracteres), como hoy.
- **Cambio:** como la credencial ahora es clave de firma, Cloto la guarda (no solo su huella) en `dispositivos.json` (campo `credencial`, ACL solo del usuario; si `icacls` falla, Cloto lo registra y lo avisa). El teléfono la guarda cifrada en el Keystore (como hoy). **Nunca viaja después del emparejamiento.**
- Dispositivos viejos con solo `tokenHash`: quedan inválidos (hay que volver a emparejar; hoy hay uno solo).

## 2. Pedido firmado (teléfono → Cloto)
Encabezado:
```
Authorization: Moiras disp=<id del dispositivo>, ts=<ms Unix>, nonce=<32 hex>, firma=<64 hex>
```
`firma = MAC(credencial, METODO + "\n" + RUTA + "\n" + ts + "\n" + nonce + "\n" + H(cuerpo))`, donde `RUTA` es el camino exacto pedido (sin host) y `cuerpo` es el cuerpo crudo enviado (cadena vacía si no hay).

Cloto acepta solo si (AND): el formato es exacto; el dispositivo existe y no está revocado; `|ts − ahora| ≤ 30 000 ms`; el `nonce` no se vio en los últimos 60 s para ese dispositivo; la firma coincide. Si no: 401 idéntico al de hoy. El token de hooks (Bearer, solo `/hooks/v1/*`) no cambia.

## 3. Respuesta firmada (Cloto → teléfono): autenticación mutua
A todo pedido con un `disp` **conocido** (revocado incluido), Cloto agrega:
```
X-Moiras-Firma: MAC(credencial, "resp\n" + nonce + "\n" + STATUS + "\n" + H(cuerpoRespuesta))
```
(`nonce` = el del pedido; `STATUS` = código HTTP en decimal.) Si el `disp` es desconocido no hay firma posible.

El teléfono **solo cree** una respuesta con firma válida. Sin firma o con firma mala: no la usa, no borra nada y muestra «PC no verificada». **Solo un 401 firmado** borra la credencial (revocación real). Así un impostor en el puerto 5330 no obtiene nada reutilizable ni hace olvidar la credencial.

## 4. Emparejamiento con código escrito en el teléfono (BR-003 nueva)
1. Teléfono: `POST /api/v1/emparejamientos {"nombre": "..."}` (sin autenticación) → `201 {"id": "<32 hex>", "vence": <ms>}`. **El código ya no viaja.**
2. Cloto abre la ventana en la PC: muestra nombre, serie adb y **el código de 6 dígitos**, con «Escribilo en el teléfono» y un solo botón «Cancelar». Se cierra sola al confirmarse, cancelarse o vencer (120 s).
3. El Señor escribe el código en el teléfono. El teléfono calcula `kc = MAC(codigo, "moiras-emparejar\n" + id)` y envía `POST /api/v1/emparejamientos/<id>/confirmar {"prueba": MAC(hex(kc), "confirmar\n" + id)}`.
4. Cloto compara en tiempo constante. Bien → crea el dispositivo y responde `200 {"estado":"aprobado","dispositivo":"<id disp>","credencial":"<43>"}` con `X-Moiras-Firma: MAC(hex(kc), "resp-emparejar\n" + id + "\n200\n" + H(cuerpo))`. El teléfono verifica esa firma antes de guardar nada. Mal → `403 {"estado":"codigo-incorrecto","intentos":<restantes>}`; a los **3 errores** el emparejamiento se cancela (`409 {"estado":"cancelado"}`). Vencido o cancelado en la PC → `409`.
5. Se elimina `GET /api/v1/emparejamientos/<id>` y la entrega de credencial por consulta. Sigue sin existir ruta HTTP para aprobar desde afuera: solo quien vea la pantalla de la PC conoce el código.

## 5. Otros ajustes del paso 4c
- **I-1:** Cloto rechaza (403) **todo** encabezado `Origin` presente; nadie legítimo lo manda (la interfaz no llama a Cloto).
- **I-3:** URL que no se puede interpretar → 400, no 500.
- **B-3:** los rechazos de autenticación se agregan: una línea por minuto `{"tipo":"auth","detalle":"N rechazos","resultado":"rechazado"}`; `registro.jsonl` rota a `registro.1.jsonl` al superar 5 MiB (se conserva una sola copia anterior).
- **B-4:** el enmascarado cubre además `"clave_sensible": "valor"` en JSON (mismos nombres que hoy), `-u usuario:clave` / `--user`, `Authorization: Basic …`, encabezados `*-key:` / `*-token:` y cualquier cadena de 32+ caracteres `[A-Za-z0-9+/_=-]` con al menos 3 de las 4 clases (minúscula, mayúscula, dígito, símbolo) o 40+ hex.
- **B-5:** el nombre del dispositivo rechaza además los caracteres de las categorías Unicode Cc, Cf, Zl y Zp.
- **I-2:** `protegerArchivoWindows` revisa el código de salida de `icacls` y devuelve si funcionó.
- Al cerrar Cloto (SIGINT/SIGTERM/exit) se quita el túnel: `adb -s <serie> reverse --remove tcp:5330`.

## Precisiones de la implementación (T-02, revisadas por Ares 2026-12-08)
1. **Cuándo se firma un 401:** solo si el pedido es auténtico (firma, ts y nonce válidos) y el dispositivo está revocado. Un 401 de un pedido con firma rota o fuera de ventana **no** se firma: si no, un impostor podría reenviar un pedido alterado al Cloto real y obtener un «401 firmado» que borre la credencial del teléfono. (Más estricto que §3; compatible con el teléfono, que solo borra ante 401 firmado.)
2. **403/409 de `/confirmar` sin firma:** firmar un 403 con kc sería un oráculo para probar los 10⁶ códigos fuera de línea.
3. **RUTA firmada** = la ruta pedida tal cual (con consulta si la hubiera); el teléfono firma la misma cadena que envía.
4. `prueba` que no es texto → 400 sin gastar intento; texto con formato raro → cuenta como intento.
5. Riesgo conocido: si el reloj del teléfono se corre más de 30 s, todo pedido da 401 sin firma y el teléfono muestra «PC no verificada» (no borra nada).

## Vectores de prueba (calculados con `node:crypto` el 2026-12-08; usar tal cual en las pruebas)
Credencial de prueba `K = q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ`

| Caso | Entrada | Resultado |
|---|---|---|
| `H("")` | cadena vacía | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| Firma de pedido | `MAC(K, "POST\n/api/v1/estado\n1796700000000\n0123456789abcdef0123456789abcdef\n" + H(""))` | `6dfa8b9ed6a55cba2e88b8b80adf8c06c68b49fc4aeed52f151f4348ba509c3c` |
| Firma de respuesta | `MAC(K, "resp\n0123456789abcdef0123456789abcdef\n200\n" + H('{"pc":{"cpu":21}}'))` | `1b0682b689288503c36ff6993cf3da87e6844356476d0c946769636cf5a20a48` |
| Clave del código | `kc = MAC("482913", "moiras-emparejar\na1b2c3d4e5f60718293a4b5c6d7e8f90")` | `53263d7212eba40c8a6dab27c4deaad85e43c9b98ed61322be0a5ef45c27a9fe` |
| Prueba de confirmación | `MAC(hex(kc), "confirmar\na1b2c3d4e5f60718293a4b5c6d7e8f90")` | `fa1eb6cdadcd47e3b0abb75ed63c74b6d12872d0b650bb49a5601ba5ae27e04d` |
| Firma de confirmación | `MAC(hex(kc), "resp-emparejar\na1b2c3d4e5f60718293a4b5c6d7e8f90\n200\n" + H(c))` con `c = {"estado":"aprobado","dispositivo":"d1","credencial":"<K>"}` (sin espacios) | `H(c) = c04411bd117181e08d13448e905ae837efb9e12c522dca1acb2aa1cdc524b35f` → `83ab6e0f8616ee47dbfdca45a661b0bdb02ac49b50c52a1443aee0537b7a1812` |
