package ar.torres.moiras

import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.webkit.JavaScriptReplyProxy
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Canal entre la interfaz web y Cloto. La interfaz pide; la parte nativa llama a 127.0.0.1:5330
 * con la credencial (que la interfaz nunca ve) y devuelve el resultado.
 */
class Puente(
    private val almacen: AlmacenCredencial, private val vibrador: Vibrator?, private val avisos: AvisosPermiso,
    private val abrirPagina: (Int) -> Unit = {}
) {
    private val hilos = Executors.newFixedThreadPool(3)
    private val principal = Handler(Looper.getMainLooper())
    // Puertos que Cloto informó «listo» en la última lista verificada (desarrollos v1 §4); solo esos se abren.
    @Volatile private var puertosListos: Set<Int> = emptySet()
    private val finTemporizador = Runnable { avisos.temporizadorTerminado() }

    fun recibir(mensaje: String, respuesta: JavaScriptReplyProxy) {
        val m = try { JSONObject(mensaje) } catch (e: Exception) { return }
        val id = m.optInt("id", 0)
        when (m.optString("tipo")) {
            "info" -> responder(respuesta, JSONObject().put("id", id)
                .put("modelo", Build.MODEL ?: "Android").put("emparejado", almacen.emparejado()))
            "olvidar" -> { almacen.olvidar(); responder(respuesta, JSONObject().put("id", id).put("ok", true)) }
            "vibrar" -> {
                val ms = m.optLong("ms", 30).coerceIn(10, 400)
                if (Build.VERSION.SDK_INT >= 26) vibrador?.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
            }
            // Lo único que el nativo toma de la interfaz sobre permisos: «hay uno nuevo» / «ya no hay». Sin datos.
            "permiso-nuevo" -> avisos.permisoNuevo()
            "permiso-fin" -> avisos.sinPermisos()
            // W9: el nativo cuenta el tiempo (los temporizadores del WebView se frenan con la pantalla apagada).
            "temporizador" -> {
                val s = m.optInt("segundos", 0)
                val ok = ReglasPuente.segundosTemporizadorValidos(s)
                principal.removeCallbacks(finTemporizador)
                if (ok) principal.postDelayed(finTemporizador, s * 1000L)
                responder(respuesta, JSONObject().put("id", id).put("ok", ok))
            }
            "temporizador-cancelar" -> principal.removeCallbacks(finTemporizador)
            "api" -> {
                val metodo = m.optString("metodo"); val ruta = m.optString("ruta")
                // Se firma y envía el cuerpo re-serializado (el ya validado), nunca el texto crudo de la interfaz.
                val cuerpo = m.optJSONObject("cuerpo")?.toString()
                if (!ReglasPuente.solicitudPermitida(metodo, ruta, cuerpo)) {
                    responder(respuesta, JSONObject().put("id", id).put("status", 0).put("cuerpo", "ruta-no-permitida")); return
                }
                hilos.execute { llamar(id, metodo, ruta, cuerpo, respuesta) }
            }
            // La página de un servidor va a Chrome, nunca a este WebView: no ve el puente ni la credencial (T-15, SEC-32).
            "abrir-pagina" -> {
                val p = m.optInt("puerto", -1)
                val ok = ReglasPuente.puertoAbrible(p, puertosListos)
                if (ok) principal.post { abrirPagina(p) }
                responder(respuesta, JSONObject().put("id", id).put("ok", ok))
            }
            "confirmar" -> {
                val idEmp = m.optString("emparejamiento"); val codigo = m.optString("codigo")
                hilos.execute { confirmar(id, idEmp, codigo, respuesta) }
            }
        }
    }

    private class Resultado(val status: Int, val texto: String, val firma: String?)

    /** Un pedido HTTP a Cloto; `autorizacion` va tal cual en el encabezado si no es null. */
    private fun http(metodo: String, ruta: String, cuerpo: String?, autorizacion: String?): Resultado {
        return try {
            val c = URL("http://127.0.0.1:5330$ruta").openConnection() as HttpURLConnection
            c.requestMethod = metodo; c.connectTimeout = 2000; c.readTimeout = 5000
            autorizacion?.let { c.setRequestProperty("Authorization", it) }
            if (cuerpo != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(cuerpo.toByteArray(Charsets.UTF_8)) }
            }
            val status = c.responseCode
            val texto = (if (status >= 400) c.errorStream else c.inputStream)?.bufferedReader()?.use { it.readText() } ?: ""
            val firma = c.getHeaderField("X-Moiras-Firma")
            c.disconnect()
            Resultado(status, texto, firma)
        } catch (e: Exception) { Resultado(0, "sin-conexion", null) }
    }

    /** Pedido firmado (protocolo v1 §2); la respuesta solo se cree con firma válida (§3). */
    private fun llamar(id: Int, metodo: String, ruta: String, cuerpo: String?, respuesta: JavaScriptReplyProxy) {
        val credencial = almacen.leer()
        val disp = almacen.dispositivo()
        val nonce = Protocolo.nonceAleatorio()
        val auth = if (credencial != null && disp != null)
            Protocolo.encabezado(disp, credencial, metodo, ruta, System.currentTimeMillis(), nonce, cuerpo ?: "")
        else null
        val r = http(metodo, ruta, cuerpo, auth)
        // status 0 = sin respuesta de red: no hay nada que verificar ni que borrar
        val e = ReglasPuente.evaluar(if (auth != null) credencial else null, nonce, r.status, r.texto, r.firma)
        if (e.borrarCredencial) almacen.olvidar()
        if (metodo == "GET" && ruta == "/api/v1/desarrollos" && e.verificada && e.status == 200) puertosListos = ReglasPuente.puertosListos(e.cuerpo)
        responder(respuesta, JSONObject().put("id", id).put("status", e.status).put("cuerpo", e.cuerpo).put("verificada", e.verificada))
    }

    /** Confirma el emparejamiento con el código escrito (protocolo v1 §4). kc y la credencial no salen de acá. */
    private fun confirmar(id: Int, idEmp: String, codigo: String, respuesta: JavaScriptReplyProxy) {
        val ruta = "/api/v1/emparejamientos/$idEmp/confirmar"
        if (!ReglasPuente.permitida("POST", ruta) || !ReglasPuente.codigoValido(codigo)) {
            responder(respuesta, JSONObject().put("id", id).put("status", 0).put("cuerpo", "datos-invalidos").put("aprobado", false)); return
        }
        val kc = Protocolo.claveCodigo(codigo, idEmp)
        val cuerpo = JSONObject().put("prueba", Protocolo.pruebaConfirmacion(kc, idEmp)).toString()
        val r = http("POST", ruta, cuerpo, null)
        val c = ReglasPuente.resolverConfirmacion(kc, idEmp, r.status, r.texto, r.firma)
        if (c.aprobado) almacen.guardar(c.credencial!!, c.dispositivo!!)
        responder(respuesta, JSONObject().put("id", id).put("status", r.status).put("cuerpo", c.cuerpo).put("aprobado", c.aprobado))
    }

    private fun responder(r: JavaScriptReplyProxy, json: JSONObject) {
        principal.post { try { r.postMessage(json.toString()) } catch (_: Exception) {} }
    }
}
