package ar.torres.moiras

import org.json.JSONObject

data class Separada(val credencial: String?, val cuerpo: String)

/** Reglas puras del puente entre la interfaz web y Cloto (probadas en la JVM). */
object ReglasPuente {
    private val RUTA = Regex("""^/api/v1/[a-z0-9][a-z0-9./-]{0,79}$""")
    private val CONFIRMAR = Regex("""^/api/v1/emparejamientos/[0-9a-f]{32}/confirmar$""")
    private val CODIGO = Regex("""^[0-9]{6}$""")
    private val DISPOSITIVO = Regex("""^[A-Za-z0-9_-]{1,64}$""")
    private val CREDENCIAL = Regex("""^[A-Za-z0-9_-]{43}$""")

    private val DECISION = Regex("""^/api/v1/permisos/[A-Za-z0-9_-]{22}/decision$""")
    private val TOKEN_CONFIRMACION = Regex("""^[A-Za-z0-9_-]{16,64}$""")
    private val ACCION = Regex("""^/api/v1/acciones/[a-z0-9][a-z0-9.-]{0,39}$""")
    private val ID_ACCION = Regex("""^[a-z0-9][a-z0-9.-]{0,39}$""")
    private const val PANEL = "/api/v1/panel"
    private const val LOGOS = "/api/v1/logos"
    private const val DESARROLLOS = "/api/v1/desarrollos"
    private const val ESTADO = "/api/v1/estado"
    private const val HISTORIAL = "/api/v1/estado/historial"
    private const val CLIMA = "/api/v1/clima"
    private val DETALLE = Regex("""^/api/v1/sesiones/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/detalle$""")
    private val CERRAR_PROCESO = Regex("""^/api/v1/procesos/[0-9]{1,7}/cerrar$""")
    private val DES_ACCION =Regex("""^/api/v1/desarrollos/[A-Za-z0-9][A-Za-z0-9._-]{0,63}/(claude|vscode|servidor)$""")

    /** Solo GET/POST a rutas de la API v1 de Cloto, sin «..», consulta ni dominio. */
    fun permitida(metodo: String, ruta: String): Boolean {
        if (metodo != "GET" && metodo != "POST") return false
        // Permisos de Átropos (v1 §4): solo la decisión, con id base64url de 128 bits (distingue mayúsculas).
        if (ruta.startsWith("/api/v1/permisos")) return metodo == "POST" && DECISION.matches(ruta)
        // Botonera (acciones v1 §7): solo el id del catálogo; ningún parámetro viaja en la ruta.
        if (ruta.startsWith("/api/v1/acciones")) return metodo == "POST" && ACCION.matches(ruta) && !ruta.contains("..")
        // Panel (panel v1 §4): solo guardar el orden de atajos
        if (ruta.startsWith(PANEL)) return metodo == "POST" && ruta == PANEL
        // Logos (panel v1 §5): solo leer, por la ruta exacta
        if (ruta.startsWith(LOGOS)) return metodo == "GET" && ruta == LOGOS
        // Desarrollos (desarrollos v1 §4): la lista y las tres acciones por id; nada más
        if (ruta.startsWith(DESARROLLOS)) return (metodo == "GET" && ruta == DESARROLLOS) ||
            (metodo == "POST" && DES_ACCION.matches(ruta) && !ruta.contains(".."))
        // Estado e historial (W3) y clima (W5): solo leer, por la ruta exacta (widgets v1 §1)
        if (ruta.startsWith(ESTADO)) return metodo == "GET" && (ruta == ESTADO || ruta == HISTORIAL)
        if (ruta.startsWith(CLIMA)) return metodo == "GET" && ruta == CLIMA
        // Procesos (W4): la lista por GET exacto; cerrar solo por pid numérico (el cuerpo se valida abajo)
        if (ruta.startsWith("/api/v1/procesos")) return (metodo == "GET" && (ruta == "/api/v1/procesos" || ruta == "/api/v1/procesos/todos")) ||
            (metodo == "POST" && CERRAR_PROCESO.matches(ruta))
        // Sitios (W7), GitHub (W8) y pendientes (W10): solo leer, por la ruta exacta
        if (ruta.startsWith("/api/v1/sitios")) return metodo == "GET" && ruta == "/api/v1/sitios"
        if (ruta.startsWith("/api/v1/github")) return metodo == "GET" && ruta == "/api/v1/github"
        if (ruta.startsWith("/api/v1/pendientes")) return metodo == "GET" && ruta == "/api/v1/pendientes"
        // Lo que suena en la PC (W6): solo leer
        if (ruta.startsWith("/api/v1/multimedia")) return metodo == "GET" && ruta == "/api/v1/multimedia"
        // Cuotas de Claude (W1): solo leer, por la ruta exacta
        if (ruta.startsWith("/api/v1/claude")) return metodo == "GET" && ruta == "/api/v1/claude/cuotas"
        // Detalle de sesión (W2): solo leer, por id con forma de UUID
        if (ruta.startsWith("/api/v1/sesiones")) return metodo == "GET" && DETALLE.matches(ruta)
        if (!RUTA.matches(ruta) || ruta.contains("..")) return false
        // Emparejamientos: solo crear y confirmar (protocolo v1 §4); ya no hay consulta por id.
        if (ruta.startsWith("/api/v1/emparejamientos/")) return metodo == "POST" && CONFIRMAR.matches(ruta)
        return true
    }

