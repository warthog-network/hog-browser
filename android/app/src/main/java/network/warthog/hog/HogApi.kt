package network.warthog.hog

import java.io.IOException
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.net.UnknownHostException

/** HTTP to hog's phone API (/m/v1/...) over the tailnet. */
class HogApi(private val store: TokenStore) {
    class Resp(val status: Int, val text: String)

    /** Set once the .ts.net name failed to resolve, so later calls go straight to the IP. */
    @Volatile var usingIp = false
        private set

    fun url(host: String, port: Int, route: String): URL = URL("http://${Tailnet.urlHost(host)}:$port/m/v1/$route")

    /**
     * Pick the address to use: the .ts.net name when the phone can resolve it,
     * otherwise hog's Tailscale IP. Android's "Use Tailscale DNS" being off
     * (or Private DNS in the way) breaks MagicDNS names but not the IP.
     */
    fun pick(host: String, ip: String): String {
        val name = host.takeIf { it.isNotEmpty() && Tailnet.isTsName(it) }
        val addr = ip.takeIf { it.isNotEmpty() && Tailnet.isIp(it) }
        if (name == null) return addr ?: host
        if (addr == null) return name
        if (usingIp) return addr
        return try {
            InetAddress.getByName(name)
            name
        } catch (e: UnknownHostException) {
            usingIp = true
            addr
        }
    }

    fun current(): String = pick(store.host, store.ip)

    /**
     * Address for one paired computer, without changing which address the
     * selected computer uses. Tries the .ts.net name, then the Tailscale IP.
     */
    fun route(host: String, ip: String): String {
        val name = host.takeIf { it.isNotEmpty() && Tailnet.isTsName(it) }
        val addr = ip.takeIf { it.isNotEmpty() && Tailnet.isIp(it) }
        if (name == null) return addr ?: host
        if (addr == null) return name
        return try {
            InetAddress.getByName(name)
            name
        } catch (e: UnknownHostException) {
            addr
        }
    }

    /** The next call tries the .ts.net name again. Used when the selected hog changes. */
    fun clearRoute() {
        usingIp = false
    }

    /** A connection to an authenticated route. Throws if this phone is not paired. */
    fun open(method: String, route: String, timeoutMs: Int = 15_000): HttpURLConnection {
        val token = store.token() ?: throw IOException("not paired")
        return openPinned(method, route, current(), store.port, token, timeoutMs)
    }

    /**
     * Same as [open], but the computer is fixed by the caller.
     * An upload started on one hog keeps using that hog after the phone switches.
     */
    fun openPinned(method: String, route: String, host: String, port: Int, token: String, timeoutMs: Int = 15_000): HttpURLConnection {
        Tailnet.problem(host, port)?.let { throw IOException(it) }
        val conn = url(host, port, route).openConnection() as HttpURLConnection
        conn.requestMethod = method
        conn.connectTimeout = 10_000
        conn.readTimeout = timeoutMs
        conn.instanceFollowRedirects = false
        conn.useCaches = false
        conn.setRequestProperty("Authorization", "Bearer $token")
        conn.setRequestProperty("Accept", "application/json, */*")
        return conn
    }

    fun read(conn: HttpURLConnection): Resp {
        val status = conn.responseCode
        val stream = if (status >= 400) conn.errorStream else conn.inputStream
        val text = stream?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
        return Resp(status, text)
    }

    /** POST JSON to a route that changes something. */
    fun postJson(route: String, body: String): Resp {
        val token = store.token() ?: throw IOException("not paired")
        return postPinned(route, body, current(), store.port, token)
    }

    /** POST JSON to the computer captured when a long call, such as an upload, started. */
    fun postPinned(route: String, body: String, host: String, port: Int, token: String): Resp {
        val conn = openPinned("POST", route, host, port, token, timeoutMs = 120_000)
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json")
        conn.setRequestProperty("x-hog-files", "1")
        val bytes = body.toByteArray(Charsets.UTF_8)
        conn.setFixedLengthStreamingMode(bytes.size)
        conn.outputStream.use { it.write(bytes) }
        return try { read(conn) } finally { conn.disconnect() }
    }

    /** Pairing needs no token: trade hog's one-time code for one. Tries the name, then the IP. */
    fun pair(host: String, ip: String, port: Int, code: String, deviceName: String): Resp {
        val target = pick(host, ip)
        Tailnet.problem(target, port)?.let { throw IOException(it) }
        val conn = url(target, port, "pair").openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 10_000
        conn.readTimeout = 20_000
        conn.instanceFollowRedirects = false
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json")
        val body = org.json.JSONObject().put("code", code).put("name", deviceName).toString().toByteArray()
        conn.setFixedLengthStreamingMode(body.size)
        conn.outputStream.use { it.write(body) }
        return try { read(conn) } finally { conn.disconnect() }
    }
}
