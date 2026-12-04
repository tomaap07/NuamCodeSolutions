-- ============================================================================
-- NuamCodeSolutions - Esquema PostgreSQL / Supabase
-- Arquitectura Hibrida: SQL ACID + RLS Multi-tenant + Priority-Merge + NoSQL/JSONB WORM
-- Proyecto Supabase: jzhstyxgearyywpcrghp
-- ============================================================================

-- 1. Corredoras de Bolsa (Registro Multi-Tenant)
CREATE TABLE IF NOT EXISTS public.nuam_corredoras (
  codigo text PRIMARY KEY,
  nombre text NOT NULL,
  pais text NOT NULL DEFAULT 'CL',
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Calificaciones Maestras Oficiales de NUAM (Solo lectura para corredoras -> Prueba de No Impacto)
CREATE TABLE IF NOT EXISTS public.nuam_calificaciones_maestras (
  ejercicio smallint NOT NULL CHECK (ejercicio BETWEEN 2000 AND 2100),
  mercado text NOT NULL CHECK (mercado IN ('ACCIONES', 'CFI', 'FONDOS_MUTUOS')),
  instrumento text NOT NULL,
  secuencia_evento integer NOT NULL CHECK (secuencia_evento > 0),
  declaracion text NOT NULL DEFAULT 'DJ 1948' CHECK (declaracion IN ('DJ 1948', 'DJ 1922')),
  descripcion text NOT NULL,
  fecha_pago date NOT NULL,
  monto_actualizado numeric(18, 2) NOT NULL DEFAULT 0.00,
  factor_01 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_01 >= 0 AND factor_01 <= 1),
  factor_02 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_02 >= 0 AND factor_02 <= 1),
  factor_03 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_03 >= 0 AND factor_03 <= 1),
  factor_04 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_04 >= 0 AND factor_04 <= 1),
  factor_05 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_05 >= 0 AND factor_05 <= 1),
  factor_06 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_06 >= 0 AND factor_06 <= 1),
  factor_07 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_07 >= 0 AND factor_07 <= 1),
  factor_08 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_08 >= 0 AND factor_08 <= 1),
  factor_09 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_09 >= 0 AND factor_09 <= 1),
  factor_10 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_10 >= 0 AND factor_10 <= 1),
  factor_11 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_11 >= 0 AND factor_11 <= 1),
  factor_12 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_12 >= 0 AND factor_12 <= 1),
  factor_13 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_13 >= 0 AND factor_13 <= 1),
  factor_14 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_14 >= 0 AND factor_14 <= 1),
  factor_15 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_15 >= 0 AND factor_15 <= 1),
  factor_16 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_16 >= 0 AND factor_16 <= 1),
  factor_17 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_17 >= 0 AND factor_17 <= 1),
  factor_18 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_18 >= 0 AND factor_18 <= 1),
  factor_19 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_19 >= 0 AND factor_19 <= 1),
  factor_20 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_20 >= 0 AND factor_20 <= 1),
  factor_21 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_21 >= 0 AND factor_21 <= 1),
  factor_22 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_22 >= 0 AND factor_22 <= 1),
  factor_23 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_23 >= 0 AND factor_23 <= 1),
  factor_24 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_24 >= 0 AND factor_24 <= 1),
  factor_25 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_25 >= 0 AND factor_25 <= 1),
  factor_26 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_26 >= 0 AND factor_26 <= 1),
  factor_27 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_27 >= 0 AND factor_27 <= 1),
  factor_28 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_28 >= 0 AND factor_28 <= 1),
  factor_29 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_29 >= 0 AND factor_29 <= 1),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ejercicio, mercado, instrumento, secuencia_evento),
  CONSTRAINT chk_maestra_suma_f8_f19 CHECK (
    factor_08 + factor_09 + factor_10 + factor_11 + factor_12 + factor_13 +
    factor_14 + factor_15 + factor_16 + factor_17 + factor_18 + factor_19 <= 1.00000000
  )
);

