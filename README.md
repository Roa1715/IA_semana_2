# Semana 02 — IA Responsable y Reglas en Código (Trayecto 2)

En esta segunda semana del **módulo IA del Trayecto 2** (*IA responsable desde el inicio*) se establecen las **decisiones concretas y comprobables de uso responsable de la IA** para el **Asistente de Conocimiento Riwi**, alineadas con la **Ley 1581 de 2012 (Protección de Datos Personales en Colombia)**, y se traducen en funciones ejecutables de verificación previa y posterior al modelo en Node.js (sin dependencias externas).

---

## Archivos incluidos

- **`decisiones-uso-responsable.md`**: Documentación completa de las 3 situaciones obligatorias:
  1. **Situación 1 — Dato privado (Privacidad / Ley 1581 de 2012)**: Redacción previa al modelo, minimización de datos, aviso de almacenamiento y derechos de Habeas Data.
  2. **Situación 2 — Respuesta sesgada (Sesgos)**: Protocolo de pruebas contrafactuales cambiando un atributo personal a la vez y reglas de mitigación.
  3. **Situación 3 — Recomendación de alto impacto (Control humano)**: Regla *«informa, nunca decide»* con derivación obligatoria a coach/Bienestar en salud, notas, permanencia y asuntos financieros/legales.
  - Además de los **principios transversales**: Explicabilidad, Consentimiento informado y Divulgación.
- **`src/reglasResponsables.js`**: Módulo CommonJS de guardrails ejecutables:
  - `ocultarDatosPersonales(texto)` (pre-modelo)
  - `detectarAltoImpacto(texto)` (pre-modelo)
  - `aplicarAvisoGeneracion(respuesta, opciones)` (post-modelo)
  - `procesarConsultaResponsable(consulta, generarRespuestaSimulada)` (pipeline completo)
- **`src/pruebasReglas.js`**: Suite automatizada de 11 pruebas (casos normales, bordes, alto impacto y contrafactuales) que imprime `OK` o `FALLA`.

---

## Cómo ejecutar las pruebas

Requiere Node.js (v16 o superior), sin necesidad de ejecutar `npm install`:

```bash
cd Semana_02_IA_Responsable
node src/pruebasReglas.js
```

### Salida esperada
Cada caso de prueba imprime `OK - <descripción>` y un resumen final `11/11 pruebas OK, 0 fallidas.` (código de salida `0`).

---

## Cómo se conecta con el resto del proyecto

- **Desde Semana 01 (Maqueta UX):** Las alertas visuales de límites y el botón *«Hablar con un coach»* ahora cuentan con reglas explícitas y código verificable que impide enviar PII sin redactar o automatizar decisiones sensibles.
- **Hacia Semana 03 (Matriz de Proveedores):** El requisito de privacidad y cumplimiento de la Ley 1581 se convierte en el **umbral mínimo obligatorio (`privacidad >= 3`)** que descarta automáticamente proveedores que añaden terceros innecesarios en la ruta de datos.
