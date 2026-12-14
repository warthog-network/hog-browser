package network.warthog.hog

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import com.google.zxing.integration.android.IntentIntegrator
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.security.SecureRandom
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var store: TokenStore
    private lateinit var api: HogApi
    private lateinit var assets: WebViewAssetLoader
    private val io = Executors.newFixedThreadPool(4)
    private val main = Handler(Looper.getMainLooper())
    private var pageReady = false
    private var pendingScan: String? = null
    private var uploadTarget: Pair<String, String>? = null
    private val sendBusy = AtomicBoolean(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = TokenStore(this)
        api = HogApi(store)
        assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = WebView(this)
        web.setBackgroundColor(0xFF050505.toInt())
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
            setSupportMultipleWindows(false)
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val url = request.url
                if (url.scheme != "https" || url.host != APP_HOST) return blocked()
                val path = url.path ?: ""
                if (path.startsWith("/hog/")) return proxy(request)
                return assets.shouldInterceptRequest(url) ?: blocked()
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == APP_HOST) return false
                openExternal(url.toString())
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
                pendingScan?.let { deliverScan(it) }
                pendingScan = null
            }
        }
        web.addJavascriptInterface(Bridge(), "HogNative")
        setContentView(web)
        web.loadUrl("https://$APP_HOST/assets/web/index.html")
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        if (pageReady) js("window.hogNative && window.hogNative.resume()")
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("window.hogBack ? window.hogBack() : false") { handled ->
            if (handled != "true") {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

    override fun onDestroy() {
        io.shutdownNow()
        web.destroy()
        super.onDestroy()
    }

    private fun handleIntent(intent: Intent?) {
        val data = intent?.data ?: return
        if (data.scheme == "hogpair") {
            if (pageReady) deliverScan(data.toString()) else pendingScan = data.toString()
        }
    }

    private fun deliverScan(text: String) = js("window.hogNative.scanned(${JSONObject.quote(text)})")

    // ---------- WebView <-> hog ----------

    private fun blocked() = WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", emptyMap(), ByteArrayInputStream(ByteArray(0)))

    private fun jsonResponse(status: Int, error: String): WebResourceResponse {
        val body = JSONObject().put("ok", false).put("error", error).toString().toByteArray()
        return WebResourceResponse("application/json", "utf-8", status, if (status == 401) "Unauthorized" else "Error", mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(body))
    }

    /** GET/HEAD from the page to /hog/<route> goes to hog with this phone's token. */
    private fun proxy(request: WebResourceRequest): WebResourceResponse {
        if (request.method != "GET" && request.method != "HEAD") return jsonResponse(405, "Use the app bridge for changes.")
        if (!store.paired) return jsonResponse(401, "This phone is not paired.")
        val route = (request.url.encodedPath ?: "").removePrefix("/hog/")
        if (!ROUTE_GET.matches(route)) return jsonResponse(404, "Not found")
        val query = request.url.encodedQuery?.let { "?$it" } ?: ""
        return try {
            val conn = api.open(request.method, route + query, timeoutMs = 60_000)
            request.requestHeaders.entries.firstOrNull { it.key.equals("range", true) }?.let { conn.setRequestProperty("Range", it.value) }
            val status = conn.responseCode
            if (status in 300..399 || status < 200) return jsonResponse(502, "hog answered $status")
            val stream: InputStream = (if (status >= 400) conn.errorStream else conn.inputStream) ?: ByteArrayInputStream(ByteArray(0))
            val type = conn.contentType ?: "application/octet-stream"
            val mime = type.substringBefore(';').trim()
            val charset = Regex("charset=([^;]+)", RegexOption.IGNORE_CASE).find(type)?.groupValues?.get(1)?.trim()
            val headers = mutableMapOf<String, String>()
            for (name in listOf("Content-Range", "Content-Length", "Accept-Ranges", "Content-Disposition", "Cache-Control", "ETag", "Last-Modified")) {
                conn.getHeaderField(name)?.let { headers[name] = it }
            }
            WebResourceResponse(mime, charset, status, conn.responseMessage?.ifBlank { null } ?: "OK", headers, stream)
        } catch (e: IOException) {
            jsonResponse(502, "Could not reach hog. Is Tailscale on? (${e.message ?: "network error"})")
        }
    }

    private fun js(script: String) = main.post { if (!isDestroyed) web.evaluateJavascript(script, null) }

    /** JavascriptInterface calls run off the main thread. Activity starts must not. */
    private fun onMain(block: () -> String): String {
        if (Looper.myLooper() == Looper.getMainLooper()) return block()
        val box = arrayOfNulls<String>(1)
        val latch = CountDownLatch(1)
        main.post {
            box[0] = try {
                block()
            } catch (_: Exception) {
                JSONObject().put("ok", false).put("error", "Android blocked that.").toString()
            }
            latch.countDown()
        }
        if (!latch.await(3, TimeUnit.SECONDS)) {
            return JSONObject().put("ok", false).put("error", "The phone did not answer.").toString()
        }
        return box[0] ?: JSONObject().put("ok", false).put("error", "The phone did not answer.").toString()
    }

    private fun done(id: Int, status: Int, text: String) =
        js("window.hogNative.done($id, ${status in 200..299}, $status, ${JSONObject.quote(text)})")

    private fun event(obj: JSONObject) = js("window.hogNative.event(${JSONObject.quote(obj.toString())})")

    private fun toast(text: String) = main.post { Toast.makeText(this, text, Toast.LENGTH_SHORT).show() }

    private fun openExternal(url: String) {
        val uri = Uri.parse(url)
        if (uri.scheme != "http" && uri.scheme != "https") return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            toast("No app can open $url")
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun state(): String {
            val hogs = org.json.JSONArray()
            for (hog in store.list()) {
                hogs.put(
                    JSONObject()
                        .put("id", hog.id)
                        .put("host", hog.host)
                        .put("ip", hog.ip)
                        .put("port", hog.port)
                        .put("label", hog.label)
                        .put("current", hog.id == store.id())
                )
            }
            return JSONObject()
                .put("paired", store.paired)
                .put("id", store.id())
                .put("host", store.host)
                .put("ip", store.ip)
                .put("via", if (store.paired) api.current() else "")
                .put("port", store.port)
                .put("device", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
                .put("version", "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                .put("hogs", hogs)
                .put("nodeId", store.nodeId())
                .put("nodeHost", store.nodeHost())
                .put("nodePort", store.nodePort())
                .toString()
        }

        /** Remember which paired hog the other computers mine to. */
        @JavascriptInterface
        fun setNode(id: String, port: Int, host: String): String {
            store.setNode(id, port, host)
            return state()
        }

        /** Switch which paired computer the phone talks to. */
        @JavascriptInterface
        fun select(id: String): String {
            if (store.select(id)) api.clearRoute()
            return state()
        }

        @JavascriptInterface
        fun pair(id: Int, rawHost: String, rawIp: String, port: Int, code: String) {
            var host = Tailnet.normalizeHost(rawHost)
            var ip = Tailnet.normalizeHost(rawIp)
            // Someone typed the IP into the address box.
            if (Tailnet.isIp(host)) { if (ip.isEmpty()) ip = host; host = "" }
            if (ip.isNotEmpty() && !Tailnet.isIp(ip)) ip = ""
            val shown = host.ifEmpty { ip }
            (if (shown.isEmpty()) "Type hog's address." else Tailnet.problem(shown, port))?.let {
                done(id, 0, JSONObject().put("ok", false).put("error", it).toString())
                return
            }
            if (!store.canSave(host, ip, port)) {
                done(id, 0, JSONObject().put("ok", false).put("error", "This phone can pair ${TokenStore.MAX_HOGS} hogs. Forget one first.").toString())
                return
            }
            io.execute {
                try {
                    // A previous hog may have fallen back to its IP. This pair starts from the name.
                    api.clearRoute()
                    val resp = api.pair(host, ip, port, code, "${Build.MANUFACTURER} ${Build.MODEL}".trim())
                    if (resp.status == 200) {
                        val body = JSONObject(resp.text)
                        val token = body.getString("token")
                        try {
                            store.save(host, ip, port, token)
                        } catch (e: IllegalStateException) {
                            api.clearRoute()
                            done(id, 0, JSONObject().put("ok", false).put("error", "This phone can pair ${TokenStore.MAX_HOGS} hogs. Forget one first.").toString())
                            return@execute
                        }
                        // The token stays on the Kotlin side; the page only learns it worked.
                        done(id, 200, JSONObject().put("ok", true).put("device", body.optJSONObject("device")).toString())
                    } else {
                        api.clearRoute()
                        done(id, resp.status, resp.text)
                    }
                } catch (e: java.net.UnknownHostException) {
                    api.clearRoute()
                    done(id, 0, JSONObject().put("ok", false).put("error", "This phone cannot look up $host. In the Tailscale app turn on Use Tailscale DNS, or type hog's Tailscale IP (100.x) as the address.").toString())
                } catch (e: Exception) {
                    val where = try { api.pick(host, ip) } catch (e2: Exception) { host.ifEmpty { ip } }
                    api.clearRoute()
                    done(id, 0, JSONObject().put("ok", false).put("error", "Could not reach hog at $where:$port. Is Tailscale on, and Phone app turned on in hog? (${e.message ?: "network error"})").toString())
                }
            }
        }

        @JavascriptInterface
        fun post(id: Int, route: String, body: String) {
            if (!ROUTE_POST.matches(route)) {
                done(id, 404, JSONObject().put("ok", false).put("error", "Not available from the phone.").toString())
                return
            }
            io.execute {
                try {
                    val resp = api.postJson(route, body)
                    done(id, resp.status, resp.text)
                } catch (e: Exception) {
                    done(id, 0, JSONObject().put("ok", false).put("error", "Could not reach hog. (${e.message ?: "network error"})").toString())
                }
            }
        }

        @JavascriptInterface
        fun scan() = main.post {
            IntentIntegrator(this@MainActivity)
                .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                .setPrompt(getString(R.string.scan_prompt))
                .setBeepEnabled(false)
                .setOrientationLocked(false)
                .initiateScan()
        }

        @JavascriptInterface
        fun upload(root: String, dir: String) = main.post {
            uploadTarget = root to dir
            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            @Suppress("DEPRECATION")
            startActivityForResult(pick, REQ_UPLOAD)
        }

        @JavascriptInterface
        fun download(root: String, path: String, name: String) {
            io.execute { saveToDownloads(root, path, name) }
        }

        @JavascriptInterface
        fun share(root: String, path: String, name: String) {
            io.execute { shareFile(root, path, name) }
        }

        /** Copy a file or folder from the computer on screen into another paired hog's hog-shares. */
        @JavascriptInterface
        fun sendTo(destId: String, root: String, path: String) {
            io.execute { copyToHog(destId, root, path) }
        }

        /** Native player for videos; the token stays on this side. */
        @JavascriptInterface
        fun play(root: String, path: String, name: String) = main.post {
            startActivity(Intent(this@MainActivity, PlayerActivity::class.java)
                .putExtra(PlayerActivity.EXTRA_ROOT, root)
                .putExtra(PlayerActivity.EXTRA_PATH, path)
                .putExtra(PlayerActivity.EXTRA_NAME, name))
        }

        @JavascriptInterface
        fun openUrl(url: String) = main.post { openExternal(url) }

        /** Tailscale VPN on this phone, not the Tailscale container on the computer. */
        @JavascriptInterface
        fun phoneTailscale(): String = PhoneTailscale.status(this@MainActivity).toString()

        @JavascriptInterface
        fun phoneTailscaleSet(on: Boolean): String = onMain {
            PhoneTailscale.request(this@MainActivity, on).toString()
        }

        @JavascriptInterface
        fun phoneTailscaleOpen() = main.post { PhoneTailscale.open(this@MainActivity) }

        @JavascriptInterface
        fun openJellyfin(url: String) = main.post {
            if (url.startsWith("http")) {
                val clip = getSystemService(ClipboardManager::class.java)
                clip?.setPrimaryClip(ClipData.newPlainText("Jellyfin server", url))
            }
            val launch = packageManager.getLaunchIntentForPackage(JELLYFIN_PACKAGE)
            if (launch != null) {
                toast("Server address copied. Paste it if Jellyfin asks.")
                startActivity(launch)
            } else {
                openExternal(url)
            }
        }

        @JavascriptInterface
        fun forget() {
            store.forget()
            api.clearRoute()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_UPLOAD) {
            val target = uploadTarget ?: return
            uploadTarget = null
            if (resultCode != RESULT_OK || data == null) return
            val uris = mutableListOf<Uri>()
            data.clipData?.let { clip -> for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri) }
            if (uris.isEmpty()) data.data?.let { uris.add(it) }
            io.execute { for (uri in uris) uploadOne(uri, target.first, target.second) }
            return
        }
        val scan = IntentIntegrator.parseActivityResult(requestCode, resultCode, data)
        if (scan != null) {
            scan.contents?.let { deliverScan(it) }
            return
        }
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
    }

    // ---------- files ----------

    private fun q(vararg pairs: Pair<String, String>) = pairs.joinToString("&") { "${it.first}=${Uri.encode(it.second)}" }

    private fun uploadOne(uri: Uri, root: String, dir: String) {
        val hogId = store.id()
        val pinnedToken = store.token()
        val pinnedHost = api.current()
        val pinnedPort = store.port
        var name = "upload"
        var size = -1L
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                c.getString(0)?.let { name = it }
                if (!c.isNull(1)) size = c.getLong(1)
            }
        }
        name = name.replace('/', '_').replace('\\', '_').ifBlank { "upload" }
        val key = ByteArray(8).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
        val report = { sent: Long, total: Long, isDone: Boolean, error: String? ->
            event(JSONObject().put("type", "upload").put("key", key).put("name", name).put("hog", hogId).put("sent", sent).put("total", total).put("done", isDone).apply { if (error != null) put("error", error) })
        }
        if (pinnedToken.isNullOrEmpty()) {
            report(0, size, false, "This phone is not paired.")
            return
        }
        var source: File? = null
        try {
            if (size < 0) {
                // Unknown size: copy to the cache first so chunks can say the total.
                source = File(cacheDir, "up-$key").also { f -> contentResolver.openInputStream(uri)!!.use { input -> f.outputStream().use { input.copyTo(it) } } }
                size = source.length()
            }
            val input = source?.inputStream() ?: contentResolver.openInputStream(uri) ?: throw IOException("Cannot read that file.")
            input.use { stream ->
                val buf = ByteArray(CHUNK)
                var offset = 0L
                report(0, size, false, null)
                do {
                    var n = 0
                    while (n < buf.size) {
                        val r = stream.read(buf, n, buf.size - n)
                        if (r < 0) break
                        n += r
                    }
                    putChunk(root, dir, name, key, offset, size, buf, n, pinnedHost, pinnedPort, pinnedToken)
                    offset += n
                    report(offset, size, offset >= size, null)
                } while (offset < size)
            }
        } catch (e: Exception) {
            report(0, size, false, e.message ?: "Upload failed")
            try { api.postPinned("files/upload/cancel", JSONObject().put("root", root).put("dir", dir).put("rel", name).put("id", key).toString(), pinnedHost, pinnedPort, pinnedToken) } catch (_: Exception) {}
        } finally {
            source?.delete()
        }
    }

    private fun putChunk(root: String, dir: String, name: String, id: String, offset: Long, total: Long, buf: ByteArray, n: Int, host: String, port: Int, token: String) {
        var attempt = 0
        while (true) {
            try {
                val conn = api.openPinned("PUT", "files/upload?" + q("root" to root, "dir" to dir, "rel" to name, "id" to id, "offset" to offset.toString(), "total" to total.toString()), host, port, token, timeoutMs = 120_000)
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/octet-stream")
                conn.setRequestProperty("x-hog-files", "1")
                conn.setFixedLengthStreamingMode(n)
                conn.outputStream.use { it.write(buf, 0, n) }
                val resp = api.read(conn)
                conn.disconnect()
                if (resp.status == 200) return
                throw HogError(errorText(resp))
            } catch (e: HogError) {
                throw IOException(e.message)
            } catch (e: IOException) {
                attempt += 1
                // A dropped connection may still have landed the chunk; ask hog.
                val landed = try {
                    val conn = api.openPinned("GET", "files/upload?" + q("root" to root, "dir" to dir, "rel" to name, "id" to id), host, port, token)
                    val resp = api.read(conn)
                    conn.disconnect()
                    JSONObject(resp.text).optLong("size", -1)
                } catch (_: Exception) { -1L }
                if (landed == offset + n) return
                if (attempt >= 3 || landed != offset) throw e
                Thread.sleep(1500L * attempt)
            }
        }
    }

    private class HogError(message: String) : Exception(message)

    private fun errorText(resp: HogApi.Resp): String = try {
        JSONObject(resp.text).optString("error").ifBlank { "hog answered ${resp.status}" }
    } catch (_: Exception) { "hog answered ${resp.status}" }

    private fun mimeFor(name: String): String =
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"

    private fun fetchRaw(root: String, path: String) =
        api.open("GET", "files/raw?" + q("root" to root, "path" to path, "download" to "1"), timeoutMs = 120_000)

    private fun saveToDownloads(root: String, path: String, rawName: String) {
        val name = rawName.replace('/', '_').ifBlank { "download" }
        event(JSONObject().put("type", "download").put("name", name).put("done", false))
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, mimeFor(name))
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Hog")
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        var item: Uri? = null
        try {
            val conn = fetchRaw(root, path)
            if (conn.responseCode != 200) throw IOException(errorText(api.read(conn)))
            val target = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: throw IOException("Android would not make the file.")
            item = target
            conn.inputStream.use { input -> (contentResolver.openOutputStream(target) ?: throw IOException("Cannot write to Downloads.")).use { input.copyTo(it, 256 * 1024) } }
            conn.disconnect()
            values.clear()
            values.put(MediaStore.Downloads.IS_PENDING, 0)
            contentResolver.update(target, values, null, null)
            event(JSONObject().put("type", "download").put("name", name).put("done", true))
        } catch (e: Exception) {
            item?.let { contentResolver.delete(it, null, null) }
            event(JSONObject().put("type", "download").put("name", name).put("error", "Download failed: ${e.message ?: "network error"}"))
        }
    }

    private fun shareFile(root: String, path: String, rawName: String) {
        val name = rawName.replace('/', '_').ifBlank { "file" }
        try {
            val dir = File(cacheDir, "shared").apply { mkdirs() }
            dir.listFiles()?.forEach { it.delete() }
            val out = File(dir, name)
            event(JSONObject().put("type", "toast").put("text", "Getting $name…"))
            val conn = fetchRaw(root, path)
            if (conn.responseCode != 200) throw IOException(errorText(api.read(conn)))
            conn.inputStream.use { input -> out.outputStream().use { input.copyTo(it, 256 * 1024) } }
            conn.disconnect()
            val uri = FileProvider.getUriForFile(this, "$packageName.files", out)
            val send = Intent(Intent.ACTION_SEND)
                .setType(mimeFor(name))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            main.post { startActivity(Intent.createChooser(send, name)) }
        } catch (e: Exception) {
            event(JSONObject().put("type", "toast").put("text", "Share failed: ${e.message ?: "network error"}").put("error", true))
        }
    }

    private class SendJob(val dest: String) {
        var current = ""
        var filesSeen = 0
        var filesDone = 0
        var filesTotal = 0
        var bytesDone = 0L
        var bytesTotal = 0L
        var finishedBytes = 0L
        var countedBytes = 0L
        var expected = 0L
        var skipped = 0
        var cut = false

        fun note(sent: Long, total: Long) {
            if (total != expected) {
                bytesTotal += total - expected
                expected = total
            }
            bytesDone = finishedBytes + sent
        }

        fun finishFile(total: Long) {
            finishedBytes += total
            bytesDone = finishedBytes
            filesDone += 1
            current = ""
            expected = 0
        }

        fun event(phase: String): JSONObject = JSONObject()
            .put("type", "send")
            .put("phase", phase)
            .put("current", current)
            .put("filesSeen", filesSeen)
            .put("filesDone", filesDone)
            .put("filesTotal", filesTotal)
            .put("bytesDone", bytesDone)
            .put("bytesTotal", bytesTotal)
            .put("dest", dest)
            .put("skipped", skipped)
            .put("cut", cut)
            .put("done", phase == "done")
    }

    private fun sendEvent(obj: JSONObject) {
        if (!obj.has("type")) obj.put("type", "send")
        event(obj)
    }

    private fun badName(name: String): Boolean {
        if (name.isEmpty() || name == "." || name == "..") return true
        if (name != name.trim() || name.length > 255) return true
        if (name == ".hog-trash" || name.startsWith(".hog-upload-")) return true
        return name.any { it == '/' || it == '\\' || it.code < 0x20 || it.code == 0x7f }
    }

    private fun listFolder(host: String, port: Int, token: String, root: String, path: String): JSONObject? {
        val conn = api.openPinned("GET", "files/list?" + q("root" to root, "path" to path), host, port, token, timeoutMs = 60_000)
        val resp = try { api.read(conn) } finally { conn.disconnect() }
        if (resp.status == 200) return JSONObject(resp.text.ifBlank { "{}" })
        val err = errorText(resp)
        if (err.contains("file, not a folder", ignoreCase = true)) return null
        throw IOException(err)
    }

    private fun makeDir(host: String, port: Int, token: String, root: String, parent: String, name: String) {
        val body = JSONObject().put("root", root).put("path", parent).put("name", name).toString()
        val resp = api.postPinned("files/mkdir", body, host, port, token)
        if (resp.status in 200..299) return
        val err = errorText(resp)
        if (err.contains("already there", ignoreCase = true)) return
        throw IOException(err)
    }

    private fun pipeFile(
        sourceHost: String, sourcePort: Int, sourceToken: String, fromRoot: String, fromPath: String,
        destHost: String, destPort: Int, destToken: String, toRoot: String, toDir: String, name: String,
        onProgress: (Long, Long) -> Unit,
    ): Long {
        val conn = api.openPinned("GET", "files/raw?" + q("root" to fromRoot, "path" to fromPath), sourceHost, sourcePort, sourceToken, timeoutMs = 120_000)
        try {
            if (conn.responseCode != 200) throw IOException(errorText(api.read(conn)))
            val total = conn.contentLengthLong
            if (total < 0) throw IOException("That file did not say how big it is.")
            val id = ByteArray(8).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
            conn.inputStream.use { stream ->
                val buf = ByteArray(CHUNK)
                if (total == 0L) {
                    putChunk(toRoot, toDir, name, id, 0, 0, buf, 0, destHost, destPort, destToken)
                    onProgress(0, 0)
                    return 0
                }
                var offset = 0L
                while (offset < total) {
                    val want = minOf(buf.size.toLong(), total - offset).toInt()
                    var n = 0
                    while (n < want) {
                        val read = stream.read(buf, n, want - n)
                        if (read < 0) break
                        n += read
                    }
                    if (n == 0) throw IOException("That file ended early.")
                    putChunk(toRoot, toDir, name, id, offset, total, buf, n, destHost, destPort, destToken)
                    offset += n
                    onProgress(offset, total)
                }
            }
            return total
        } finally {
            conn.disconnect()
        }
    }

    private fun countTree(host: String, port: Int, token: String, root: String, path: String, display: String, job: SendJob) {
        val listed = listFolder(host, port, token, root, path) ?: return
        if (listed.optBoolean("truncated")) job.cut = true
        val entries = listed.optJSONArray("entries") ?: JSONArray()
        for (i in 0 until entries.length()) {
            val entry = entries.getJSONObject(i)
            val name = entry.optString("name")
            if (badName(name)) continue
            val child = if (path.isEmpty()) name else "$path/$name"
            val shown = if (display.isEmpty()) name else "$display/$name"
            when (entry.optString("type")) {
                "dir" -> countTree(host, port, token, root, child, shown, job)
                "file" -> {
                    job.filesSeen += 1
                    job.countedBytes += entry.optLong("size")
                    job.current = shown
                    sendEvent(job.event("count"))
                }
            }
        }
    }

    private fun copyTree(
        sourceHost: String, sourcePort: Int, sourceToken: String, fromRoot: String, fromPath: String,
        destHost: String, destPort: Int, destToken: String, toRoot: String, toDir: String, name: String, display: String,
        job: SendJob,
    ) {
        val listed = listFolder(sourceHost, sourcePort, sourceToken, fromRoot, fromPath)
        if (listed == null) {
            job.current = display
            job.expected = 0
            sendEvent(job.event("send"))
            val total = pipeFile(sourceHost, sourcePort, sourceToken, fromRoot, fromPath, destHost, destPort, destToken, toRoot, toDir, name) { sent, size ->
                job.note(sent, size)
                sendEvent(job.event("send"))
            }
            job.finishFile(total)
            sendEvent(job.event("send"))
            return
        }
        makeDir(destHost, destPort, destToken, toRoot, toDir, name)
        val next = if (toDir.isEmpty()) name else "$toDir/$name"
        if (listed.optBoolean("truncated")) job.cut = true
        val entries = listed.optJSONArray("entries") ?: JSONArray()
        for (i in 0 until entries.length()) {
            val entry = entries.getJSONObject(i)
            val entryName = entry.optString("name")
            if (badName(entryName)) {
                job.skipped += 1
                continue
            }
            val child = "$fromPath/$entryName"
            val shown = "$display/$entryName"
            when (entry.optString("type")) {
                "dir" -> copyTree(sourceHost, sourcePort, sourceToken, fromRoot, child, destHost, destPort, destToken, toRoot, next, entryName, shown, job)
                "file" -> {
                    job.current = shown
                    job.expected = entry.optLong("size")
                    sendEvent(job.event("send"))
                    val total = pipeFile(sourceHost, sourcePort, sourceToken, fromRoot, child, destHost, destPort, destToken, toRoot, next, entryName) { sent, size ->
                        job.note(sent, size)
                        sendEvent(job.event("send"))
                    }
                    job.finishFile(total)
                    sendEvent(job.event("send"))
                }
                else -> job.skipped += 1
            }
        }
    }

    private fun copyToHog(destId: String, root: String, path: String) {
        if (!sendBusy.compareAndSet(false, true)) {
            sendEvent(JSONObject().put("error", "A send is already going."))
            return
        }
        try {
            val source = store.pin(store.id()) ?: throw IOException("This phone is not paired.")
            val dest = store.pin(destId) ?: throw IOException("That computer is not paired on this phone.")
            if (dest.id == source.id) throw IOException("Pick a different computer.")
            val sourceHost = api.route(source.host, source.ip)
            val destHost = api.route(dest.host, dest.ip)
            val job = SendJob(dest.label.ifBlank { "that computer" })
            val baseName = path.substringAfterLast('/').ifBlank { "file" }
            if (badName(baseName)) throw IOException("That name is not allowed.")
            val listed = listFolder(sourceHost, source.port, source.token, root, path)
            if (listed == null) {
                job.filesTotal = 1
                job.current = baseName
                sendEvent(job.event("send"))
                val total = pipeFile(sourceHost, source.port, source.token, root, path, destHost, dest.port, dest.token, "shares", "", baseName) { sent, size ->
                    job.note(sent, size)
                    sendEvent(job.event("send"))
                }
                job.finishFile(total)
            } else {
                job.current = baseName
                sendEvent(job.event("count"))
                countTree(sourceHost, source.port, source.token, root, path, baseName, job)
                job.filesTotal = job.filesSeen
                job.bytesTotal = job.countedBytes
                job.current = ""
                sendEvent(job.event("send"))
                copyTree(sourceHost, source.port, source.token, root, path, destHost, dest.port, dest.token, "shares", "", baseName, baseName, job)
            }
            sendEvent(job.event("done"))
        } catch (e: Exception) {
            sendEvent(JSONObject().put("error", e.message ?: "That send did not work."))
        } finally {
            sendBusy.set(false)
        }
    }

    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val REQ_UPLOAD = 4101
        private const val CHUNK = 4 * 1024 * 1024
        private const val JELLYFIN_PACKAGE = "org.jellyfin.mobile"
        private val ROUTE_GET = Regex("^(session|containers|mining|ai|files/(roots|list|search|info|raw|upload))$")
        private val ROUTE_POST = Regex("^(containers|mining|ai|files/(mkdir|rename|trash|upload/cancel))$")
    }
}