    /** Cuerpo de una decisión: exactamente {decision: aprobar|denegar, confirmacion?: token} (v1 §4). */
    fun cuerpoDecisionValido(cuerpo: String): Boolean {
        val j = try { JSONObject(cuerpo) } catch (e: Exception) { return false }
        val claves = j.keys().asSequence().toSet()
        if (!claves.contains("decision") || !setOf("decision", "confirmacion").containsAll(claves)) return false
        val d = j.opt("decision")
        if (d != "aprobar" && d != "denegar") return false
        if (claves.contains("confirmacion")) {
            val c = j.opt("confirmacion")
            if (d != "aprobar" || c !is String || !TOKEN_CONFIRMACION.matches(c)) return false
        }
        return true
    }

    /** Cuerpo de una acción: exactamente {} o {confirmacion: token} (acciones v1 §3). */
    /** W9 (widgets v1): el temporizador nativo acepta de 1 s a 3 h. */
    fun segundosTemporizadorValidos(s: Int): Boolean = s in 1..3 * 3600

    fun cuerpoAccionValido(cuerpo: String): Boolean {
        val j = try { JSONObject(cuerpo) } catch (e: Exception) { return false }
        val claves = j.keys().asSequence().toSet()
        if (claves.isEmpty()) return true
        if (claves != setOf("confirmacion")) return false
        val c = j.opt("confirmacion")
        return c is String && TOKEN_CONFIRMACION.matches(c)
    }

    private val REF_PROCESO = Regex("""^[A-Za-z0-9_-]{22}$""")

    /** W4 (revisión T-27, R10-3): 1.er toque {ref} con el ref opaco de la lista; 2.º toque {confirmacion}. */
    fun cuerpoCerrarValido(cuerpo: String): Boolean {
        val j = try { JSONObject(cuerpo) } catch (e: Exception) { return false }
        val claves = j.keys().asSequence().toSet()
        if (claves == setOf("ref")) return (j.opt("ref") as? String)?.let { REF_PROCESO.matches(it) } ?: false
        return claves == setOf("confirmacion") && cuerpoAccionValido(cuerpo)
    }

    private fun puertoServidorValido(p: Int) = p in 1024..65535 && p != 5330

    /** Puertos de servidores «listo» de una respuesta verificada de /api/v1/desarrollos (desarrollos v1 §4). */
    fun puertosListos(cuerpo: String): Set<Int> {
        val lista = try { JSONObject(cuerpo).optJSONArray("desarrollos") } catch (e: Exception) { null } ?: return emptySet()
        val r = mutableSetOf<Int>()
        for (i in 0 until lista.length()) {
            val s = lista.optJSONObject(i)?.optJSONObject("servidor") ?: continue
            val p = s.opt("puerto")
            if (s.optString("estado") == "listo" && p is Int && puertoServidorValido(p)) r.add(p)
        }
        return r
    }

