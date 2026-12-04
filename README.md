# NuamCodeSolutions

Plataforma web del **Mantenedor de Calificaciones Tributarias (DJ 1948 y DJ 1922)** conectada a **Supabase** (PostgreSQL + Auth + RLS Multi-tenant + Vista `Priority-Merge` + Log WORM/JSONB) y lista para despliegue en Vercel.

## Arquitectura conectada a Supabase

- **Base de datos relacional (ACID) y aislamiento Multi-Tenant (RLS):**
  - `nuam_corredoras`: directorio de corredoras participantes (`CL-00381`, `CL-00412`).
  - `nuam_calificaciones_maestras`: datos maestros oficiales de NUAM (solo lectura para las corredoras; garantiza la **Prueba de No Impacto**).
  - `nuam_calificaciones_locales`: ajustes y calificaciones locales por corredora con llave primaria compuesta (`corredor_codigo, ejercicio, mercado, instrumento, secuencia_evento`) y restricción matemática `NUMERIC(18,8)` (`Σ F08..F19 <= 1.00000000`). Aislamiento por fila usando `app_metadata.corredor_codigo` del JWT.
  - `vw_nuam_priority_merge`: vista dinámica (`WITH (security_invoker = true)`) que prioriza el ajuste local de la corredora autenticada sobre el maestro oficial de NUAM.
- **Capa documental y auditoría inalterable (NoSQL/JSONB + WORM):**
  - `nuam_cargas_masivas`: staging y métricas JSONB de lotes CSV y pre-ingesta de certificados PDF heterogéneos.
  - `nuam_auditoria_worm`: bitácora *append-only* protegida por trigger PostgreSQL (`trg_nuam_auditoria_worm_immutable`) que bloquea cualquier `UPDATE` o `DELETE` (cumplimiento Leyes 21.719 y 21.459).
- **Funciones RPC (`SECURITY INVOKER`):**
  - `nuam_upsert_calificacion`: valida 29 factores a 8 decimales, bloquea y audita si `Σ(F8..F19) > 1.00000000`, realiza `UPSERT` atómico y registra el *diff* JSONB en WORM.
  - `nuam_procesar_lote_csv`: procesa lotes CSV completos con aislamiento de filas inválidas, staging JSONB y auditoría.
  - `nuam_registrar_staging_pdf` y `nuam_registrar_reversion_log`.

## Cuentas demo multi-tenant (1 clic en la interfaz)

| Corredora | Código | Correo | Contraseña |
| :--- | :--- | :--- | :--- |
| Corredora Andina de Valores S.A. | `CL-00381` | `operador.andina@nuamcode.dev` | `NuamDemo2026!` |
| Corredora Pacífico Bursátil S.A. | `CL-00412` | `operador.pacifico@nuamcode.dev` | `NuamDemo2026!` |

> Inicia sesión con `CL-00381`, edita una calificación (ej. `CHILE`) y luego cambia a `CL-00412`: comprobarás en vivo que `CL-00412` sigue viendo el maestro oficial intacto (**Prueba de No Impacto**) y no tiene acceso a los logs WORM ni cargas de `CL-00381` (**RLS Multi-Tenant**).

## Ejecutar en local

Sirve la carpeta con cualquier servidor HTTP estático (requerido por ES Modules):

```bash
npx serve .
```

O abre directamente en Vercel (`vercel.json` ya configurado).

> Proyecto académico INACAP – Ingeniería Informática. No pertenece ni representa oficialmente a nuam Exchange.