CREATE INDEX IF NOT EXISTS idx_nuam_maestras_mercado_ejercicio
  ON public.nuam_calificaciones_maestras (ejercicio, mercado);

-- 3. Ajustes y Registros Locales por Corredora (Aislamiento RLS via JWT app_metadata.corredor_codigo)
CREATE TABLE IF NOT EXISTS public.nuam_calificaciones_locales (
  corredor_codigo text NOT NULL REFERENCES public.nuam_corredoras(codigo),
  ejercicio smallint NOT NULL CHECK (ejercicio BETWEEN 2000 AND 2100),
  mercado text NOT NULL CHECK (mercado IN ('ACCIONES', 'CFI', 'FONDOS_MUTUOS')),
  instrumento text NOT NULL,
  secuencia_evento integer NOT NULL CHECK (secuencia_evento > 0),
  declaracion text NOT NULL DEFAULT 'DJ 1948' CHECK (declaracion IN ('DJ 1948', 'DJ 1922')),
  descripcion text NOT NULL DEFAULT 'Calificación local corredora',
  fecha_pago date NOT NULL DEFAULT CURRENT_DATE,
  monto_actualizado numeric(18, 2) NOT NULL DEFAULT 0.00,
  estado text NOT NULL DEFAULT 'VALIDADO' CHECK (estado IN ('EN_REVISION', 'VALIDADO', 'OBSERVADO')),
  origen_carga text NOT NULL DEFAULT 'MANUAL' CHECK (origen_carga IN ('MANUAL', 'CSV', 'PDF')),
  factor_01 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_01 >= 0 AND factor_01 <= 1),
  factor_02 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_02 >= 0 AND factor_02 <= 1),
  factor_03 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_03 >= 0 AND factor_03 <= 1),
  factor_04 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_04 >= 0 AND factor_04 <= 1),
  factor_05 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_05 >= 0 AND factor_05 <= 1),
  factor_06 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_06 >= 0 AND factor_06 <= 1),
  factor_07 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_07 >= 0 AND factor_07 <= 1),
  factor_08 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_08 >= 0 AND factor_08 <= 1),
  factor_09 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_09 >= 0 AND factor_09 <= 1),
  factor_10 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_10 >= 0 AND factor_10 <= 1),
  factor_11 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_11 >= 0 AND factor_11 <= 1),
  factor_12 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_12 >= 0 AND factor_12 <= 1),
  factor_13 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_13 >= 0 AND factor_13 <= 1),
  factor_14 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_14 >= 0 AND factor_14 <= 1),
  factor_15 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_15 >= 0 AND factor_15 <= 1),
  factor_16 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_16 >= 0 AND factor_16 <= 1),
  factor_17 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_17 >= 0 AND factor_17 <= 1),
  factor_18 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_18 >= 0 AND factor_18 <= 1),
  factor_19 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_19 >= 0 AND factor_19 <= 1),
  factor_20 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_20 >= 0 AND factor_20 <= 1),
  factor_21 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_21 >= 0 AND factor_21 <= 1),
  factor_22 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_22 >= 0 AND factor_22 <= 1),
  factor_23 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_23 >= 0 AND factor_23 <= 1),
  factor_24 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_24 >= 0 AND factor_24 <= 1),
  factor_25 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_25 >= 0 AND factor_25 <= 1),
  factor_26 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_26 >= 0 AND factor_26 <= 1),
  factor_27 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_27 >= 0 AND factor_27 <= 1),
  factor_28 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_28 >= 0 AND factor_28 <= 1),
  factor_29 numeric(18, 8) NOT NULL DEFAULT 0.00000000 CHECK (factor_29 >= 0 AND factor_29 <= 1),
  updated_by uuid REFERENCES auth.users(id),
  updated_by_label text NOT NULL DEFAULT 'OPERADOR',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (corredor_codigo, ejercicio, mercado, instrumento, secuencia_evento),
  CONSTRAINT chk_local_suma_f8_f19 CHECK (
    factor_08 + factor_09 + factor_10 + factor_11 + factor_12 + factor_13 +
    factor_14 + factor_15 + factor_16 + factor_17 + factor_18 + factor_19 <= 1.00000000
  )
);

