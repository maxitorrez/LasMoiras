package ar.torres.moiras

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.os.Bundle
import android.os.Vibrator
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

class MainActivity : Activity() {
    private lateinit var contenedor: FrameLayout
    private var web: WebView? = null
    private lateinit var puente: Puente
    private val ORIGEN = "https://appassets.androidplatform.net"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // Usar también la zona de la muesca de la cámara (en horizontal queda a un costado)
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        // La franja de la cámara que Android deja libre (g24: 77 px a la izquierda) se pinta con el fondo de la app
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(0xFF1B1714.toInt()))
        contenedor = FrameLayout(this).apply { setBackgroundColor(0xFF1B1714.toInt()) }
        setContentView(contenedor)
        // Android 13+: el aviso de permisos necesita el permiso de notificaciones (se pide una vez)
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
        }
        puente = Puente(AlmacenCredencial(this), getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator, AvisoNativo(this)) { puerto -> abrirEnChrome(puerto) }
        crearWebView()
    }

    /** Página de un servidor de proyecto (desarrollos v1 §4): en Chrome, fuera de la app; el puerto ya fue validado. */
    private fun abrirEnChrome(puerto: Int) {
        val uri = android.net.Uri.parse("http://127.0.0.1:$puerto/")
        val intento = android.content.Intent(android.content.Intent.ACTION_VIEW, uri).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        try { startActivity(android.content.Intent(intento).setPackage("com.android.chrome")) }
        catch (e: android.content.ActivityNotFoundException) {
            try { startActivity(intento) } catch (_: android.content.ActivityNotFoundException) { }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) ocultarBarras()
    }

    private fun ocultarBarras() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun crearWebView() {
        val cargador = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val w = WebView(this)
        w.setBackgroundColor(0xFF1B1714.toInt())
        w.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            domStorageEnabled = false
            setSupportMultipleWindows(false)
            mediaPlaybackRequiresUserGesture = true
        }
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                cargador.shouldInterceptRequest(request.url)

            // T-14: no se navega fuera de la interfaz empaquetada
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !request.url.toString().startsWith("$ORIGEN/assets/")

            // FR-009 / AC-023: si el renderizador muere, se rearma el WebView
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                contenedor.removeView(view); view.destroy(); web = null
                contenedor.post { crearWebView() }
                return true
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            // Canal restringido al origen de la interfaz empaquetada (no es addJavascriptInterface)
            WebViewCompat.addWebMessageListener(w, "moiras", setOf(ORIGEN)) { _, mensaje, _, esPrincipal, respuesta ->
                if (esPrincipal) mensaje.data?.let { puente.recibir(it, respuesta) }
            }
        }
        contenedor.addView(w, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        web = w
        w.loadUrl("$ORIGEN/assets/index.html")
    }

    override fun onDestroy() { web?.destroy(); super.onDestroy() }
}
