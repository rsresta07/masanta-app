package expo.modules.homewidgets

import android.content.Context
import org.json.JSONException
import org.json.JSONObject

/** What the widgets show, in the app's private storage. `src/data/widgets.ts` writes it; amounts are in it only when switched on. */
internal class WidgetStore(context: Context) {
  private val prefs = context.getSharedPreferences("home-widgets", Context.MODE_PRIVATE)

  fun save(json: String) = prefs.edit().putString("data", json).apply()

  private fun data(): JSONObject = try {
    JSONObject(prefs.getString("data", null) ?: "{}")
  } catch (_: JSONException) {
    JSONObject()
  }

  fun month(): JSONObject? = data().optJSONObject("month")

  fun goal(): JSONObject? = data().optJSONObject("goal")

  /** Whether the app has handed anything over yet. */
  val known: Boolean get() = prefs.contains("data")

  data class Code(val name: String, val dots: String)

  fun codes(): List<Code> {
    val list = data().optJSONArray("qrs") ?: return emptyList()
    return (0 until list.length()).mapNotNull { list.optJSONObject(it) }.map { Code(it.optString("name"), it.optString("dots")) }
  }
}
