package be.villaamano.tv

import android.annotation.SuppressLint
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback

/**
 * Villa Amano TV · één scherm vol WebView met /cast. De pagina beslist zelf wat Terug doet (window.amanoBack()).
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private val main = Handler(Looper.getMainLooper())
    private var offline = false
    /** Huidige pagina, bijgehouden voor de brug (die draait op een eigen thread). */
    @Volatile var pageUrl: String = ""
    /** Gezet als we een andere app openden: bij terugkomen altijd naar het Villa Amano-hoofdscherm. */
    @Volatile var returnHome = false

    val platform: String by lazy {
        if (packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)) "android-tv" else "android-mobile"
    }
    val castUrl: String get() = BuildConfig.CAST_URL + "?platform=" + platform

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        web = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#100d0b"))
            isFocusable = true
            isFocusableInTouchMode = true
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false   // stille achtergrondvideo zonder tik
                cacheMode = WebSettings.LOAD_DEFAULT
                loadWithOverviewMode = true
                useWideViewPort = true
                allowFileAccess = false
                userAgentString = "$userAgentString VillaAmanoTV/${BuildConfig.VERSION_NAME}"
            }
            addJavascriptInterface(AmanoBridge(this@MainActivity), "AmanoTV")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                    val u = req.url
                    if (u.host == "www.villa-amano.be" || u.host == "villa-amano.be" || u.scheme == "file") return false
                    // alles buiten de site (streaming-links, Play Store) opent in de juiste app
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                    return true
                }
                override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
                    if (req.isForMainFrame) showOffline()
                }
                override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) { pageUrl = url }
                override fun onPageFinished(view: WebView, url: String) {
                    if (url.startsWith("https://")) offline = false
                }
            }
        }
        setContentView(web)
        web.requestFocus()
        web.loadUrl(castUrl)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Op Home doet Terug niets: gasten kunnen de app niet per ongeluk verlaten.
                web.evaluateJavascript("(window.amanoBack && window.amanoBack()) ? 'yes' : 'no'") { }
            }
        })

        becomeHomeIfOwner()
        UpdateChecker.check(this)
    }

    /** Als device owner: Villa Amano vast als beginscherm, zodat de Home-knop altijd hier uitkomt. */
    private fun becomeHomeIfOwner() {
        val dpm = getSystemService(android.content.Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager ?: return
        if (!dpm.isDeviceOwnerApp(packageName)) return
        val f = IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_HOME); addCategory(Intent.CATEGORY_DEFAULT) }
        runCatching { dpm.addPersistentPreferredActivity(AdminReceiver.component(this), f, ComponentName(this, MainActivity::class.java)) }
    }

    fun showOffline() {
        if (offline) return
        offline = true
        web.loadUrl("file:///android_asset/offline.html?u=" + Uri.encode(castUrl))
        main.postDelayed({ if (offline) { offline = false; web.loadUrl(castUrl) } }, 30_000)
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
        web.onResume()
        MiniHeader.hide(this)
        if (returnHome) { returnHome = false; web.evaluateJavascript("while (window.amanoBack && window.amanoBack()) {}", null) }
        web.evaluateJavascript("document.dispatchEvent(new Event('visibilitychange'))", null)
    }

    override fun onPause() { web.onPause(); super.onPause() }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // Home-knop: terug naar het Villa Amano-hoofdscherm
        web.evaluateJavascript("while (window.amanoBack && window.amanoBack()) {}", null)
    }

    @Suppress("DEPRECATION")
    private fun hideSystemUi() {
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_LAYOUT_STABLE)
    }
}