    /** La página de un servidor se abre solo en un puerto que Cloto informó «listo» (nunca el 5330 de Cloto). */
    fun puertoAbrible(puerto: Int, listos: Set<Int>): Boolean = puertoServidorValido(puerto) && puerto in listos

    /** Cuerpo del panel: exactamente {visibles: [ids de acción, sin otra cosa, ≤ 40]} (panel v1 §3). */
    fun cuerpoPanelValido(cuerpo: String): Boolean {
        val j = try { JSONObject(cuerpo) } catch (e: Exception) { return false }
        if (j.keys().asSequence().toSet() != setOf("visibles")) return false
        val v = j.optJSONArray("visibles") ?: return false
        if (v.length() > 40) return false
        for (i in 0 until v.length()) {
            val x = v.opt(i)
            if (x !is String || !ID_ACCION.matches(x)) return false
        }
        return true
    }

    /** Ruta permitida y, si es una decisión, una acción o el panel, también su cuerpo. */
    fun solicitudPermitida(metodo: String, ruta: String, cuerpo: String?): Boolean {
        if (!permitida(metodo, ruta)) return false
        if (DECISION.matches(ruta)) return cuerpo != null && cuerpoDecisionValido(cuerpo)
        if (ACCION.matches(ruta)) return cuerpo != null && cuerpoAccionValido(cuerpo)
        // Cerrar un proceso (W4): el mismo doble toque que las acciones, {} o {confirmacion}
        if (CERRAR_PROCESO.matches(ruta)) return cuerpo != null && cuerpoCerrarValido(cuerpo)
        if (ruta == PANEL) return cuerpo != null && cuerpoPanelValido(cuerpo)
        // Acciones de un desarrollo: el cuerpo es exactamente {} (ningún dato viaja desde la interfaz)
        if (DES_ACCION.matches(ruta)) return cuerpo != null && (try { JSONObject(cuerpo).length() == 0 } catch (e: Exception) { false })
        return true
    }

    fun codigoValido(c: String): Boolean = CODIGO.matches(c)

    /** Lo que la interfaz recibe de un pedido firmado. La credencial jamás va en `cuerpo`. */
    data class Evaluada(val status: Int, val cuerpo: String, val verificada: Boolean, val borrarCredencial: Boolean)

    /** Solo se cree una respuesta con firma válida; solo un 401 firmado borra la credencial (protocolo v1 §3). */
    fun evaluar(credencial: String?, nonce: String, status: Int, cuerpo: String, firma: String?): Evaluada {
        val ok = credencial != null && Protocolo.respuestaValida(credencial, nonce, status, cuerpo, firma)
        return Evaluada(status, separarCredencial(cuerpo).cuerpo, ok, ok && status == 401)
    }

    data class Confirmada(val aprobado: Boolean, val credencial: String?, val dispositivo: String?, val cuerpo: String)

    /** Respuesta de /confirmar: solo con firma de kc válida se acepta la credencial; nada llega a la interfaz. */
    fun resolverConfirmacion(kc: String, id: String, status: Int, cuerpo: String, firma: String?): Confirmada {
        val limpio = separarCredencial(cuerpo)
        if (status == 200 && Protocolo.confirmacionValida(kc, id, status, cuerpo, firma) && limpio.credencial != null) {
            val disp = try { JSONObject(cuerpo).optString("dispositivo") } catch (e: Exception) { "" }
            if (DISPOSITIVO.matches(disp)) return Confirmada(true, limpio.credencial, disp, limpio.cuerpo)
        }
        return Confirmada(false, null, null, limpio.cuerpo)
    }

    /** Saca la credencial de una respuesta antes de pasarla a la interfaz web. */
    fun separarCredencial(cuerpo: String): Separada {
        val json = try { JSONObject(cuerpo) } catch (e: Exception) { return Separada(null, cuerpo) }
        if (!json.has("credencial")) return Separada(null, cuerpo)
        val c = json.optString("credencial")
        json.remove("credencial")
        return Separada(if (CREDENCIAL.matches(c)) c else null, json.toString())
    }
}
