package dz.nexora.app

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private var uploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraUri: Uri? = null
    private var geoCallback: GeolocationPermissions.Callback? = null
    private var geoOrigin: String? = null
    private var webPermissionRequest: PermissionRequest? = null
    private var pendingWebResources: Array<String> = emptyArray()

    companion object {
        private const val FILE_CHOOSER_REQUEST = 4101
        private const val GEO_PERMISSION_REQUEST = 4102
        private const val WEB_PERMISSION_REQUEST = 4103
        private const val HOME_URL = "https://nexora-dz-2026.github.io/"
        private const val NEXORA_HOST = "nexora-dz-2026.github.io"
        private const val SUPABASE_HOST = "axobukkkzamsejlemzhn.supabase.co"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WebView.setWebContentsDebuggingEnabled(false)
        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = false
            allowContentAccess = true
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                safeBrowsingEnabled = true
            }
        }

        android.webkit.CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, false)
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return routeUrl(request.url)
            }

            @Suppress("DEPRECATION")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return routeUrl(Uri.parse(url))
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                uploadCallback?.onReceiveValue(null)
                uploadCallback = filePathCallback
                openFileChooser(fileChooserParams.acceptTypes)
                return true
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String,
                callback: GeolocationPermissions.Callback
            ) {
                if (!isTrustedNexoraOrigin(origin)) {
                    callback.invoke(origin, false, false)
                    return
                }
                if (hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) ||
                    hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                ) {
                    callback.invoke(origin, true, false)
                } else {
                    geoOrigin = origin
                    geoCallback = callback
                    ActivityCompat.requestPermissions(
                        this@MainActivity,
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        ),
                        GEO_PERMISSION_REQUEST
                    )
                }
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (!isTrustedNexoraOrigin(request.origin.toString())) {
                        request.deny()
                        return@runOnUiThread
                    }

                    // Never grant unrequested or unsupported WebView resources.
                    val supported = request.resources.filter {
                        it == PermissionRequest.RESOURCE_VIDEO_CAPTURE ||
                            it == PermissionRequest.RESOURCE_AUDIO_CAPTURE
                    }.toTypedArray()
                    if (supported.isEmpty()) {
                        request.deny()
                        return@runOnUiThread
                    }

                    val missing = mutableListOf<String>()
                    if (supported.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                        !hasPermission(Manifest.permission.CAMERA)
                    ) missing.add(Manifest.permission.CAMERA)
                    if (supported.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                        !hasPermission(Manifest.permission.RECORD_AUDIO)
                    ) missing.add(Manifest.permission.RECORD_AUDIO)

                    if (missing.isEmpty()) {
                        request.grant(supported)
                    } else {
                        webPermissionRequest = request
                        pendingWebResources = supported
                        ActivityCompat.requestPermissions(
                            this@MainActivity,
                            missing.toTypedArray(),
                            WEB_PERMISSION_REQUEST
                        )
                    }
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                if (webPermissionRequest == request) {
                    webPermissionRequest = null
                    pendingWebResources = emptyArray()
                }
            }
        }

        if (savedInstanceState == null) {
            webView.loadUrl(HOME_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    private fun routeUrl(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return true
        val host = uri.host?.lowercase()
        val internalHost = host == NEXORA_HOST || host == SUPABASE_HOST

        // Keep only the official HTTPS app and its Supabase endpoint inside WebView.
        if (scheme == "https" && internalHost) return false

        // Hand common user actions to Android (phone, email, SMS, maps, and web links).
        // Reject unknown schemes rather than passing arbitrary intents to other apps.
        if (scheme !in setOf("https", "http", "mailto", "tel", "sms", "geo")) return true

        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (_: Exception) {
            true
        }
    }

    private fun isTrustedNexoraOrigin(origin: String): Boolean {
        return try {
            val uri = Uri.parse(origin)
            uri.scheme == "https" &&
                uri.host?.equals(NEXORA_HOST, ignoreCase = true) == true &&
                (uri.port == -1 || uri.port == 443)
        } catch (_: Exception) {
            false
        }
    }

    private fun openFileChooser(acceptTypes: Array<String>?) {
        val accepted = acceptTypes
            ?.flatMap { it.split(",") }
            ?.map { it.trim().lowercase() }
            ?.filter { it.isNotEmpty() }
            .orEmpty()
        val wantsImage = accepted.isEmpty() || accepted.any { it.startsWith("image/") || it == "*/*" }
        val wantsVideo = accepted.any { it.startsWith("video/") }

        val mimeType = when {
            accepted.isEmpty() -> "*/*"
            accepted.size == 1 -> accepted.first()
            else -> "*/*"
        }
        val picker = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mimeType
            putExtra(Intent.EXTRA_MIME_TYPES, accepted.toTypedArray())
        }

        val captureIntent = when {
            wantsImage -> createImageCaptureIntent()
            wantsVideo -> Intent(MediaStore.ACTION_VIDEO_CAPTURE)
            else -> null
        }
        val chooser = Intent.createChooser(picker, "اختيار ملف")
        if (captureIntent?.resolveActivity(packageManager) != null) {
            chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(captureIntent))
        }

        try {
            startActivityForResult(chooser, FILE_CHOOSER_REQUEST)
        } catch (_: Exception) {
            uploadCallback?.onReceiveValue(null)
            uploadCallback = null
        }
    }

    private fun createImageCaptureIntent(): Intent? {
        return try {
            val imageFile = File.createTempFile("nexora_capture_", ".jpg", cacheDir)
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", imageFile)
            pendingCameraUri = uri
            Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun hasPermission(permission: String): Boolean =
        ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

    @Deprecated("Deprecated by Android; retained for WebView file chooser compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == FILE_CHOOSER_REQUEST) {
            val result = if (resultCode == Activity.RESULT_OK) {
                data?.data?.let { arrayOf(it) } ?: pendingCameraUri?.let { arrayOf(it) }
            } else null
            uploadCallback?.onReceiveValue(result)
            uploadCallback = null
            pendingCameraUri = null
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        when (requestCode) {
            GEO_PERMISSION_REQUEST -> {
                val granted = grantResults.any { it == PackageManager.PERMISSION_GRANTED }
                geoOrigin?.let { origin -> geoCallback?.invoke(origin, granted, false) }
                geoCallback = null
                geoOrigin = null
            }
            WEB_PERMISSION_REQUEST -> {
                val request = webPermissionRequest
                if (request != null && isTrustedNexoraOrigin(request.origin.toString())) {
                    val allowed = pendingWebResources.filter { resource ->
                        when (resource) {
                            PermissionRequest.RESOURCE_VIDEO_CAPTURE ->
                                hasPermission(Manifest.permission.CAMERA)
                            PermissionRequest.RESOURCE_AUDIO_CAPTURE ->
                                hasPermission(Manifest.permission.RECORD_AUDIO)
                            else -> false
                        }
                    }.toTypedArray()
                    if (allowed.isNotEmpty()) request.grant(allowed) else request.deny()
                } else {
                    request?.deny()
                }
                webPermissionRequest = null
                pendingWebResources = emptyArray()
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated by Android; retained for broad device compatibility")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onDestroy() {
        uploadCallback?.onReceiveValue(null)
        uploadCallback = null
        geoCallback = null
        webPermissionRequest = null
        pendingWebResources = emptyArray()
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }
}
