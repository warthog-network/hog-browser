package network.warthog.hog

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Process
import org.json.JSONObject

/**
 * Turns the official Tailscale app on and off on this phone.
 *
 * Android lets only that app own its VPN, so hog sends the CONNECT_VPN and
 * DISCONNECT_VPN intents Tailscale publishes for Tasker. A newer Tailscale
 * build handles them in AutomationActivity, which can wake a slept app.
 * Older builds listen on IPNReceiver. The user must already be signed in
 * and have allowed Tailscale's VPN once inside that app.
 */
object PhoneTailscale {
    const val PACKAGE = "com.tailscale.ipn"
    private const val CONNECT = "com.tailscale.ipn.CONNECT_VPN"
    private const val DISCONNECT = "com.tailscale.ipn.DISCONNECT_VPN"
    private const val ACTIVITY = "com.tailscale.ipn.AutomationActivity"
    private const val RECEIVER = "com.tailscale.ipn.IPNReceiver"
    private const val PLAY = "https://play.google.com/store/apps/details?id=$PACKAGE"

    fun status(activity: Activity): JSONObject {
        val installed = installed(activity)
        var vpn = false
        var tailscale = false
        if (installed) {
            val cm = activity.getSystemService(ConnectivityManager::class.java)
            val uid = tailscaleUid(activity)
            if (cm != null) {
                for (caps in vpnNetworks(cm)) {
                    vpn = true
                    if (uid != null && owns(caps, uid)) tailscale = true
                }
            }
        }
        return JSONObject()
            .put("installed", installed)
            .put("vpn", vpn)
            .put("tailscale", tailscale)
            .put("detail", detail(installed, vpn, tailscale))
    }

    /** Ask Tailscale to connect or disconnect. Call this on the main thread. */
    fun request(activity: Activity, on: Boolean): JSONObject {
        if (!installed(activity)) {
            return fail(
                "install",
                "Install the Tailscale app, sign in once, and allow its VPN. Then this switch can turn it on and off."
            )
        }
        val action = if (on) CONNECT else DISCONNECT
        try {
            activity.startActivity(explicit(action, ACTIVITY).addFlags(Intent.FLAG_ACTIVITY_NO_ANIMATION))
            return ok("activity")
        } catch (_: ActivityNotFoundException) {
            // Tailscale before the automation activity. Fall through to the broadcast.
        } catch (_: SecurityException) {
            // The activity exists but this app may not start it. Try the broadcast.
        }
        val broadcast = explicit(action, RECEIVER).addFlags(Intent.FLAG_INCLUDE_STOPPED_PACKAGES)
        val receivers = activity.packageManager.queryBroadcastReceivers(broadcast, 0)
        if (receivers.isNotEmpty()) {
            activity.sendBroadcast(broadcast)
            return ok("broadcast")
        }
        open(activity)
        return fail(
            "open",
            "This Tailscale version has no switch hog can press. Use the switch in the Tailscale app."
        )
    }

    /** Open Tailscale, or the Play Store page when it is not installed. */
    fun open(activity: Activity) {
        val launch = activity.packageManager.getLaunchIntentForPackage(PACKAGE)
        if (launch != null) {
            activity.startActivity(launch)
            return
        }
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(PLAY)))
        } catch (_: ActivityNotFoundException) {
            // No browser. The screen text already says to install Tailscale.
        }
    }

    private fun installed(activity: Activity): Boolean = tailscaleUid(activity) != null

    private fun tailscaleUid(activity: Activity): Int? {
        return try {
            @Suppress("DEPRECATION")
            activity.packageManager.getApplicationInfo(PACKAGE, 0).uid
        } catch (_: PackageManager.NameNotFoundException) {
            null
        }
    }

    private fun vpnNetworks(cm: ConnectivityManager): List<NetworkCapabilities> {
        val found = ArrayList<NetworkCapabilities>()
        val seen = HashSet<String>()
        fun add(network: android.net.Network?) {
            if (network == null || !seen.add(network.toString())) return
            val caps = cm.getNetworkCapabilities(network) ?: return
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) found.add(caps)
        }
        add(cm.activeNetwork)
        @Suppress("DEPRECATION") // one-shot VPN snapshot; a callback cannot answer a tap
        val networks = cm.allNetworks
        for (network in networks) add(network)
        return found
    }

    private fun owns(caps: NetworkCapabilities, uid: Int): Boolean {
        if (Build.VERSION.SDK_INT < 30) return false
        val owner = caps.ownerUid
        return owner != Process.INVALID_UID && owner == uid
    }

    private fun detail(installed: Boolean, vpn: Boolean, tailscale: Boolean): String = when {
        !installed ->
            "The Tailscale app is not installed. Install it, sign in, and allow its VPN. This switch uses that app."
        tailscale ->
            "Tailscale is connected on this phone."
        vpn ->
            "A VPN is connected. Android does not say which app. Turn off asks the Tailscale app to disconnect. This phone then loses hog until you turn Tailscale back on."
        else ->
            "Tailscale is off on this phone. Turn it on to reach hog. The Tailscale app must already be signed in, and no other VPN can be connected."
    }

    private fun explicit(action: String, className: String): Intent =
        Intent(action).setClassName(PACKAGE, className)

    private fun ok(via: String): JSONObject =
        JSONObject().put("ok", true).put("via", via)

    private fun fail(needs: String, error: String): JSONObject =
        JSONObject().put("ok", false).put("needs", needs).put("error", error)
}
