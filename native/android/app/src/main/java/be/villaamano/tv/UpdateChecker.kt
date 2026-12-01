package be.villaamano.tv

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

/**
 * Self-update for the sideloaded app.
 *
 * GET <base>/cast/version.json -> { "version": "1.0.1", "code": 2, "apk": "/cast/app.apk" }.
 * When "code" is higher than the installed versionCode, the APK is downloaded to the app cache and
 * handed to the system installer through a FileProvider. Staff confirm the installation once.
 */
object UpdateChecker {

    private const val TAG = "AmanoUpdate"
    private const val APK_MIME = "application/vnd.android.package-archive"
    private const val CONNECT_TIMEOUT_MS = 15_000
    private const val READ_TIMEOUT_MS = 30_000

    private val running = AtomicBoolean(false)

    /** Version code already offered to the installer in this process; avoids repeated prompts. */
    @Volatile
    private var offeredCode = 0L

    fun check(context: Context) {
        val appContext = context.applicationContext
        if (!running.compareAndSet(false, true)) return
        Thread({
            try {
                runCheck(appContext)
            } catch (e: Exception) {
                Log.w(TAG, "Update check failed", e)
            } finally {
                running.set(false)
            }
        }, "amano-update").start()
    }

    private fun runCheck(context: Context) {
        val base = BuildConfig.BASE_URL.trimEnd('/')
        val versionUrl = URL("$base/cast/version.json")
        val json = JSONObject(readText(versionUrl))
        val remoteCode = json.optLong("code", 0L)
        val apkPath = json.optString("apk", "")
        val installedCode = BuildConfig.VERSION_CODE.toLong()
        if (remoteCode <= installedCode || apkPath.isEmpty() || remoteCode == offeredCode) return

        // The APK must come from the same origin as version.json.
        val apkUrl = URL(versionUrl, apkPath)
        if (apkUrl.protocol != versionUrl.protocol || !apkUrl.host.equals(versionUrl.host, ignoreCase = true)) {
            Log.w(TAG, "Ignoring update from another origin: $apkUrl")
            return
        }

        val dir = File(context.cacheDir, "updates")
        if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Cannot create $dir")
        val target = File(dir, "villa-amano-$remoteCode.apk")
        dir.listFiles()?.forEach { if (it != target) it.delete() }

        if (!isExpectedApk(context, target, installedCode)) {
            val partial = File(dir, "download.part")
            download(apkUrl, partial)
            if (target.exists()) target.delete()
            if (!partial.renameTo(target)) throw IOException("Cannot move the download to $target")
        }
        if (!isExpectedApk(context, target, installedCode)) {
            target.delete()
            Log.w(TAG, "Downloaded file is not a newer Villa Amano APK; ignored")
            return
        }

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", target)
        val install = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, APK_MIME)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        offeredCode = remoteCode
        Handler(Looper.getMainLooper()).post {
            try {
                context.startActivity(install)
            } catch (e: Exception) {
                Log.w(TAG, "No installer could be opened", e)
            }
        }
    }

    /** True when [file] is an APK of this app with a version code above [installedCode]. */
    @Suppress("DEPRECATION")
    private fun isExpectedApk(context: Context, file: File, installedCode: Long): Boolean {
        if (!file.isFile || file.length() == 0L) return false
        val info = context.packageManager.getPackageArchiveInfo(file.absolutePath, 0) ?: return false
        return info.packageName == context.packageName &&
            PackageInfoCompat.getLongVersionCode(info) > installedCode
    }

    private fun open(url: URL): HttpURLConnection {
        val connection = url.openConnection() as HttpURLConnection
        connection.connectTimeout = CONNECT_TIMEOUT_MS
        connection.readTimeout = READ_TIMEOUT_MS
        connection.instanceFollowRedirects = true
        connection.useCaches = false
        connection.setRequestProperty("Cache-Control", "no-cache")
        connection.setRequestProperty("User-Agent", "VillaAmanoTV/${BuildConfig.VERSION_NAME} (Android)")
        return connection
    }

    private fun readText(url: URL): String {
        val connection = open(url)
        try {
            val status = connection.responseCode
            if (status != HttpURLConnection.HTTP_OK) throw IOException("HTTP $status for $url")
            return connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            connection.disconnect()
        }
    }

    private fun download(url: URL, target: File) {
        val connection = open(url)
        try {
            val status = connection.responseCode
            if (status != HttpURLConnection.HTTP_OK) throw IOException("HTTP $status for $url")
            connection.inputStream.use { input ->
                target.outputStream().use { output -> input.copyTo(output) }
            }
        } finally {
            connection.disconnect()
        }
    }
}
