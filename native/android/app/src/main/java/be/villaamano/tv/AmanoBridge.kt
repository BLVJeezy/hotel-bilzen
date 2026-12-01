package be.villaamano.tv

import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * window.AmanoTV · alleen bruikbaar vanaf www.villa-amano.be/cast of de ingebouwde offline-pagina.
 */
class AmanoBridge(private val act: MainActivity) {
    private val pm: PackageManager get() = act.packageManager

    private fun trusted(): Boolean {
        val u = act.pageUrl
        return u.startsWith("https://www.villa-amano.be/") || u.startsWith("https://villa-amano.be/") || u.startsWith("file:///android_asset/")
    }

    @JavascriptInterface fun platform(): String = act.platform
    @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
    /** Taal van het scherm, voor de datum in de mini-balk. */
    @JavascriptInterface fun setLang(l: String) { if (l in listOf("nl", "fr", "en", "de")) MiniHeader.lang = l }

    /** TV-startintent → gewone startintent → Play Store-app → Play Store-website. */
    @JavascriptInterface
    fun launchApp(pkg: String, fallbackUrl: String) {
        if (!trusted()) return
        act.runOnUiThread {
            val launch = if (pkg.isNotBlank()) (pm.getLeanbackLaunchIntentForPackage(pkg) ?: pm.getLaunchIntentForPackage(pkg)) else null
            val tries = listOfNotNull(
                launch,
                if (pkg.isNotBlank()) Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$pkg")) else null,
                if (pkg.isNotBlank()) Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$pkg")) else null,
                if (fallbackUrl.startsWith("https://")) Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)) else null,
            )
            for (i in tries) {
                if (runCatching { act.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) { act.returnHome = true; if (launch != null) MiniHeader.show(act); return@runOnUiThread }
            }
        }
    }

    /** Geïnstalleerde apps met een startscherm-icoon: [{pkg, label, icon(base64 png 96px)}]. */
    @JavascriptInterface
    fun installedApps(): String {
        if (!trusted()) return "[]"
        val seen = LinkedHashMap<String, String>()
        val banners = HashMap<String, Drawable>()
        for (cat in listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER)) {
            val q = Intent(Intent.ACTION_MAIN).addCategory(cat)
            for (ri in pm.queryIntentActivities(q, 0)) {
                val p = ri.activityInfo.packageName
                if (p == act.packageName || seen.containsKey(p)) continue
                seen[p] = ri.loadLabel(pm).toString()
                // het officiële tv-logo (16:9) dat de app zelf meelevert, zoals Google TV het toont
                runCatching { ri.activityInfo.loadBanner(pm) ?: pm.getApplicationBanner(p) }.getOrNull()?.let { banners[p] = it }
            }
        }
        val out = JSONArray()
        for ((p, label) in seen.entries.take(80)) {
            val icon = runCatching { png(pm.getApplicationIcon(p)) }.getOrNull() ?: ""
            val banner = banners[p]?.let { runCatching { bannerJpeg(it) }.getOrNull() } ?: ""
            out.put(JSONObject().put("pkg", p).put("label", label).put("icon", icon).put("banner", banner))
        }
        return out.toString()
    }

    /** Banner als JPEG-data-URL (max. ± 20 KB), 320×180 of kleiner. */
    private fun bannerJpeg(d: Drawable): String {
        for ((w, q) in listOf(320 to 85, 320 to 70, 240 to 70)) {
            val h = w * 9 / 16
            val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val c = Canvas(b); c.drawColor(android.graphics.Color.BLACK); d.setBounds(0, 0, w, h); d.draw(c)
            val o = ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, q, o); b.recycle()
            val s = Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP)
            if (s.length < 26_000) return "data:image/jpeg;base64,$s"
        }
        return ""
    }

    private fun png(d: Drawable): String {
        for (size in intArrayOf(96, 72, 56)) {
            val b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            d.setBounds(0, 0, size, size); d.draw(Canvas(b))
            val o = ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.PNG, 100, o); b.recycle()
            val s = Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP)
            if (s.length < 26_000) return s
        }
        return ""
    }

    /**
     * Wist de gegevens (en dus logins) van de opgegeven apps. Werkt alleen als device owner (Android 9+).
     * Geeft {"ok":true,"n":aantal} of {"ok":false,"reason":"no-owner"}.
     */
    @JavascriptInterface
    fun resetApps(json: String): String {
        if (!trusted()) return """{"ok":false,"reason":"untrusted"}"""
        val dpm = act.getSystemService(android.content.Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        if (dpm == null || !dpm.isDeviceOwnerApp(act.packageName) || Build.VERSION.SDK_INT < Build.VERSION_CODES.P)
            return """{"ok":false,"reason":"no-owner"}"""
        val pkgs = runCatching { JSONArray(json) }.getOrNull() ?: JSONArray()
        val list = (0 until pkgs.length()).map { pkgs.optString(it) }
            .filter { it.isNotBlank() && it != act.packageName && runCatching { pm.getPackageInfo(it, 0) }.isSuccess }
        val done = AtomicInteger(0)
        val latch = CountDownLatch(list.size)
        val ex = Executors.newSingleThreadExecutor()
        for (p in list) {
            runCatching {
                dpm.clearApplicationUserData(AdminReceiver.component(act), p, ex) { _, ok -> if (ok) done.incrementAndGet(); latch.countDown() }
            }.onFailure { latch.countDown() }
        }
        latch.await(30, TimeUnit.SECONDS)
        ex.shutdown()
        return JSONObject().put("ok", true).put("n", done.get()).toString()
    }

    /** Begeleide reset zonder device owner: opent het instellingenscherm van één app ("Gegevens wissen"). */
    @JavascriptInterface
    fun openAppSettings(pkg: String) {
        if (!trusted() || pkg.isBlank()) return
        act.runOnUiThread {
            runCatching {
                act.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pkg, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }
    }

    /** Offline-pagina: opnieuw proberen. */
    @JavascriptInterface
    fun retry() { act.runOnUiThread { act.recreate() } }
}
