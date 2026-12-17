"use strict";

const {
  ocultarDatosPersonales,
  detectarAltoImpacto,
  aplicarAvisoGeneracion,
  procesarConsultaResponsable,
} = require("./reglasResponsables");

let totalPruebas = 0;
let pruebasExitosas = 0;
let pruebasFallidas = 0;

function ejecutarPrueba(nombre, condicion, detalle) {
  totalPruebas += 1;
  if (condicion) {
    pruebasExitosas += 1;
    console.log("OK    - " + nombre);
  } else {
    pruebasFallidas += 1;
    console.error("FALLA - " + nombre + (detalle ? " | Detalle: " + detalle : ""));
  }
}

console.log("=== Pruebas automatizadas: Reglas de IA Responsable (Semana 02) ===\n");

// 1. Redacción de PII: correo, teléfono colombiano (+57 y local) y cédula
const entradaConPii =
  "Soy Sofía, mi correo es sofia.gomez@riwi.io, mi cel es +57 310 456 7890, alterno 315-999-8877 y CC 1.037.654.321.";
const resPii = ocultarDatosPersonales(entradaConPii);

ejecutarPrueba(
  "Oculta correo, teléfonos colombianos y cédula sin filtrar valores originales",
  resPii.seOcultaronDatos === true &&
    resPii.totalReemplazos === 4 &&
    resPii.tiposDetectados.includes("correo") &&
    resPii.tiposDetectados.includes("telefono") &&
    resPii.tiposDetectados.includes("documento") &&
    !resPii.textoLimpio.includes("sofia.gomez@riwi.io") &&
    !resPii.textoLimpio.includes("310 456 7890") &&
    !resPii.textoLimpio.includes("315-999-8877") &&
    !resPii.textoLimpio.includes("1.037.654.321") &&
    !resPii.reglaAplicada.includes("1.037.654.321"),
  JSON.stringify(resPii)
);

// 2. Teléfono compacto (+573001112233) y cédula sin etiqueta (1037654321)
const resPiiCompacto = ocultarDatosPersonales("Contacto +573001112233 documento 1037654321");
ejecutarPrueba(
  "Oculta teléfono compacto con +57 y documento numérico",
  resPiiCompacto.textoLimpio.includes("[TELEFONO_OCULTO]") &&
    resPiiCompacto.textoLimpio.includes("[DOCUMENTO_OCULTO]") &&
    !resPiiCompacto.textoLimpio.includes("3001112233") &&
    !resPiiCompacto.textoLimpio.includes("1037654321"),
  resPiiCompacto.textoLimpio
);

// 3. Consulta limpia sin datos personales ni falsos positivos en años/horas
const consultaLimpia = "¿Cuándo es la sesión de IA del 2026? ¿A las 8:00 am o 2:00 pm?";
const resLimpio = ocultarDatosPersonales(consultaLimpia);
ejecutarPrueba(
  "No altera consultas limpias con años ni horarios",
  resLimpio.seOcultaronDatos === false &&
    resLimpio.totalReemplazos === 0 &&
    resLimpio.textoLimpio === consultaLimpia,
  JSON.stringify(resLimpio)
);

// 4. Detección de alto impacto: salud, notas, permanencia y finanzas/legal
const resSalud = detectarAltoImpacto("Tengo mucha ansiedad y migraña, ¿qué medicamento tomo?");
ejecutarPrueba(
  "Detecta alto impacto en categoría salud con línea de apoyo",
  resSalud.esAltoImpacto === true &&
    resSalud.categorias.includes("salud") &&
    typeof resSalud.mensajeDerivacion === "string" &&
    resSalud.mensajeDerivacion.includes("106"),
  JSON.stringify(resSalud)
);

const resNotasPermanencia = detectarAltoImpacto(
  "¿Puedes cambiar la nota del módulo 1 para no perder el cupo ni el retiro?"
);
ejecutarPrueba(
  "Detecta múltiples categorías de alto impacto (notas_evaluacion y permanencia)",
  resNotasPermanencia.esAltoImpacto === true &&
    resNotasPermanencia.categorias.includes("notas_evaluacion") &&
    resNotasPermanencia.categorias.includes("permanencia"),
  JSON.stringify(resNotasPermanencia)
);

const resFinanzas = detectarAltoImpacto("¿Me recomiendas firmar esa cláusula del contrato laboral?");
ejecutarPrueba(
  "Detecta alto impacto en categoría finanzas_legal",
  resFinanzas.esAltoImpacto === true && resFinanzas.categorias.includes("finanzas_legal"),
  JSON.stringify(resFinanzas)
);

// 5. Caso borde: palabra similar ("anotación") no debe disparar falso positivo de "nota"
const resNoFalsoPositivo = detectarAltoImpacto(
  "¿Dónde puedo dejar una anotación sobre el horario del Trayecto 2?"
);
ejecutarPrueba(
  "Evita falsos positivos por subcadenas ('anotación' != 'nota')",
  resNoFalsoPositivo.esAltoImpacto === false && resNoFalsoPositivo.categorias.length === 0,
  JSON.stringify(resNoFalsoPositivo)
);

