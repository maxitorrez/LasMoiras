# Flujos de usuario (E3, borrador 2026-12-07)

Persona: P1, el Señor (`docs/business/personas.md`). Contexto de uso: teléfono fijo y enchufado en el escritorio, a ~50–70 cm, mirado de reojo mientras trabaja en la PC [HIPÓTESIS sobre la distancia: confirmar]. Consecuencia: **se lee de lejos y se toca poco**: cifras grandes, pocas palabras, toques grandes.

## F-1 Primer uso: emparejar (US-001, FR-001)
```mermaid
flowchart LR
  A[Abre Láquesis] --> B{¿Tiene credencial?}
  B -- sí --> H[Inicio]
  B -- no --> C[SCR-001 Emparejar: «Conectá el cable»] --> D[Toca «Emparejar»]
  D --> E[Teléfono muestra código 482 913] --> F[PC: VEN-001 muestra el mismo código]
  F -- «Permitir» en la PC --> H
  F -- «Rechazar» o 120 s --> G[SCR-001: «Emparejamiento cancelado» + «Reintentar»]
```

## F-2 Mirar de reojo (US-002, US-003, US-004)
Inicio (SCR-002) siempre visible → si algo pide atención, la pestaña «Claude» muestra un punto → toca → SCR-003 Sesiones → toca una sesión → SCR-004 Detalle con subagentes → «Volver».

## F-3 Permiso (US-005, US-006) — interrumpe cualquier pantalla
```mermaid
flowchart LR
  P[Claude pide permiso] --> S[Pantalla se enciende + sonido] --> T[SCR-005 tarjeta encima de todo]
  T -- riesgo normal: «Aprobar» --> OK[Tarjeta se cierra: «Aprobado»] --> V[Vuelve a la pantalla anterior]
  T -- riesgo alto: «Aprobar» --> C2[Botón cambia a «Confirmar (5 s)»] -- toca --> OK
  C2 -- 5 s sin tocar --> T
  T -- «Denegar» --> NO[«Denegado»] --> V
  T -- respondió en la terminal --> YA[«Ya respondido en la PC»] --> V
  T -- 120 s sin respuesta --> TE[«Decidí en la terminal»] --> V
```
Varios permisos a la vez: la tarjeta muestra «1 de 3» y pasa al siguiente al responder.

## F-4 Retomar un desarrollo (US-008)
Pestaña «Desarrollos» (SCR-006) → toca un proyecto (se despliega) → toca «Claude Code» | «VS Code» | «Servidor» → aviso «Abriendo en la PC…» → «Listo». Con «Servidor»: al responder el puerto, se abre la página dentro del teléfono (SCR-007) con «Volver».

## F-5 Acción rápida (US-007)
Inicio → botonera → toca → vibración corta + el botón muestra el resultado 2 s («Silenciado» / «No se pudo»).

## F-6 Se corta la conexión (US-009)
Cualquier pantalla → franja superior «Sin conexión con la PC · reintentando» → los datos quedan visibles pero atenuados con la hora del último dato → al volver, la franja desaparece sola.