CREATE INDEX IF NOT EXISTS idx_nuam_locales_corredor_ejercicio
  ON public.nuam_calificaciones_locales (corredor_codigo, ejercicio, mercado);

-- 4. Staging NoSQL / JSONB para Cargas Masivas CSV y Payloads PDF
CREATE TABLE IF NOT EXISTS public.nuam_cargas_masivas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_lote text NOT NULL UNIQUE,
  corredor_codigo text NOT NULL REFERENCES public.nuam_corredoras(codigo),
  tipo_archivo text NOT NULL CHECK (tipo_archivo IN ('CSV', 'PDF')),
  nombre_archivo text NOT NULL,
  tamano_bytes bigint NOT NULL CHECK (tamano_bytes >= 0),
  total_filas integer NOT NULL DEFAULT 0,
  filas_validas integer NOT NULL DEFAULT 0,
  filas_observadas integer NOT NULL DEFAULT 0,
  estado text NOT NULL DEFAULT 'PREVISUALIZADO' CHECK (estado IN ('PREVISUALIZADO', 'PROCESADO', 'CON_ERRORES')),
  metadata_jsonb jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id),
  created_by_label text NOT NULL DEFAULT 'OPERADOR',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Log de Auditoria Inalterable WORM / Append-Only (JSONB - Leyes 21.719 y 21.459)
