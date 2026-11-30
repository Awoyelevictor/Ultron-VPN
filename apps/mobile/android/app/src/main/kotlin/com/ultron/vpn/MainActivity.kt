package com.ultron.vpn

import android.app.Activity
import android.net.VpnService
import android.content.Intent
import android.provider.Settings
import androidx.activity.result.contract.ActivityResultContracts
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayInputStream
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

class MainActivity : FlutterActivity() {
    companion object {
        private const val CHANNEL = "ultron.vpn/wireguard"
    }

    private val executor = Executors.newSingleThreadExecutor()
    private var backend: GoBackend? = null
    private var pendingConfig: String? = null
    private var pendingResult: MethodChannel.Result? = null

    private val tunnel = object : Tunnel {
        override fun getName(): String = "ultron"
        override fun onStateChange(newState: Tunnel.State) = Unit
    }

    private val vpnPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val config = pendingConfig
            val callback = pendingResult
            pendingConfig = null
            pendingResult = null
            if (result.resultCode == Activity.RESULT_OK && config != null && callback != null) {
                connectWithConfig(config, callback)
            } else {
                callback?.error("VPN_PERMISSION_DENIED", "Android VPN permission was not granted.", null)
            }
        }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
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
                            vpnPermissionLauncher.launch(permissionIntent)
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
    }

    private fun getBackend(): GoBackend {
        return backend ?: GoBackend(applicationContext).also { backend = it }
    }

    private fun connectWithConfig(configText: String, result: MethodChannel.Result) {
        executor.execute {
            try {
                val input = ByteArrayInputStream(configText.toByteArray(StandardCharsets.UTF_8))
                val config = Config.parse(input)
                getBackend().setState(tunnel, Tunnel.State.UP, config)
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
                val activeBackend = backend
                if (activeBackend != null) activeBackend.setState(tunnel, Tunnel.State.DOWN, null)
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
                val state = backend?.getState(tunnel)?.name ?: Tunnel.State.DOWN.name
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
                val enabled = getBackend().isLockdownEnabled()
                runOnUiThread { result.success(enabled) }
            } catch (_: Exception) {
                runOnUiThread { result.success(false) }
            }
        }
    }

    override fun onDestroy() {
        executor.shutdown()
        super.onDestroy()
    }
}
