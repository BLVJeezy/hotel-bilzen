package be.villaamano.tv

import android.content.Context
import android.content.pm.PackageManager

/** Small helpers shared by the activity and the JavaScript bridge. */
object Device {

    const val PLATFORM_TV = "android-tv"
    const val PLATFORM_MOBILE = "android-mobile"

    fun isTv(context: Context): Boolean =
        context.packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)

    /** Value of the `platform` query parameter and of `AmanoTV.platform()`. */
    fun platform(context: Context): String =
        if (isTv(context)) PLATFORM_TV else PLATFORM_MOBILE
}
