package joystie.child.app.ui

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.viewinterop.AndroidView
import joystie.child.app.BuildConfig
import joystie.child.app.R
import joystie.child.app.ui.components.JoystieBackground
import joystie.child.app.ui.components.StepScaffold
import joystie.child.app.ui.theme.JoystieColors

private val walletHosts: Set<String> = listOf(BuildConfig.WEB_BASE_URL, BuildConfig.REVIEW_WALLET_URL)
    .mapNotNull { it.takeIf(String::isNotBlank)?.let { url -> Uri.parse(url).host } }
    .toSet()

/**
 * The web `/wallet` (same page iOS opens in the browser). Pages on our host stay in the view;
 * anything else (WhatsApp, mail, store) opens outside the app.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WalletScreen(url: String, onOpenSync: () -> Unit, onSignOut: () -> Unit) {
    val openSync by rememberUpdatedState(onOpenSync)
    val signOut by rememberUpdatedState(onSignOut)
    var failed by remember { mutableStateOf(false) }
    var canGoBack by remember { mutableStateOf(false) }
    var webView by remember { mutableStateOf<WebView?>(null) }

    BackHandler(enabled = canGoBack) { webView?.goBack() }

    Box(Modifier.fillMaxSize()) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { context ->
                WebView(context).apply {
                    setBackgroundColor(JoystieColors.Green900.toArgb())
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.userAgentString = "${settings.userAgentString} JoystieAndroid/${BuildConfig.VERSION_NAME}"
                    addJavascriptInterface(WalletBridge(this, { openSync() }, { signOut() }), "JoystieApp")
                    if (BuildConfig.DEBUG) {
                        WebView.setWebContentsDebuggingEnabled(true)
                        webChromeClient = object : WebChromeClient() {
                            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                                Log.d("JoystieWallet", "${message.messageLevel()} ${message.message()} (${message.sourceId()}:${message.lineNumber()})")
                                return true
                            }
                        }
                    }
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                            if (request.url.host in walletHosts) return false
                            try {
                                view.context.startActivity(Intent(Intent.ACTION_VIEW, request.url))
                            } catch (_: ActivityNotFoundException) {
                            }
                            return true
                        }

                        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                            failed = false
                        }

                        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                            if (BuildConfig.DEBUG) Log.d("JoystieWallet", "error ${error.errorCode} ${error.description} ${request.url}")
                            if (request.isForMainFrame) failed = true
                        }

                        override fun onPageFinished(view: WebView, url: String?) {
                            if (BuildConfig.DEBUG) Log.d("JoystieWallet", "finished $url")
                        }

                        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                            canGoBack = view.canGoBack()
                        }
                    }
                    // With WRAP_CONTENT (the Compose default) Chromium reports every vh unit as 0,
                    // and the wallet sizes itself with 100dvh.
                    layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                    loadUrl(url)
                    webView = this
                }
            },
            onRelease = { it.destroy() },
        )
        if (failed) {
            JoystieBackground {
                StepScaffold(
                    title = stringResource(R.string.wallet_review_title),
                    body = stringResource(R.string.wallet_offline),
                    primary = stringResource(R.string.wallet_retry),
                    onPrimary = {
                        failed = false
                        webView?.reload()
                    },
                    secondary = stringResource(R.string.wallet_sign_out),
                    onSecondary = signOut,
                )
            }
        }
    }
}

/** `window.JoystieApp` on the wallet page. Only answers while the view is on our host. */
private class WalletBridge(
    private val view: WebView,
    private val onOpenSync: () -> Unit,
    private val onSignOut: () -> Unit,
) {
    @JavascriptInterface
    fun openSync() = onOurHost(onOpenSync)

    @JavascriptInterface
    fun signOut() = onOurHost(onSignOut)

    private fun onOurHost(action: () -> Unit) {
        view.post {
            if (Uri.parse(view.url.orEmpty()).host in walletHosts) action()
        }
    }
}