package be.villaamano.tv

import android.content.ComponentName
import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Dunne Villa Amano-balk bovenaan het scherm terwijl een andere app (Netflix, YouTube…) open is:
 * logo links, uur en dag rechts. Verdwijnt zodra er iets afspeelt, komt terug bij pauze of in het menu.
 * Vereist "over andere apps tekenen" (setup-tv.sh zet dat aan); zonder die toestemming gebeurt er niets.
 */
object MiniHeader {
    private val main = Handler(Looper.getMainLooper())
    private var view: View? = null
    private var clock: TextView? = null
    @Volatile var lang = "nl"

    private val tick = object : Runnable {
        override fun run() { update(); main.postDelayed(this, 20_000) }
    }

    fun show(ctx: Context) = main.post {
        val app = ctx.applicationContext
        if (view != null || (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(app))) return@post
        val dm = app.resources.displayMetrics
        val h = (dm.heightPixels * 0.065f).toInt().coerceAtLeast(56)
        val padX = (dm.widthPixels * 0.05f).toInt()

        val root = LinearLayout(app).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(padX, 0, padX, 0)
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0xF0100D0B.toInt(), 0xB0100D0B.toInt(), 0x00100D0B))
            alpha = 0f
        }
        val logo = ImageView(app).apply {
            runCatching { setImageBitmap(app.assets.open("logo_full.png").use { BitmapFactory.decodeStream(it) }) }
            adjustViewBounds = true
        }
        root.addView(logo, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, (h * 0.8f).toInt()))
        root.addView(View(app), LinearLayout.LayoutParams(0, 1, 1f))
        clock = TextView(app).apply {
            setTextColor(0xFFEFE6D6.toInt())
            setTextSize(TypedValue.COMPLEX_UNIT_PX, h * 0.34f)
            letterSpacing = 0.04f
        }
        root.addView(clock)

        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, h,
            @Suppress("DEPRECATION") (if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply { gravity = Gravity.TOP }

        val wm = app.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        if (runCatching { wm.addView(root, lp) }.isFailure) return@post
        view = root
        main.post(tick)
        setVisible(true)
        // Afspelen volgen; lukt dat niet (toestemming ontbreekt), verdwijnt de balk na 20 s om video niet te bedekken.
        if (!MediaWatch.start(app)) main.postDelayed({ setVisible(false) }, 20_000)
    }

    fun setVisible(v: Boolean) = main.post {
        view?.animate()?.alpha(if (v) 1f else 0f)?.setDuration(350)?.start()
    }

    fun hide(ctx: Context) = main.post {
        main.removeCallbacksAndMessages(null)
        MediaWatch.stop()
        val v = view ?: return@post
        runCatching { (ctx.applicationContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) }
        view = null; clock = null
    }

    private fun update() {
        val loc = when (lang) { "fr" -> Locale("fr", "BE"); "en" -> Locale.UK; "de" -> Locale.GERMANY; else -> Locale("nl", "BE") }
        val tz = TimeZone.getTimeZone("Europe/Brussels")
        val t = SimpleDateFormat("HH:mm", loc).apply { timeZone = tz }.format(Date())
        val d = SimpleDateFormat("EEEE d MMMM", loc).apply { timeZone = tz }.format(Date())
        clock?.text = "$t   ·   $d"
    }
}

/** Volgt of een andere app iets afspeelt (via de mediasessies van Android). */
object MediaWatch {
    private val main = Handler(Looper.getMainLooper())
    private var msm: MediaSessionManager? = null
    private val ctrls = mutableListOf<MediaController>()
    private val cb = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) = eval()
        override fun onSessionDestroyed() = eval()
    }
    private val listener = MediaSessionManager.OnActiveSessionsChangedListener { list -> attach(list ?: emptyList()) }

    /** true als we het afspelen kunnen volgen. */
    fun start(ctx: Context): Boolean {
        val m = ctx.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager ?: return false
        val comp = ComponentName(ctx, MediaListener::class.java)
        return runCatching {
            m.addOnActiveSessionsChangedListener(listener, comp, main)
            msm = m
            attach(m.getActiveSessions(comp))
        }.isSuccess
    }

    fun stop() {
        runCatching { msm?.removeOnActiveSessionsChangedListener(listener) }
        msm = null
        ctrls.forEach { runCatching { it.unregisterCallback(cb) } }
        ctrls.clear()
    }

    private fun attach(list: List<MediaController>) {
        ctrls.forEach { runCatching { it.unregisterCallback(cb) } }
        ctrls.clear()
        list.filter { it.packageName != "be.villaamano.tv" }.forEach { it.registerCallback(cb, main); ctrls.add(it) }
        eval()
    }

    private fun eval() {
        val playing = ctrls.any { it.playbackState?.state == PlaybackState.STATE_PLAYING }
        MiniHeader.setVisible(!playing)
    }
}

/** Leeg: bestaat alleen zodat Android ons de actieve mediasessies laat zien (setup-tv.sh geeft de toestemming). */
class MediaListener : NotificationListenerService()
