package ar.torres.moiras

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.WindowManager

/** Lo único que la interfaz web puede pedir sobre permisos: avisar que hay uno nuevo o que ya no quedan. */
interface AvisosPermiso {
    fun permisoNuevo()
    fun sinPermisos()
    /** W9 (widgets v1): terminó el temporizador del teléfono. */
    fun temporizadorTerminado() {}
}

/**
 * Aviso nativo de un permiso de Átropos (AC-010): notificación de prioridad alta con sonido y vibración,
 * pantalla encendida a pleno brillo sobre el bloqueo. No lleva ningún dato del permiso (ni en la
 * notificación ni en el bloqueo): el detalle solo se ve en la tarjeta, dentro de la app.
 */
class AvisoNativo(private val actividad: Activity) : AvisosPermiso {
    private val gestor = actividad.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    private val patron = longArrayOf(0, 300, 150, 300, 150, 500)

    init { crearCanal() }

    private fun crearCanal() {
        // minSdk 26: los canales siempre existen. El sonido y la vibración se fijan al crear el canal.
        val c = NotificationChannel(CANAL, "Permisos de Claude Code", NotificationManager.IMPORTANCE_HIGH)
        c.description = "Avisa cuando Claude Code pide permiso en la PC"
        c.enableVibration(true); c.vibrationPattern = patron
        c.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        )
        c.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        gestor.createNotificationChannel(c)
        val t = NotificationChannel(CANAL_TEMPORIZADOR, "Temporizador", NotificationManager.IMPORTANCE_HIGH)
        t.description = "Avisa cuando termina el temporizador del Tablero"
        t.enableVibration(true); t.vibrationPattern = patron
        t.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        )
        gestor.createNotificationChannel(t)
    }

    override fun permisoNuevo() {
        actividad.runOnUiThread {
            encenderPantalla(true)
            val abrir = PendingIntent.getActivity(
                actividad, 0, Intent(actividad, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val n = Notification.Builder(actividad, CANAL)
                .setSmallIcon(android.R.drawable.stat_sys_warning)
                .setContentTitle("Claude pide permiso")
                .setContentText("Decidilo en Las Moiras")
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(abrir)
                .setFullScreenIntent(abrir, true)
                .setAutoCancel(true)
                .setTimeoutAfter(125_000) // el permiso vence a los 120 s
                .build()
            try { gestor.notify(ID_AVISO, n) } catch (_: SecurityException) {}
            // Sin permiso de notificaciones (Android 13+) no habría vibración del canal: vibrar directo.
            if (!gestor.areNotificationsEnabled()) vibrarDirecto()
        }
    }

    /** W9, AC-030: vibra, suena y enciende la pantalla aunque esté atenuada; se apaga sola a los 30 s. */
    override fun temporizadorTerminado() {
        actividad.runOnUiThread {
            encenderPantalla(true)
            val abrir = PendingIntent.getActivity(
                actividad, 1, Intent(actividad, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val n = Notification.Builder(actividad, CANAL_TEMPORIZADOR)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Terminó el temporizador")
                .setContentText("Las Moiras")
                .setCategory(Notification.CATEGORY_ALARM)
                .setContentIntent(abrir)
                .setFullScreenIntent(abrir, true)
                .setAutoCancel(true)
                .setTimeoutAfter(60_000)
                .build()
            try { gestor.notify(ID_TEMPORIZADOR, n) } catch (_: SecurityException) {}
            if (!gestor.areNotificationsEnabled()) vibrarDirecto()
            actividad.window.decorView.postDelayed({ encenderPantalla(false) }, 30_000)
        }
    }

    override fun sinPermisos() {
        actividad.runOnUiThread { gestor.cancel(ID_AVISO); encenderPantalla(false) }
    }

    private fun vibrarDirecto() {
        val v = actividad.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
        v.vibrate(VibrationEffect.createWaveform(patron, -1))
    }

    private fun encenderPantalla(si: Boolean) {
        val w = actividad.window
        if (Build.VERSION.SDK_INT >= 27) {
            actividad.setShowWhenLocked(si); actividad.setTurnScreenOn(si)
        } else {
            @Suppress("DEPRECATION")
            val f = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            if (si) w.addFlags(f) else w.clearFlags(f)
        }
        w.attributes = w.attributes.apply {
            screenBrightness = if (si) 1f else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
    }

    companion object {
        const val CANAL = "permisos"
        private const val ID_AVISO = 1
        const val CANAL_TEMPORIZADOR = "temporizador"
        private const val ID_TEMPORIZADOR = 2
    }
}