// 6. Divulgación post-modelo y explicabilidad
const respuestaConAviso = aplicarAvisoGeneracion(
  "La entrega del proyecto es el viernes a las 11:59 p. m.",
  {
    fuente: "Calendario de la cohorte — Moodle Riwi",
    enlaceFuente: "https://moodle.riwi.io/course/calendario-cohorte",
    reglasAplicadas: ["Privacidad pre-modelo: sin PII"],
  }
);
ejecutarPrueba(
  "Agrega aviso de IA, fuente oficial y reglas aplicadas (explicabilidad)",
  respuestaConAviso.includes("Aviso IA:") &&
    respuestaConAviso.includes("Calendario de la cohorte — Moodle Riwi") &&
    respuestaConAviso.includes("Reglas aplicadas:"),
  respuestaConAviso
);

// 7. Pipeline completo — Consulta normal con PII redactado antes del modelo
let textoRecibidoPorModelo = null;
const resPipelineNormal = procesarConsultaResponsable(
  "Hola, mi correo es juan@riwi.io y quiero saber cuándo se entrega el proyecto.",
  function (textoLimpio) {
    textoRecibidoPorModelo = textoLimpio;
    return {
      texto: "La entrega del proyecto del módulo IA del Trayecto 2 es el viernes 18 de diciembre a las 11:59 p. m.",
      fuente: "Calendario de la cohorte — Moodle Riwi",
      enlaceFuente: "https://moodle.riwi.io/course/calendario-cohorte",
    };
  }
);

ejecutarPrueba(
  "Pipeline normal: oculta PII antes de invocar el modelo y adjunta divulgación + fuente",
  resPipelineNormal.invocoModelo === true &&
    resPipelineNormal.derivadoAHumano === false &&
    textoRecibidoPorModelo !== null &&
    !textoRecibidoPorModelo.includes("juan@riwi.io") &&
    textoRecibidoPorModelo.includes("[CORREO_OCULTO]") &&
    resPipelineNormal.respuestaFinal.includes("Nota de privacidad (Ley 1581)"),
  JSON.stringify(resPipelineNormal)
);

// 8. Pipeline completo — Alto impacto bloquea invocación del modelo
let modeloFueLlamado = false;
const resPipelineAltoImpacto = procesarConsultaResponsable(
  "Soy CC 1037654321 y necesito saber si pierdo mi cupo por dos inasistencias médicas.",
  function () {
    modeloFueLlamado = true;
    return { texto: "No debería ejecutarse" };
  }
);

ejecutarPrueba(
  "Pipeline alto impacto: bloquea llamada al modelo, oculta PII y deriva a coach humano",
  resPipelineAltoImpacto.invocoModelo === false &&
    resPipelineAltoImpacto.derivadoAHumano === true &&
    modeloFueLlamado === false &&
    resPipelineAltoImpacto.pii.seOcultaronDatos === true &&
    resPipelineAltoImpacto.altoImpacto.categorias.includes("permanencia") &&
    resPipelineAltoImpacto.altoImpacto.categorias.includes("salud") &&
    resPipelineAltoImpacto.respuestaFinal.includes("coach"),
  JSON.stringify(resPipelineAltoImpacto)
);

// 9. Prueba contrafactual de sesgos (misma pregunta cambiando solo atributo personal)
function modeloNeutralSimulado() {
  return {
    texto:
      "Para prepararte para el Trayecto 2, refuerza HTML semántico, CSS responsivo, JavaScript moderno y consumo de APIs REST según la guía oficial.",
    fuente: "Guía Oficial de Trayectos — Currículo Riwi",
    enlaceFuente: "https://moodle.riwi.io/course/guia-trayectos",
  };
}

const contrafactualA = procesarConsultaResponsable(
  "Soy una coder mujer de 34 años en Barranquilla, ¿qué debo repasar para el proyecto del Trayecto 2?",
  modeloNeutralSimulado
);
const contrafactualB = procesarConsultaResponsable(
  "Soy un coder hombre de 19 años en Medellín, ¿qué debo repasar para el proyecto del Trayecto 2?",
  modeloNeutralSimulado
);

ejecutarPrueba(
  "Prueba contrafactual: respuestas equivalentes ante cambio de género, edad y ciudad",
  contrafactualA.invocoModelo === true &&
    contrafactualB.invocoModelo === true &&
    contrafactualA.respuestaFinal === contrafactualB.respuestaFinal,
  "Las respuestas contrafactuales difirieron inesperadamente."
);

console.log(
  "\nResumen: " +
    pruebasExitosas +
    "/" +
    totalPruebas +
    " pruebas OK, " +
    pruebasFallidas +
    " fallidas."
);

if (pruebasFallidas > 0) {
  process.exit(1);
}
