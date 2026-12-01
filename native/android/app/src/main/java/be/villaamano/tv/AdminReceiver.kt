package be.villaamano.tv

import android.app.admin.DeviceAdminReceiver

/**
 * Device admin component. It has no behaviour of its own; it exists so the app can be made
 * device owner:
 *
 *     adb shell dpm set-device-owner be.villaamano.tv/.AdminReceiver
 *
 * As device owner the app may clear the data of other apps (see [AmanoBridge.resetApps]) and may
 * start its activity from the background after boot (see [BootReceiver]).
 */
class AdminReceiver : DeviceAdminReceiver()
