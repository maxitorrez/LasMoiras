package ar.torres.moiras

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Widgets v1 §1: el puente admite solo las rutas exactas de los widgets (GET); W9 vive en el teléfono.
class ReglasWidgetsTest {
    @Test fun rutasDeWidgetsSoloGetExacto() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado", null))
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado/historial", null))
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/clima", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/clima", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/estado/historial", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/clima/x", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/climax", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado/otra", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado/historial/x", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/clima?lat=1", null))
    }

    // W1: cuotas de Claude, solo GET exacto
    @Test fun cuotasDeClaude() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/claude/cuotas", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/claude/cuotas", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/claude/cuotas/x", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/claude", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/claude/otra", null))
    }

    // W6: lo que suena en la PC, solo GET exacto
    @Test fun multimedia() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/multimedia", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/multimedia", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/multimedia/x", null))
    }

    // W4: lista por GET exacto; cerrar solo POST por pid numérico con {} o {confirmacion}
    @Test fun procesos() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/procesos", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/procesos/x", null))
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/procesos/todos", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/todos", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/procesos/todos/x", null))
        // R10-3 (revisión T-27): el 1.er toque lleva el ref opaco de la lista (22 caracteres base64url); {} ya no
        assertTrue(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", """{"ref":"MfmlWkoyQomLFaFru5PmzA"}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", """{"ref":"corto"}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", """{"ref":"MfmlWkoyQomLFaFru5PmzA!"}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", """{"ref":3}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", """{"ref":"MfmlWkoyQomLFaFru5PmzA","confirmacion":"abcdefghijklmnop_-12"}"""))
        assertTrue(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", """{"confirmacion":"abcdefghijklmnop_-12"}"""))
        // Las acciones de la botonera siguen admitiendo {}
        assertTrue(ReglasPuente.solicitudPermitida("POST", "/api/v1/acciones/volumen-mas", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/procesos/1234/cerrar", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/cerrar", """{"otra":1}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/12a/cerrar", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/12345678/cerrar", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/../cerrar", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/procesos/1234/matar", "{}"))
    }

    // 10d: sitios (W7), GitHub (W8) y pendientes (W10), solo GET exacto
    @Test fun tanda10d() {
        for (r in listOf("/api/v1/sitios", "/api/v1/github", "/api/v1/pendientes")) {
            assertTrue(r, ReglasPuente.solicitudPermitida("GET", r, null))
            assertFalse(r, ReglasPuente.solicitudPermitida("POST", r, "{}"))
            assertFalse(r, ReglasPuente.solicitudPermitida("GET", "$r/x", null))
            assertFalse(r, ReglasPuente.solicitudPermitida("GET", "${r}x", null))
        }
    }

    // W2: detalle de sesión solo por id con forma de UUID, solo GET
    @Test fun detalleDeSesion() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/sesiones/6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e/detalle", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/sesiones/6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e/detalle", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/sesiones/../x/detalle", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/sesiones/6D7DACBC-5DC8-44D3-AA75-FFBDAAF9FD3E/detalle", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/sesiones/6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/sesiones", null))
    }

    // W9: el temporizador lo cuenta el nativo; la interfaz solo pide segundos enteros entre 1 s y 3 h.
    @Test fun segundosDelTemporizador() {
        assertTrue(ReglasPuente.segundosTemporizadorValidos(1))
        assertTrue(ReglasPuente.segundosTemporizadorValidos(25 * 60))
        assertTrue(ReglasPuente.segundosTemporizadorValidos(3 * 3600))
        assertFalse(ReglasPuente.segundosTemporizadorValidos(0))
        assertFalse(ReglasPuente.segundosTemporizadorValidos(-5))
        assertFalse(ReglasPuente.segundosTemporizadorValidos(3 * 3600 + 1))
    }
}
