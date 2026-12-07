# Riesgos

| ID | Riesgo | Tipo | Prob. | Impacto | Mitigación | Dueño |
|---|---|---|---|---|---|---|
| R-01 | Un programa o página web toma control del agente y ejecuta comandos en la PC | Seguridad | Media | Alto | Sin comandos arbitrarios: lista cerrada de acciones definidas en la PC; token por dispositivo; chequeo de `Host`/`Origin`; E4 lo modela | Ares |
| R-02 | Aprobar un permiso de Claude sin saber qué es | Seguridad | Media | Alto | Mostrar comando/diff completo y riesgo antes de aprobar; denegar por defecto al vencer el tiempo | Ares |
| R-03 | El WebView del e22 pierde memoria y el panel muere de noche (le pasa a PhoneBox, #1335) | Técnico | Media | Medio | Medir memoria 24 h desde E6; app que se auto-recupera; renderizar con poco DOM | Ares |
| R-04 | El e22 es de gama baja (CPU MediaTek, RAM [PENDIENTE]) y el panel va lento | Técnico | Media | Medio | Presupuesto de rendimiento en E2 medido en el equipo real | Ares |
| R-05 | Batería hinchada por estar enchufado 24/7 (confirmado: siempre enchufado) | Hardware | Alta | Medio | [HIPÓTESIS] ver si Android 12 del e22 ofrece carga optimizada; atenuar o apagar pantalla cuando el Señor no está | Señor |
| R-06 | La depuración USB queda activa y expone el teléfono | Seguridad | Baja | Medio | Solo `adb reverse` desde la PC autorizada; evaluar conexión sin adb (Wi-Fi emparejado) | Ares |
| R-07 | Dependencia del formato interno de Claude Code (hooks, transcripciones) que cambia entre versiones | Dependencia | Alta | Medio | Usar los hooks documentados (PermissionRequest/Notification), no leer archivos internos; pruebas de contrato | Ares |
| R-08 | Superposición con PanelAres/Hefesto → dos sistemas que hacen lo mismo | Producto | Media | Medio | Reutilizar PanelAres como fuente de datos donde sirva; decidir en E2 | Señor |
| R-09 | Licencias: copiar código o íconos de PhoneBox | Legal | Baja | Bajo | No se copia código; si se toma algo MIT, conservar el aviso | Ares |
