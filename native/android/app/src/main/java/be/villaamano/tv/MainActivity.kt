package be.villaamano.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.net.HttpURLConnection
import java.net.URL

/**
 * The only screen: a full-screen WebView showing <BASE_URL>/cast?platform=android-tv
 * (or android-mobile on a device without leanback).
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private val handler = Handler(Looper.getMainLooper())

    /** True while assets/offline.html is shown instead of the real page. */
    private var showingOffline = false
    private var probing = false

    private val baseUri: Uri by lazy { Uri.parse(BuildConfig.BASE_URL.trimEnd('/')) }
    private val startUrl: String by lazy {
        "${BuildConfig.BASE_URL.trimEnd('/')}/cast?platform=${Device.platform(this)}"
    }

    private val retryRunnable = Runnable { probeAndReload() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val attributes = window.attributes
            attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = attributes
        }

        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        webView = createWebView()
        setContentView(webView, MATCH_PARENT_PARAMS)
        enterImmersive()

        loadStart()
        UpdateChecker.check(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // singleTask: Home, the launcher icon and BootReceiver all land here. Keep the page as it is.
        setIntent(intent)
    }

    override fun onStart() {
        super.onStart()
        webView.onResume()
    }

    override fun onResume() {
        super.onResume()
        enterImmersive()
        webView.requestFocus()
        if (showingOffline) {
            // Back from another app or from standby: do not wait for the next 30 s tick.
            handler.removeCallbacks(retryRunnable)
            probeAndReload()
        }
    }

    override fun onStop() {
        // Pauses rendering and media only; JavaScript timers keep running, so the page keeps polling.
        webView.onPause()
        super.onStop()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        destroyWebView(webView)
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterImmersive()
    }

    // ---- Keys -----------------------------------------------------------------------------

    /**
     * Back never closes the activity: it is handed to the page as window.amanoBack().
     * Every other key (D-pad, Enter, media keys) goes to the WebView as a normal key event.
     */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.action == KeyEvent.ACTION_UP && !event.isCanceled) notifyBack()
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    /** Safety net for back presses that do not arrive as a key event. */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        notifyBack()
    }

    private fun notifyBack() {
        if (showingOffline) return
        webView.evaluateJavascript(BACK_SCRIPT, null)
    }

    // ---- Window ---------------------------------------------------------------------------

    private fun enterImmersive() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    // ---- WebView --------------------------------------------------------------------------

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(): WebView {
        val view = WebView(this)
        view.setBackgroundColor(BACKGROUND_COLOR)
        view.isFocusable = true
        view.isFocusableInTouchMode = true
        view.overScrollMode = View.OVER_SCROLL_NEVER
        view.isVerticalScrollBarEnabled = false
        view.isHorizontalScrollBarEnabled = false
        view.isHapticFeedbackEnabled = false
        view.setOnLongClickListener { true } // no text-selection toolbar on a TV

        val settings = view.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.textZoom = 100
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.setSupportMultipleWindows(false)
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.userAgentString =
            "${settings.userAgentString} VillaAmanoTV/${BuildConfig.VERSION_NAME}"

        view.webViewClient = AmanoWebViewClient()
        view.webChromeClient = WebChromeClient()
        view.addJavascriptInterface(AmanoBridge(this), AmanoBridge.NAME)
        return view
    }

    private fun destroyWebView(view: WebView) {
        (view.parent as? ViewGroup)?.removeView(view)
        view.removeJavascriptInterface(AmanoBridge.NAME)
        view.stopLoading()
        view.destroy()
    }

    /** The renderer crashed or was killed: build a fresh WebView instead of dying with it. */
    private fun recreateWebView() {
        if (isFinishing || isDestroyed) return
        val old = webView
        webView = createWebView()
        setContentView(webView, MATCH_PARENT_PARAMS)
        destroyWebView(old)
        webView.requestFocus()
        loadStart()
    }

    private fun loadStart() {
        handler.removeCallbacks(retryRunnable)
        showingOffline = false
        webView.loadUrl(startUrl)
    }

    private fun showOffline() {
        handler.removeCallbacks(retryRunnable)
        if (!showingOffline) {
            showingOffline = true
            webView.loadUrl(OFFLINE_URL)
        }
        handler.postDelayed(retryRunnable, RETRY_INTERVAL_MS)
    }

    /**
     * Checks on a background thread whether the real page answers. Only then is it loaded again;
     * otherwise the offline page stays (no flash of an error page) and the next try is in 30 s.
     */
    private fun probeAndReload() {
        if (probing || !showingOffline) return
        probing = true
        val target = startUrl
        Thread({
            val reachable = isReachable(target)
            handler.post {
                probing = false
                if (isFinishing || isDestroyed || !showingOffline) return@post
                if (reachable) {
                    loadStart()
                } else {
                    handler.removeCallbacks(retryRunnable)
                    handler.postDelayed(retryRunnable, RETRY_INTERVAL_MS)
                }
            }
        }, "amano-probe").start()
    }

    private fun isReachable(url: String): Boolean {
        var connection: HttpURLConnection? = null
        return try {
            connection = URL(url).openConnection() as HttpURLConnection
            connection.connectTimeout = PROBE_TIMEOUT_MS
            connection.readTimeout = PROBE_TIMEOUT_MS
            connection.useCaches = false
            connection.responseCode in 200..399
        } catch (e: Exception) {
            false
        } finally {
            connection?.disconnect()
        }
    }

    /** villa-amano.be and its subdomains over https, plus the host of BASE_URL (debug builds). */
    private fun isInternal(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return false
        val host = uri.host?.lowercase() ?: return false
        if (scheme == "https" && isVillaHost(host)) return true
        return scheme == baseUri.scheme?.lowercase() && host == baseUri.host?.lowercase()
    }

    private fun isVillaHost(host: String): Boolean =
        host == VILLA_HOST || host.endsWith(".$VILLA_HOST")

    private fun openExternally(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            // ActivityNotFoundException on a TV without a browser, or SecurityException.
            Log.w(TAG, "Nothing can open $uri")
        }
    }

    private inner class AmanoWebViewClient : WebViewClient() {

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            // Sub-frames (embeds) are left alone; the rule is about what the screen navigates to.
            if (!request.isForMainFrame) return false
            if (isInternal(uri)) return false

            val scheme = uri.scheme?.lowercase().orEmpty()
            val host = uri.host?.lowercase().orEmpty()
            if (scheme == "http" && isVillaHost(host)) {
                // Never load our own site without TLS.
                view.loadUrl(uri.buildUpon().scheme("https").build().toString())
                return true
            }
            if (scheme == "about" || scheme == "javascript" || scheme == "data" || scheme == "blob" || scheme == "file") {
                return true // never navigate the screen to these
            }
            // Other websites and app links (nflx://, market://, tel:, ...) open outside the WebView.
            openExternally(uri)
            return true
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            if (request.url.toString().startsWith(OFFLINE_URL)) return
            Log.w(TAG, "Main frame failed: ${error.errorCode} ${error.description}")
            showOffline()
        }

        override fun onReceivedHttpError(
            view: WebView,
            request: WebResourceRequest,
            errorResponse: WebResourceResponse
        ) {
            if (request.isForMainFrame && errorResponse.statusCode >= 500) {
                Log.w(TAG, "Main frame HTTP ${errorResponse.statusCode}")
                showOffline()
            }
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            Log.w(TAG, "WebView renderer gone (crashed=${detail.didCrash()})")
            if (view === webView) handler.post { recreateWebView() }
            return true
        }
    }

    private companion object {
        const val TAG = "AmanoTV"
        const val VILLA_HOST = "villa-amano.be"
        const val OFFLINE_URL = "file:///android_asset/offline.html"
        const val RETRY_INTERVAL_MS = 30_000L
        const val PROBE_TIMEOUT_MS = 8_000
        const val BACKGROUND_COLOR = 0xFF100D0B.toInt()
        const val BACK_SCRIPT =
            "(function(){if(typeof window.amanoBack==='function'){window.amanoBack();}})();"
        val MATCH_PARENT_PARAMS = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
    }
}
