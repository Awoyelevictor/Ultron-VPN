package com.ultron.vpn

import android.app.Activity
import android.net.VpnService
import android.content.Intent
import android.provider.Settings
import android.media.MediaPlayer
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import com.wireguard.crypto.KeyPair
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayInputStream
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

class MainActivity : FlutterActivity() {
    companion object {
        private const val CHANNEL = "ultron.vpn/wireguard"
        private const val VOICE_CHANNEL = "ultron.vpn/voice"
        private const val VPN_PERMISSION_REQUEST = 7401
        @Volatile private var sharedBackend: GoBackend? = null
        private val sharedTunnel = object : Tunnel {
            override fun getName(): String = "ultron"
            override fun onStateChange(newState: Tunnel.State) = Unit
        }
    }

    private val executor = Executors.newSingleThreadExecutor()
    private var pendingConfig: String? = null
    private var pendingResult: MethodChannel.Result? = null
    private var voicePlayer: MediaPlayer? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "generateKeyPair" -> {
                        executor.execute {
                            try {
                                val pair = KeyPair()
                                val keys = mapOf(
                                    "privateKey" to pair.privateKey.toBase64(),
                                    "publicKey" to pair.publicKey.toBase64()
                                )
                                runOnUiThread { result.success(keys) }
                            } catch (error: Exception) {
                                runOnUiThread { result.error("KEY_GENERATION_FAILED", error.message, null) }
                            }
                        }
                    }
                    "connect" -> {
                        val config = call.argument<String>("config")
                        if (config.isNullOrBlank()) {
                            result.error("INVALID_CONFIG", "A WireGuard configuration is required.", null)
                            return@setMethodCallHandler
                        }
                        if (pendingResult != null) {
                            result.error("BUSY", "A VPN permission request is already pending.", null)
                            return@setMethodCallHandler
                        }
                        val permissionIntent = VpnService.prepare(this)
                        if (permissionIntent != null) {
                            pendingConfig = config
                            pendingResult = result
                            startActivityForResult(permissionIntent, VPN_PERMISSION_REQUEST)
                        } else {
                            connectWithConfig(config, result)
                        }
                    }
                    "disconnect" -> disconnectTunnel(result)
                    "status" -> readTunnelStatus(result)
                    "lockdownStatus" -> readLockdownStatus(result)
                    "openVpnSettings" -> {
                        try {
                            startActivity(Intent(Settings.ACTION_VPN_SETTINGS))
                            result.success(true)
                        } catch (error: Exception) {
                            result.error("VPN_SETTINGS_UNAVAILABLE", error.message, null)
                        }
                    }
                    else -> result.notImplemented()
                }
            }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, VOICE_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "playAudio" -> {
                        val audioUrl = call.argument<String>("url")
                        val uri = runCatching { android.net.Uri.parse(audioUrl) }.getOrNull()
                        if (uri == null || uri.scheme != "https" || uri.host.isNullOrBlank()) {
                            result.error("INVALID_AUDIO_URL", "A secure audio URL is required.", null)
                        } else {
                            try {
                                voicePlayer?.release()
                                voicePlayer = MediaPlayer().apply {
                                    setDataSource(this@MainActivity, uri)
                                    setOnPreparedListener {
                                        it.start()
                                        result.success(true)
                                    }
                                    setOnCompletionListener {
                                        it.release()
                                        if (voicePlayer === it) voicePlayer = null
                                    }
                                    setOnErrorListener { player, _, _ ->
                                        player.release()
                                        if (voicePlayer === player) voicePlayer = null
                                        result.error("VOICE_PLAYBACK_FAILED", "SONIVOX audio could not be played.", null)
                                        true
                                    }
                                    prepareAsync()
                                }
                            } catch (error: Exception) {
                                voicePlayer?.release()
                                voicePlayer = null
                                result.error("VOICE_PLAYBACK_FAILED", error.message, null)
                            }
                        }
                    }
                    "stopAudio" -> {
                        voicePlayer?.let { player ->
                            try { player.stop() } catch (_: Exception) { }
                            player.release()
                        }
                        voicePlayer = null
                        result.success(true)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    @Deprecated("Uses the Activity VPN consent result contract")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != VPN_PERMISSION_REQUEST) return

        val config = pendingConfig
        val callback = pendingResult
        pendingConfig = null
        pendingResult = null
        if (resultCode == Activity.RESULT_OK && config != null && callback != null) {
            connectWithConfig(config, callback)
        } else {
            callback?.error("VPN_PERMISSION_DENIED", "Android VPN permission was not granted.", null)
        }
    }

    private fun getBackend(): GoBackend {
        return sharedBackend ?: synchronized(Companion) {
            sharedBackend ?: GoBackend(applicationContext).also { sharedBackend = it }
        }
    }

    private fun connectWithConfig(configText: String, result: MethodChannel.Result) {
        executor.execute {
            try {
                val input = ByteArrayInputStream(configText.toByteArray(StandardCharsets.UTF_8))
                val config = Config.parse(input)
                getBackend().setState(sharedTunnel, Tunnel.State.UP, config)
                runOnUiThread { result.success(mapOf("state" to "UP")) }
            } catch (error: Exception) {
                runOnUiThread {
                    result.error("WIREGUARD_CONNECT_FAILED", error.message ?: "WireGuard could not start.", null)
                }
            }
        }
    }

    private fun disconnectTunnel(result: MethodChannel.Result) {
        executor.execute {
            try {
                val activeBackend = sharedBackend
                if (activeBackend != null) activeBackend.setState(sharedTunnel, Tunnel.State.DOWN, null)
                runOnUiThread { result.success(mapOf("state" to "DOWN")) }
            } catch (error: Exception) {
                runOnUiThread {
                    result.error("WIREGUARD_DISCONNECT_FAILED", error.message ?: "WireGuard could not stop.", null)
                }
            }
        }
    }

    private fun readTunnelStatus(result: MethodChannel.Result) {
        executor.execute {
            try {
                val state = sharedBackend?.getState(sharedTunnel)?.name ?: Tunnel.State.DOWN.name
                runOnUiThread { result.success(mapOf("state" to state)) }
            } catch (error: Exception) {
                runOnUiThread {
                    result.error("WIREGUARD_STATUS_FAILED", error.message ?: "Unable to read tunnel state.", null)
                }
            }
        }
    }

    private fun readLockdownStatus(result: MethodChannel.Result) {
        executor.execute {
            try {
                val enabled = sharedBackend?.isLockdownEnabled() ?: false
                runOnUiThread { result.success(enabled) }
            } catch (_: Exception) {
                runOnUiThread { result.success(false) }
            }
        }
    }

    override fun onDestroy() {
        voicePlayer?.release()
        voicePlayer = null
        executor.shutdown()
        super.onDestroy()
    }
}
