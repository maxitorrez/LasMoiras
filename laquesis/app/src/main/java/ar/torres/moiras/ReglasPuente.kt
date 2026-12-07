package ar.torres.moiras

import org.json.JSONObject

data class Separada(val credencial: String?, val cuerpo: String)

/** Reglas puras del puente entre la interfaz web y Cloto (probadas en la JVM). */
object ReglasPuente {
    private val RUTA = Regex("""^/api/v1/[a-z0-9][a-z0-9./-]{0,79}$""")
    private val CREDENCIAL = Regex("""^[A-Za-z0-9_-]{43}$""")

    /** Solo GET/POST a rutas de la API v1 de Cloto, sin «..», consulta ni dominio. */
    fun permitida(metodo: String, ruta: String): Boolean =
        (metodo == "GET" || metodo == "POST") && RUTA.matches(ruta) && !ruta.contains("..")

    /** Saca la credencial de una respuesta antes de pasarla a la interfaz web. */
    fun separarCredencial(cuerpo: String): Separada {
        val json = try { JSONObject(cuerpo) } catch (e: Exception) { return Separada(null, cuerpo) }
        if (!json.has("credencial")) return Separada(null, cuerpo)
        val c = json.optString("credencial")
        json.remove("credencial")
        return Separada(if (CREDENCIAL.matches(c)) c else null, json.toString())
    }
}
