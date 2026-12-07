# Documentación — Las Moiras

Estructura de la familia `ciclo-producto-por-etapas`, adaptada a un producto **de uso propio** (no se vende).

## Adaptaciones

- `business/business-model.md` y `business/customer-journey.md` se fusionan en `business/product-definition.md` (§ Modelo y § Recorrido): no hay ingresos ni clientes externos; el "pago" es el tiempo de desarrollo del Señor.
- `legal/compliance.md` se reduce a licencias de terceros (PhoneBox es MIT; no se copia su código) y se crea en E7.
- Las carpetas `functional/`, `architecture/`, `ux-ui/`, `security/`, `testing/`, `deployment/`, `operations/`, `releases/` se crean al entrar en su etapa.

## Índice

| Archivo | Etapa | Estado |
|---|---|---|
| `gates.md` | todas | vivo |
| `decisions.md` | todas | vivo |
| `business/market-research.md` | E0 | borrador |
| `business/competitors.md` | E0 | borrador |
| `business/personas.md` | E0 | borrador |
| `business/product-definition.md` | E0 | borrador |
| `business/risks.md` | E0 | aprobado |
| `functional/requirements.md` | E1 | borrador (FR-001..009; incluye los casos de uso: `use-cases.md` fusionado) |
| `functional/business-rules.md` | E1 | borrador (BR-001..009) |
| `functional/user-stories.md` | E1 | borrador |
| `functional/acceptance-criteria.md` | E1 | aprobado (AC-001..023) |
| `architecture/architecture.md` | E2 | borrador (incluye `components.md`, `database-model.md` y `security-architecture.md` en sus secciones) |
| `architecture/api-contracts.md` | E2 | borrador |