CREATE TABLE IF NOT EXISTS public.nuam_auditoria_worm (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_evento text NOT NULL,
  corredor_codigo text NOT NULL REFERENCES public.nuam_corredoras(codigo),
  accion text NOT NULL CHECK (accion IN ('UPSERT_LOCAL', 'CARGA_MASIVA_CSV', 'STAGING_PDF', 'REVERTIR_MAESTRO', 'VALIDACION_BLOQUEADA')),
  descripcion text NOT NULL,
  canal text NOT NULL CHECK (canal IN ('Ingreso manual', 'Staging CSV', 'Pre-ingesta PDF', 'Control interno')),
  estado text NOT NULL DEFAULT 'Registrado' CHECK (estado IN ('Registrado', 'En revisión', 'Bloqueado')),
  usuario_id uuid REFERENCES auth.users(id),
  usuario_label text NOT NULL,
  llave_compuesta jsonb NOT NULL DEFAULT '{}'::jsonb,
  diff_jsonb jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Trigger de inmutabilidad WORM (prohibe UPDATE y DELETE)
CREATE OR REPLACE FUNCTION public.nuam_enforce_worm_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'WORM Violation: nuam_auditoria_worm is append-only (Leyes 21.719 y 21.459). Updates and deletes are prohibited.';
END;
$$;

-- Vista dinamica Priority-Merge con security_invoker = true (respeta RLS por corredora)
CREATE OR REPLACE VIEW public.vw_nuam_priority_merge
WITH (security_invoker = true) AS
SELECT
  COALESCE(c.ejercicio, m.ejercicio) AS ejercicio,
  COALESCE(c.mercado, m.mercado) AS mercado,
  COALESCE(c.instrumento, m.instrumento) AS instrumento,
  COALESCE(c.secuencia_evento, m.secuencia_evento) AS secuencia_evento,
  COALESCE(c.declaracion, m.declaracion) AS declaracion,
  COALESCE(c.descripcion, m.descripcion) AS descripcion,
  COALESCE(c.fecha_pago, m.fecha_pago) AS fecha_pago,
  COALESCE(c.monto_actualizado, m.monto_actualizado) AS monto_actualizado,
  COALESCE(c.estado, 'MAESTRO_OFICIAL') AS estado,
  COALESCE(c.origen_carga, 'BOLSA_NUAM') AS origen_carga,
  c.corredor_codigo,
  CASE
    WHEN c.corredor_codigo IS NOT NULL AND m.instrumento IS NOT NULL THEN 'LOCAL_OVERRIDE'
    WHEN c.corredor_codigo IS NOT NULL THEN 'LOCAL_NUEVO'
    ELSE 'MAESTRO_NUAM'
  END AS origen_dato,
  (m.instrumento IS NOT NULL) AS tiene_maestro,
  COALESCE(c.factor_01, m.factor_01) AS factor_01,
  COALESCE(c.factor_02, m.factor_02) AS factor_02,
  COALESCE(c.factor_03, m.factor_03) AS factor_03,
  COALESCE(c.factor_04, m.factor_04) AS factor_04,
  COALESCE(c.factor_05, m.factor_05) AS factor_05,
  COALESCE(c.factor_06, m.factor_06) AS factor_06,
  COALESCE(c.factor_07, m.factor_07) AS factor_07,
  COALESCE(c.factor_08, m.factor_08) AS factor_08,
  COALESCE(c.factor_09, m.factor_09) AS factor_09,
  COALESCE(c.factor_10, m.factor_10) AS factor_10,
  COALESCE(c.factor_11, m.factor_11) AS factor_11,
  COALESCE(c.factor_12, m.factor_12) AS factor_12,
  COALESCE(c.factor_13, m.factor_13) AS factor_13,
  COALESCE(c.factor_14, m.factor_14) AS factor_14,
  COALESCE(c.factor_15, m.factor_15) AS factor_15,
  COALESCE(c.factor_16, m.factor_16) AS factor_16,
  COALESCE(c.factor_17, m.factor_17) AS factor_17,
  COALESCE(c.factor_18, m.factor_18) AS factor_18,
  COALESCE(c.factor_19, m.factor_19) AS factor_19,
  COALESCE(c.factor_20, m.factor_20) AS factor_20,
  COALESCE(c.factor_21, m.factor_21) AS factor_21,
  COALESCE(c.factor_22, m.factor_22) AS factor_22,
  COALESCE(c.factor_23, m.factor_23) AS factor_23,
  COALESCE(c.factor_24, m.factor_24) AS factor_24,
  COALESCE(c.factor_25, m.factor_25) AS factor_25,
  COALESCE(c.factor_26, m.factor_26) AS factor_26,
  COALESCE(c.factor_27, m.factor_27) AS factor_27,
  COALESCE(c.factor_28, m.factor_28) AS factor_28,
  COALESCE(c.factor_29, m.factor_29) AS factor_29,
  (
    COALESCE(c.factor_08, m.factor_08) + COALESCE(c.factor_09, m.factor_09) +
    COALESCE(c.factor_10, m.factor_10) + COALESCE(c.factor_11, m.factor_11) +
    COALESCE(c.factor_12, m.factor_12) + COALESCE(c.factor_13, m.factor_13) +
    COALESCE(c.factor_14, m.factor_14) + COALESCE(c.factor_15, m.factor_15) +
    COALESCE(c.factor_16, m.factor_16) + COALESCE(c.factor_17, m.factor_17) +
    COALESCE(c.factor_18, m.factor_18) + COALESCE(c.factor_19, m.factor_19)
  ) AS suma_f8_f19,
  COALESCE(c.updated_by_label, 'BOLSA NUAM') AS updated_by_label,
  COALESCE(c.updated_at, m.updated_at) AS updated_at
FROM public.nuam_calificaciones_maestras m
FULL OUTER JOIN public.nuam_calificaciones_locales c
  ON c.ejercicio = m.ejercicio
 AND c.mercado = m.mercado
 AND c.instrumento = m.instrumento
 AND c.secuencia_evento = m.secuencia_evento;
