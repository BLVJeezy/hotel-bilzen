package be.villaamano.tv

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * Opens the app after the TV has booted.
 *
 * Android 10+ blocks activity starts from the background. The start below is allowed when the app
 * is device owner (always exempt) and is not needed when the app is the HOME app, because the
 * system then starts it by itself. In any other setup the start is silently dropped by the system.
 */
class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            "android.intent.action.QUICKBOOT_POWERON",
            "com.htc.intent.action.QUICKBOOT_POWERON" -> {
                val launch = Intent(context, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try {
                    context.startActivity(launch)
                } catch (e: Exception) {
                    Log.w(TAG, "Could not start the app after boot", e)
                }
            }
        }
    }

    private companion object {
        const val TAG = "AmanoBoot"
    }
}
