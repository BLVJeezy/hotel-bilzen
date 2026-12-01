package be.villaamano.tv

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import androidx.annotation.RequiresApi
import java.io.ByteArrayOutputStream
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject

/**
 * The object the web app sees as `window.AmanoTV` (contract: PLAN.md, "Android bridge").
 *
 * Every method is called by the WebView on its own "JavaBridge" thread, never on the UI thread,
 * so blocking work (listing apps, waiting for the reset callbacks) is fine here.
 */
class AmanoBridge(context: Context) {

    private val context: Context = context.applicationContext

    /**
     * Opens an installed app: leanback launch intent, then the normal launch intent, then the
     * Play Store app, then the Play Store web page. With an empty [pkg] it opens [fallbackUrl].
     * Returns true when something was started.
     */
    @JavascriptInterface
    fun launchApp(pkg: String?, fallbackUrl: String?): Boolean {
        val name = clean(pkg)
        val fallback = clean(fallbackUrl)
        if (name.isEmpty()) return fallback.isNotEmpty() && openUrl(fallback)
        if (!PACKAGE_NAME.matches(name)) return false

        val pm = context.packageManager
        val launch = pm.getLeanbackLaunchIntentForPackage(name) ?: pm.getLaunchIntentForPackage(name)
        if (launch != null && start(launch)) return true
        if (openUrl("market://details?id=$name")) return true
        if (openUrl("https://play.google.com/store/apps/details?id=$name")) return true
        // Last resort, beyond the contract: no Play Store on this device.
        return fallback.isNotEmpty() && openUrl(fallback)
    }

    /**
     * JSON string `[{pkg,label,icon}]` of the launchable apps: leanback and launcher activities,
     * de-duplicated by package, without this app, at most [MAX_APPS]. `icon` is a 96 px PNG data
     * URL of at most [MAX_ICON_CHARS] characters, or "" when it cannot be made that small.
     */
    @JavascriptInterface
    fun installedApps(): String {
        val result = JSONArray()
        try {
            val pm = context.packageManager
            val byPackage = LinkedHashMap<String, ResolveInfo>()
            for (category in listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER)) {
                val query = Intent(Intent.ACTION_MAIN).addCategory(category)
                for (info in queryActivities(pm, query)) {
                    val pkg = info.activityInfo?.packageName ?: continue
                    if (pkg == context.packageName || byPackage.containsKey(pkg)) continue
                    byPackage[pkg] = info
                }
            }
            val apps = byPackage.entries
                .map { entry ->
                    val label = try {
                        entry.value.loadLabel(pm).toString().trim()
                    } catch (e: Exception) {
                        ""
                    }
                    AppEntry(entry.key, label.ifEmpty { entry.key }, entry.value)
                }
                .sortedBy { it.label.lowercase() }
                .take(MAX_APPS)
            for (app in apps) {
                val icon = try {
                    iconDataUrl(app.info.loadIcon(pm))
                } catch (e: Throwable) {
                    ""
                }
                result.put(
                    JSONObject()
                        .put("pkg", app.pkg)
                        .put("label", app.label)
                        .put("icon", icon)
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "installedApps failed", e)
        }
        return result.toString()
    }

    /** `android-tv` or `android-mobile`. */
    @JavascriptInterface
    fun platform(): String = Device.platform(context)

    /** The app's versionName, e.g. "1.0.0". */
    @JavascriptInterface
    fun version(): String = BuildConfig.VERSION_NAME

    /**
     * Wipes the data (logins) of the given apps. [json] is a JSON array of package names.
     * Returns the JSON string `{"owner":bool,"cleared":[…],"failed":[…]}`. Works only when this app
     * is device owner; otherwise `owner` is false and every package is reported as failed, and the
     * web app falls back to the guided reset. Blocks until the platform has answered for every
     * package or [RESET_TIMEOUT_SECONDS] have passed.
     */
    @JavascriptInterface
    fun resetApps(json: String?): String {
        val requested = parsePackages(json)
        val owner = isDeviceOwner()
        val cleared = Collections.synchronizedSet(LinkedHashSet<String>())
        val failed = Collections.synchronizedSet(LinkedHashSet<String>())

        if (owner && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            clearAsOwner(requested, cleared, failed)
        } else {
            failed.addAll(requested)
        }

        val clearedList = synchronized(cleared) { ArrayList(cleared) }
        val failedList = synchronized(failed) { ArrayList(failed) }
        failedList.removeAll(clearedList.toSet())
        return JSONObject()
            .put("owner", owner)
            .put("cleared", JSONArray(clearedList))
            .put("failed", JSONArray(failedList))
            .toString()
    }

