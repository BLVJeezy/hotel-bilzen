package be.villaamano.tv

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Bij het starten: /cast/version.json lezen. Is versionCode hoger, dan de nieuwe APK downloaden en installeren.
 * Als device owner gebeurt dat stil; anders bevestigt het personeel één keer op de tv.
 */
object UpdateChecker {
    private const val BASE = "https://www.villa-amano.be"

    fun check(ctx: Context) = thread(name = "update", isDaemon = true) {
        runCatching {
            val j = JSONObject(get("$BASE/cast/version.json").decodeToString())
            if (j.optInt("versionCode", 0) <= BuildConfig.VERSION_CODE) return@runCatching
            val apk = get(BASE + j.optString("apk", "/cast/app.apk"))
            if (apk.size < 100_000) return@runCatching
            install(ctx.applicationContext, apk)
        }
    }

    private fun get(u: String): ByteArray {
        val c = URL(u).openConnection() as HttpURLConnection
        c.connectTimeout = 15_000; c.readTimeout = 60_000
        c.setRequestProperty("cache-control", "no-cache")
        return c.inputStream.use { it.readBytes() }.also { c.disconnect() }
    }

    private fun install(ctx: Context, apk: ByteArray) {
        val pi = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(ctx.packageName)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = pi.createSession(params)
        pi.openSession(id).use { s ->
            s.openWrite("villa-amano.apk", 0, apk.size.toLong()).use { it.write(apk); s.fsync(it) }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val cb = PendingIntent.getBroadcast(ctx, id, Intent(ctx, InstallReceiver::class.java), flags)
            s.commit(cb.intentSender)
        }
    }
}
