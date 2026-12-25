package expo.modules.allfilesaccess

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Asks Android whether this app may read files other apps saved, and opens the switch for it. */
class AllFilesAccessModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AllFilesAccess")

    // This kind of access exists since Android 11.
    Function("isSupported") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
    }

    Function("isAllowed") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager()
    }

    Function("openSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
        val own = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:${context.packageName}"))
        val list = Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)
        try {
          context.startActivity(own.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
          // Some phones only have the list of all apps.
          context.startActivity(list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
      }
    }
  }
}
