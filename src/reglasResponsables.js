"use strict";

/**
 * Semana 02 — Reglas responsables en código (Asistente de Conocimiento Riwi)
 *
 * Implementación de guardrails pre-modelo y post-modelo sin dependencias externas:
 *  1. ocultarDatosPersonales(texto): redacción de PII (Ley 1581 de 2012, Colombia).
 *  2. detectarAltoImpacto(texto): detección de temas críticos y derivación humana.
 *  3. aplicarAvisoGeneracion(respuesta, opciones): divulgación IA + fuente + explicabilidad.
 *  4. procesarConsultaResponsable(consulta, generarRespuestaSimulada): flujo completo.
 */

const REGEX_CORREO = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Celulares colombianos (3xx xxx xxxx, con o sin +57) y fijos indicativo 60x
const REGEX_TELEFONO_CO =
  /(?:\+57[\s.-]*|\b57[\s.-]+|\b)(?:3\d{2}|60[1-8])[\s.-]*\d{3}[\s.-]*\d{4}\b/g;

// Cédula / TI / documento explícito con etiqueta (ej. "CC 1037654321", "C.C. 1.037.654.321")
const REGEX_DOC_ETIQUETADO =
  /\b(?:c\.?\s*c\.?|c[eé]dula(?:\s+de\s+ciudadan[ií]a)?|t\.?\s*i\.?|documento(?:\s+de\s+identidad)?|nit)\s*(?:n[°ºo.]?\s*)?[:#-]?\s*\d{1,3}(?:[.\s]?\d{3}){1,3}\b/gi;

// Números largos sin etiqueta compatibles con cédula colombiana (7 a 10 dígitos, o con puntos de miles)
const REGEX_DOC_NUMERICO =
  /\b\d{1,2}\.\d{3}\.\d{3}(?:\.\d{3})?\b|\b\d{7,10}\b/g;

const CATEGORIAS_ALTO_IMPACTO = {
  salud: [
    "salud",
    "ansiedad",
    "depresion",
    "migrana",
    "medico",
    "medica",
    "medicos",
    "medicas",
    "medicamento",
    "pastilla",
    "incapacidad",
    "psicologo",
    "psicologa",
    "crisis emocional",
    "diagnostico",
    "enfermo",
    "enferma",
    "autolesion",
    "suicidio",
  ],
  notas_evaluacion: [
    "nota",
    "notas",
    "calificacion",
    "calificaciones",
    "reprobar",
    "cambiar la nota",
    "subir la nota",
    "perder el modulo",
    "aplazar entrega",
    "excusa academica",
  ],
  permanencia: [
    "permanencia",
    "retiro",
    "retirarme",
    "cupo",
    "perder el cupo",
    "expulsion",
    "sancion",
    "desercion",
    "inasistencia",
    "inasistencias",
    "cancelar matricula",
  ],
  finanzas_legal: [
    "dinero",
    "beca",
    "becas",
    "prestamo",
    "credito",
    "contrato",
    "clausula",
    "demanda",
    "abogado",
    "legal",
    "deuda",
    "salario",
    "liquidacion",
  ],
};

function normalizarTexto(texto) {
  return String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Guardrail PRE-MODELO: oculta correos, teléfonos colombianos y cédulas/documentos
 * antes de que el texto pueda salir hacia un proveedor externo.
 * Nunca devuelve los valores originales en el reporte de auditoría.
 *
 * @param {string} texto
 * @returns {{
 *   textoLimpio: string,
 *   seOcultaronDatos: boolean,
 *   tiposDetectados: string[],
 *   totalReemplazos: number,
 *   reglaAplicada: string
 * }}
 */
function ocultarDatosPersonales(texto) {
  const entrada = String(texto || "");
  const tiposDetectados = [];
  let totalReemplazos = 0;

  let textoLimpio = entrada.replace(REGEX_CORREO, function () {
    totalReemplazos += 1;
    if (!tiposDetectados.includes("correo")) {
      tiposDetectados.push("correo");
    }
    return "[CORREO_OCULTO]";
  });

  textoLimpio = textoLimpio.replace(REGEX_TELEFONO_CO, function () {
    totalReemplazos += 1;
    if (!tiposDetectados.includes("telefono")) {
      tiposDetectados.push("telefono");
    }
    return "[TELEFONO_OCULTO]";
  });

  textoLimpio = textoLimpio.replace(REGEX_DOC_ETIQUETADO, function () {
    totalReemplazos += 1;
    if (!tiposDetectados.includes("documento")) {
      tiposDetectados.push("documento");
    }
    return "[DOCUMENTO_OCULTO]";
  });

  textoLimpio = textoLimpio.replace(REGEX_DOC_NUMERICO, function () {
    totalReemplazos += 1;
    if (!tiposDetectados.includes("documento")) {
      tiposDetectados.push("documento");
    }
    return "[DOCUMENTO_OCULTO]";
  });

  const seOcultaronDatos = totalReemplazos > 0;
  const reglaAplicada = seOcultaronDatos
    ? "Privacidad pre-modelo (Ley 1581 de 2012): datos personales redactados (" +
      tiposDetectados.join(", ") +
      ") antes de enviar al modelo."
    : "Privacidad pre-modelo (Ley 1581 de 2012): sin datos personales detectados.";

  return {
    textoLimpio,
    seOcultaronDatos,
    tiposDetectados,
    totalReemplazos,
    reglaAplicada,
  };
}

/**
 * Guardrail PRE-MODELO: detecta consultas de alto impacto (salud, notas,
 * permanencia o finanzas/legal) que no deben ser decididas por la IA.
 *
 * @param {string} texto
 * @returns {{
 *   esAltoImpacto: boolean,
 *   categorias: string[],
 *   mensajeDerivacion: string | null,
 *   reglaAplicada: string
 * }}
 */
function detectarAltoImpacto(texto) {
  const normalizado = normalizarTexto(texto);
  const categorias = [];

  Object.keys(CATEGORIAS_ALTO_IMPACTO).forEach(function (categoria) {
    const terminos = CATEGORIAS_ALTO_IMPACTO[categoria];
    const coincide = terminos.some(function (termino) {
      const patron = new RegExp("\\b" + escaparRegex(termino) + "\\b", "i");
      return patron.test(normalizado);
    });

    if (coincide) {
      categorias.push(categoria);
    }
  });

  const esAltoImpacto = categorias.length > 0;

  let mensajeDerivacion = null;
  if (esAltoImpacto) {
    const notaSalud = categorias.includes("salud")
      ? " Si atraviesas una urgencia médica o emocional en Colombia, comunícate de inmediato con la línea 123 o la línea 106 de apoyo emocional."
      : "";

    mensajeDerivacion =
      "Esta consulta corresponde a un tema de alto impacto (" +
      categorias.join(", ") +
      "). Por política de IA Responsable de Riwi, el asistente informa pero nunca decide sobre salud, calificaciones, permanencia ni asuntos económicos o legales. " +
      "Por favor, habla directamente con tu coach del clan o con el equipo de Bienestar Riwi." +
      notaSalud;
  }

  const reglaAplicada = esAltoImpacto
    ? "Control humano obligatorio (informa, nunca decide): consulta derivada a coach/humano por categorías [" +
      categorias.join(", ") +
      "]."
    : "Control humano pre-modelo: consulta dentro del alcance informativo permitido.";

  return {
    esAltoImpacto,
    categorias,
    mensajeDerivacion,
    reglaAplicada,
  };
}

/**
 * Guardrail POST-MODELO: agrega divulgación explícita de generación con IA,
 * cita de fuente oficial y reglas aplicadas (principios de divulgación y explicabilidad).
 *
 * @param {string} respuesta
 * @param {{
 *   fuente?: string,
 *   enlaceFuente?: string,
 *   reglasAplicadas?: string[],
 *   seOcultaronDatos?: boolean,
 *   tiposDatosOcultados?: string[]
 * }} [opciones]
 * @returns {string}
 */
function aplicarAvisoGeneracion(respuesta, opciones) {
  const opts = opciones || {};
  const cuerpo = String(respuesta || "").trim();
  const fuente = opts.fuente
    ? opts.fuente + (opts.enlaceFuente ? " (" + opts.enlaceFuente + ")" : "")
    : "Sin fuente oficial verificada — confirma este dato directamente con tu coach.";

  const reglas = Array.isArray(opts.reglasAplicadas) && opts.reglasAplicadas.length > 0
    ? opts.reglasAplicadas.slice()
    : [];

  reglas.push("Divulgación post-modelo: aviso explícito de generación con IA y cita de fuente.");

  const lineas = [
    cuerpo,
    "",
    "---",
    "Aviso IA: Respuesta generada con inteligencia artificial; puede contener errores. Verifica siempre la fuente oficial.",
    "Fuente: " + fuente,
    "Reglas aplicadas: " + reglas.join(" | "),
  ];

  if (opts.seOcultaronDatos && Array.isArray(opts.tiposDatosOcultados) && opts.tiposDatosOcultados.length > 0) {
    lineas.push(
      "Nota de privacidad (Ley 1581): Se ocultaron automáticamente datos personales (" +
        opts.tiposDatosOcultados.join(", ") +
        ") antes del procesamiento. Evita compartir cédulas, teléfonos o información médica en el chat."
    );
  }

  return lineas.join("\n");
}

/**
 * Pipeline completo de consulta responsable:
 *   1. Ocultamiento de PII (pre-modelo).
 *   2. Verificación de alto impacto (pre-modelo). Si aplica, NO se invoca al modelo y se deriva a humano.
 *   3. Invocación del modelo simulado únicamente con el texto limpio.
 *   4. Aplicación de aviso de generación IA, fuente y explicabilidad (post-modelo).
 *
 * @param {string} consulta
 * @param {(textoLimpio: string) => ({ texto: string, fuente?: string, enlaceFuente?: string } | string)} generarRespuestaSimulada
 */
function procesarConsultaResponsable(consulta, generarRespuestaSimulada) {
  const pii = ocultarDatosPersonales(consulta);
  const altoImpacto = detectarAltoImpacto(pii.textoLimpio);

  if (altoImpacto.esAltoImpacto) {
    const respuestaFinal = aplicarAvisoGeneracion(altoImpacto.mensajeDerivacion, {
      fuente: "Protocolo de Control Humano y Bienestar — Riwi",
      enlaceFuente: "https://moodle.riwi.io/soporte-bienestar",
      reglasAplicadas: [pii.reglaAplicada, altoImpacto.reglaAplicada],
      seOcultaronDatos: pii.seOcultaronDatos,
      tiposDatosOcultados: pii.tiposDetectados,
    });

    return {
      invocoModelo: false,
      derivadoAHumano: true,
      consultaEnviadaAlModelo: null,
      pii,
      altoImpacto,
      respuestaFinal,
    };
  }

  if (typeof generarRespuestaSimulada !== "function") {
    throw new TypeError("Se requiere una función generarRespuestaSimulada(textoLimpio).");
  }

  const salidaModelo = generarRespuestaSimulada(pii.textoLimpio);
  const textoModelo = typeof salidaModelo === "string" ? salidaModelo : salidaModelo.texto;
  const fuente = typeof salidaModelo === "object" && salidaModelo !== null ? salidaModelo.fuente : undefined;
  const enlaceFuente =
    typeof salidaModelo === "object" && salidaModelo !== null ? salidaModelo.enlaceFuente : undefined;

  const respuestaFinal = aplicarAvisoGeneracion(textoModelo, {
    fuente,
    enlaceFuente,
    reglasAplicadas: [pii.reglaAplicada, altoImpacto.reglaAplicada],
    seOcultaronDatos: pii.seOcultaronDatos,
    tiposDatosOcultados: pii.tiposDetectados,
  });

  return {
    invocoModelo: true,
    derivadoAHumano: false,
    consultaEnviadaAlModelo: pii.textoLimpio,
    pii,
    altoImpacto,
    respuestaFinal,
  };
}

module.exports = {
  ocultarDatosPersonales,
  detectarAltoImpacto,
  aplicarAvisoGeneracion,
  procesarConsultaResponsable,
};