    /** True when this app is the device owner (set once with adb, see setup-tv.sh). */
    @JavascriptInterface
    fun isDeviceOwner(): Boolean = try {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        dpm.isDeviceOwnerApp(context.packageName)
    } catch (e: Exception) {
        false
    }

    /** Opens the system "App info" page of [pkg], used by the guided reset. */
    @JavascriptInterface
    fun openAppSettings(pkg: String?): Boolean {
        val name = clean(pkg)
        if (!PACKAGE_NAME.matches(name)) return false
        val details = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", name, null))
        if (start(details)) return true
        return start(Intent(Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS))
    }

    // ---------------------------------------------------------------------------------------

    @RequiresApi(Build.VERSION_CODES.P)
    private fun clearAsOwner(
        requested: List<String>,
        cleared: MutableSet<String>,
        failed: MutableSet<String>
    ) {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val admin = ComponentName(context, AdminReceiver::class.java)
        // Never wipe this app itself: that would unpair the TV.
        val targets = requested.filter { it != context.packageName }
        failed.addAll(requested.filter { it == context.packageName })
        if (targets.isEmpty()) return

        val latch = CountDownLatch(targets.size)
        val executor = Executors.newSingleThreadExecutor()
        try {
            for (pkg in targets) {
                try {
                    dpm.clearApplicationUserData(
                        admin,
                        pkg,
                        executor,
                        DevicePolicyManager.OnClearApplicationUserDataListener { _, succeeded ->
                            if (succeeded) cleared.add(pkg) else failed.add(pkg)
                            latch.countDown()
                        }
                    )
                } catch (e: Exception) {
                    // SecurityException: not owner any more, or a protected package.
                    Log.w(TAG, "clearApplicationUserData refused for $pkg", e)
                    failed.add(pkg)
                    latch.countDown()
                }
            }
            try {
                latch.await(RESET_TIMEOUT_SECONDS, TimeUnit.SECONDS)
            } catch (e: InterruptedException) {
                Thread.currentThread().interrupt()
            }
        } finally {
            executor.shutdown()
        }
        // No answer within the timeout counts as failed.
        for (pkg in targets) {
            if (!cleared.contains(pkg)) failed.add(pkg)
        }
    }

    private fun parsePackages(json: String?): List<String> {
        val names = LinkedHashSet<String>()
        try {
            val array = JSONArray(clean(json).ifEmpty { "[]" })
            for (i in 0 until array.length()) {
                val name = array.optString(i, "").trim()
                if (PACKAGE_NAME.matches(name)) names.add(name)
            }
        } catch (e: Exception) {
            Log.w(TAG, "resetApps: not a JSON array of package names", e)
        }
        return names.toList()
    }

    @Suppress("DEPRECATION")
    private fun queryActivities(pm: PackageManager, intent: Intent): List<ResolveInfo> {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
        } else {
            pm.queryIntentActivities(intent, 0)
        }
    }

    /** Renders [drawable] to a square PNG data URL: 96 px, or smaller when that is too heavy. */
    private fun iconDataUrl(drawable: Drawable?): String {
        if (drawable == null) return ""
        for (size in ICON_SIZES) {
            val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            try {
                val canvas = Canvas(bitmap)
                drawable.setBounds(0, 0, size, size)
                drawable.draw(canvas)
                val bytes = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes)
                val url = ICON_PREFIX + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
                if (url.length <= MAX_ICON_CHARS) return url
            } finally {
                bitmap.recycle()
            }
        }
        return ""
    }

    private fun openUrl(url: String): Boolean {
        val uri = try {
            Uri.parse(url)
        } catch (e: Exception) {
            return false
        }
        if (uri.scheme.isNullOrEmpty()) return false
        return start(Intent(Intent.ACTION_VIEW, uri))
    }

    private fun start(intent: Intent): Boolean {
        return try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        } catch (e: Exception) {
            // ActivityNotFoundException, SecurityException
            Log.w(TAG, "Cannot start $intent: ${e.message}")
            false
        }
    }

    /** JavaScript `undefined` and `null` arrive as the strings "undefined" and "null". */
    private fun clean(value: String?): String {
        val text = value?.trim().orEmpty()
        return if (text == "undefined" || text == "null") "" else text
    }

    private class AppEntry(val pkg: String, val label: String, val info: ResolveInfo)

    companion object {
        /** Name of the object in the page: `window.AmanoTV`. */
        const val NAME = "AmanoTV"

        private const val TAG = "AmanoBridge"
        private const val MAX_APPS = 80
        private const val ICON_PREFIX = "data:image/png;base64,"

        /** Whole data URL, so it stays under the API's 20 KB limit however that is counted. */
        private const val MAX_ICON_CHARS = 20_000
        private const val RESET_TIMEOUT_SECONDS = 20L
        private val ICON_SIZES = intArrayOf(96, 72, 48)
        private val PACKAGE_NAME = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")
    }
}
