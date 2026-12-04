import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

export const SUPABASE_URL = "https://jzhstyxgearyywpcrghp.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_lhUb3P_oVIDLfRMze6MgsA_jgZK7j49";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export const DEMO_ACCOUNTS = [
  {
    codigo: "CL-00381",
    nombre: "Corredora Andina de Valores S.A.",
    operador: "OP-018 · Corredora Andina",
    email: "operador.andina@nuamcode.dev",
    password: "NuamDemo2026!",
  },
  {
    codigo: "CL-00412",
    nombre: "Corredora Pacífico Bursátil S.A.",
    operador: "OP-024 · Corredora Pacífico",
    email: "operador.pacifico@nuamcode.dev",
    password: "NuamDemo2026!",
  },
];

const SCALE = 100_000_000n;
export const MAX_SUM_F8_F19 = SCALE; // 1.00000000

/**
 * Convierte un texto/número decimal a entero escalado por 10^8 usando BigInt
 * (evita errores de precisión binaria de punto flotante).
 */
export function toScaledInt(raw) {
  if (raw === null || raw === undefined) return 0n;
  const cleaned = String(raw).trim().replace(",", ".");
  if (!cleaned) return 0n;
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error(`Formato decimal inválido: "${raw}"`);
  }
  const negative = cleaned.startsWith("-");
  const abs = negative ? cleaned.slice(1) : cleaned;
  const [intPart, fracPart = ""] = abs.split(".");
  const paddedFrac = (fracPart + "00000000").slice(0, 8);
  const value = BigInt(intPart) * SCALE + BigInt(paddedFrac);
  return negative ? -value : value;
}

export function formatScaled8(bi) {
  const negative = bi < 0n;
  const abs = negative ? -bi : bi;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(8, "0");
  return `${negative ? "-" : ""}${intPart}.${fracPart}`;
}

export function normalizeDecimal8(raw) {
  return formatScaled8(toScaledInt(raw));
}

/**
 * Calcula la suma exacta de los factores F08 a F19 a 8 decimales.
 */
export function sumFactors8to19(record) {
  let sum = 0n;
  for (let i = 8; i <= 19; i += 1) {
    const key = `factor_${String(i).padStart(2, "0")}`;
    try {
      const scaled = toScaledInt(record?.[key] ?? "0");
      if (scaled < 0n || scaled > SCALE) {
        return {
          scaled: sum,
          formatted: formatScaled8(sum),
          isValid: false,
          outOfRange: key,
        };
      }
      sum += scaled;
    } catch {
      return {
        scaled: sum,
        formatted: formatScaled8(sum),
        isValid: false,
        parseError: key,
      };
    }
  }
  return {
    scaled: sum,
    formatted: formatScaled8(sum),
    isValid: sum <= MAX_SUM_F8_F19,
  };
}

function splitCsvLine(line, delimiter) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parsea un archivo CSV de calificaciones (soporta ',' o ';') y valida cada fila
 * con aritmética exacta BigInt (8 decimales).
 */
export function parseCsvText(text) {
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("El archivo CSV debe incluir fila de encabezados y al menos una fila de datos.");
  }

  const headerLine = lines[0];
  const delimiter = headerLine.split(";").length > headerLine.split(",").length ? ";" : ",";
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/\s+/g, "_")
  );

  const requiredCols = ["ejercicio", "mercado", "instrumento", "secuencia_evento"];
  for (const req of requiredCols) {
    if (!headers.includes(req)) {
      throw new Error(`Falta la columna obligatoria "${req}" en el encabezado CSV.`);
    }
  }

  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? "";
    });

    const row = {
      fila: i,
      ejercicio: Number.parseInt(obj.ejercicio, 10),
      mercado: String(obj.mercado || "").trim().toUpperCase(),
      instrumento: String(obj.instrumento || "").trim().toUpperCase(),
      secuencia_evento: Number.parseInt(obj.secuencia_evento, 10),
      declaracion: String(obj.declaracion || "DJ 1948").trim().toUpperCase(),
      descripcion: String(obj.descripcion || "Carga masiva CSV").trim(),
      fecha_pago: String(obj.fecha_pago || new Date().toISOString().slice(0, 10)).trim(),
      monto_actualizado: String(obj.monto_actualizado || "0.00").trim().replace(",", "."),
    };

    const rowErrors = [];
    if (!Number.isInteger(row.ejercicio) || row.ejercicio < 2000 || row.ejercicio > 2100) {
      rowErrors.push("Ejercicio inválido");
    }
    if (!["ACCIONES", "CFI", "FONDOS_MUTUOS"].includes(row.mercado)) {
      rowErrors.push("Mercado debe ser ACCIONES, CFI o FONDOS_MUTUOS");
    }
    if (!row.instrumento) {
      rowErrors.push("Instrumento vacío");
    }
    if (!Number.isInteger(row.secuencia_evento) || row.secuencia_evento <= 0) {
      rowErrors.push("Secuencia evento inválida");
    }

    for (let f = 1; f <= 29; f += 1) {
      const key = `factor_${String(f).padStart(2, "0")}`;
      const shortKey = `f${f}`;
      const rawFactor = obj[key] ?? obj[shortKey] ?? "0";
      try {
        const scaled = toScaledInt(rawFactor);
        if (scaled < 0n || scaled > SCALE) {
          rowErrors.push(`${key} fuera de rango [0, 1]`);
        }
        row[key] = formatScaled8(scaled);
      } catch {
        rowErrors.push(`${key} no es decimal válido`);
        row[key] = "0.00000000";
      }
    }

    const sumInfo = sumFactors8to19(row);
    row.suma_f8_f19 = sumInfo.formatted;
    if (!sumInfo.isValid) {
      rowErrors.push(`Σ(F8..F19) = ${sumInfo.formatted} > 1.00000000`);
    }

    row._valido = rowErrors.length === 0;
    row._errores = rowErrors;
    rows.push(row);
  }

  return rows;
}
