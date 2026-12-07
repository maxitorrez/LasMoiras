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
class Puente(private val almacen: AlmacenCredencial, private val vibrador: Vibrator?) {
    private val hilos = Executors.newFixedThreadPool(3)
    private val principal = Handler(Looper.getMainLooper())

    fun recibir(mensaje: String, respuesta: JavaScriptReplyProxy) {
        val m = try { JSONObject(mensaje) } catch (e: Exception) { return }
        val id = m.optInt("id", 0)
        when (m.optString("tipo")) {
            "info" -> responder(respuesta, JSONObject().put("id", id)
                .put("modelo", Build.MODEL ?: "Android").put("emparejado", almacen.leer() != null))
            "olvidar" -> { almacen.olvidar(); responder(respuesta, JSONObject().put("id", id).put("ok", true)) }
            "vibrar" -> {
                val ms = m.optLong("ms", 30).coerceIn(10, 400)
                if (Build.VERSION.SDK_INT >= 26) vibrador?.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
            }
            "api" -> {
                val metodo = m.optString("metodo"); val ruta = m.optString("ruta")
                if (!ReglasPuente.permitida(metodo, ruta)) {
                    responder(respuesta, JSONObject().put("id", id).put("status", 0).put("cuerpo", "ruta-no-permitida")); return
                }
                val cuerpo = if (m.has("cuerpo")) m.getJSONObject("cuerpo").toString() else null
                hilos.execute { llamar(id, metodo, ruta, cuerpo, respuesta) }
            }
        }
    }

    private fun llamar(id: Int, metodo: String, ruta: String, cuerpo: String?, respuesta: JavaScriptReplyProxy) {
        var status = 0; var texto = ""
        try {
            val c = URL("http://127.0.0.1:5330$ruta").openConnection() as HttpURLConnection
            c.requestMethod = metodo; c.connectTimeout = 2000; c.readTimeout = 5000
            almacen.leer()?.let { c.setRequestProperty("Authorization", "Bearer $it") }
            if (cuerpo != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(cuerpo.toByteArray(Charsets.UTF_8)) }
            }
            status = c.responseCode
            texto = (if (status >= 400) c.errorStream else c.inputStream)?.bufferedReader()?.use { it.readText() } ?: ""
            c.disconnect()
        } catch (e: Exception) { status = 0; texto = "sin-conexion" }

        val sep = ReglasPuente.separarCredencial(texto)
        sep.credencial?.let { almacen.guardar(it) }
        responder(respuesta, JSONObject().put("id", id).put("status", status).put("cuerpo", sep.cuerpo))
    }

    private fun responder(r: JavaScriptReplyProxy, json: JSONObject) {
        principal.post { try { r.postMessage(json.toString()) } catch (_: Exception) {} }
    }
}
